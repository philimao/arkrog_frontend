/**
 * 界面调用逐帧引擎的两个入口：`loadEngineCatalog` 问引擎能算什么，`runEngineLatest` 算一次。
 * 引擎在后端，这里只管请求：防抖、取消、缓存、重试，以及把各种失败变成一句给用户看的话。
 *
 * 失败一律 reject `EngineRequestError`，`message` 可以直接显示。
 */
import { ENGINE_API_VERSION, type EngineCatalog, type EngineInput, type EnginePublicResult } from "../engine-api/types";

/** 输入连续变化时，停下来这么久才发请求（毫秒） */
export const RUN_DEBOUNCE_MS = 250;
/** 记住最近多少次计算的结果 */
export const RUN_CACHE_SIZE = 64;
/** 服务器忙的时候，最多自动重试几次 */
export const BUSY_RETRIES = 2;
/** 两次尝试之间隔多久（毫秒）。服务器给了 `Retry-After` 就按它的，但不超过 `BUSY_RETRY_MAX_MS` */
export const BUSY_RETRY_MS = 1000;
export const BUSY_RETRY_MAX_MS = 3000;

const VERSION_MISMATCH = "CALC_VERSION_MISMATCH";
/** 只有引擎自己说忙才重试；限流返回的 503（`code` 是数字）重试只会更糟 */
const BUSY_CODES: unknown[] = ["CALC_BUSY", "CALC_UNAVAILABLE"];

export class EngineRequestError extends Error {
  /** 响应体里的 `code`：引擎的是 `CALC_...`，限流的是数字；连不上或响应体不认识时是 null */
  readonly code: string | number | null;
  /** HTTP 状态码；连不上时是 null */
  readonly status: number | null;
  /** `Retry-After` 的毫秒数。没有这个响应头，或者跨域读不到时是 null */
  readonly retryAfterMs: number | null;

  constructor(message: string, code: string | number | null = null, status: number | null = null, retryAfterMs: number | null = null) {
    super(message);
    this.name = "EngineRequestError";
    this.code = code;
    this.status = status;
    this.retryAfterMs = retryAfterMs;
  }

  /** 页面和服务器的格式版本不同，只有刷新页面才能好 */
  get isVersionMismatch(): boolean {
    return this.code === VERSION_MISMATCH;
  }
}

/** 遇到过版本不符就记在这里，之后不再发请求，直到页面刷新 */
let versionMismatch: EngineRequestError | null = null;

function markVersionMismatch(status: number | null): EngineRequestError {
  versionMismatch = new EngineRequestError("页面版本和服务器不一致，请刷新页面", VERSION_MISMATCH, status);
  return versionMismatch;
}

/** 等一段时间；中途取消时 reject */
function sleep(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(resolve, ms);
    signal?.addEventListener(
      "abort",
      () => {
        clearTimeout(timer);
        reject(signal.reason);
      },
      { once: true },
    );
  });
}

/** 失败的响应 → 给用户看的错误 */
function toError(response: Response, body: unknown): EngineRequestError {
  const { status } = response;
  const { message, code } = (body ?? {}) as { message?: unknown; code?: unknown };
  const knownCode = typeof code === "string" || typeof code === "number" ? code : null;
  if (knownCode === VERSION_MISMATCH) return markVersionMismatch(status);

  const seconds = Number(response.headers.get("Retry-After") ?? NaN);
  const retryAfterMs = seconds > 0 ? seconds * 1000 : null;
  if (status === 400 || status === 413) {
    // 是页面拼的输入有问题，用户看不懂细节，也帮不上忙
    console.error(`逐帧引擎拒收了页面发的数据（HTTP ${status}，${knownCode ?? "没有错误码"}）：`, message);
    return new EngineRequestError("页面发给引擎的数据有问题，这次没有算出结果", knownCode, status, retryAfterMs);
  }
  const text = typeof message === "string" && message ? message : `引擎服务暂时不可用（HTTP ${status}），请稍后再试`;
  return new EngineRequestError(text, knownCode, status, retryAfterMs);
}

/** 发一次请求。共用的 `_get`、`_post`（`app/utils/tools.ts`）不能取消、也不保留状态码，所以这里单写 */
async function requestOnce<T>(path: string, init: RequestInit): Promise<T> {
  let response: Response;
  let text: string;
  try {
    response = await fetch(`${import.meta.env.VITE_API_BASE_URL}${path}`, { credentials: "include", ...init });
    text = await response.text();
  } catch (error) {
    if (init.signal?.aborted) throw error;
    throw new EngineRequestError("引擎服务暂时连不上");
  }
  let body: unknown = null;
  try {
    body = JSON.parse(text);
  } catch {
    // 不是 JSON，多半是中间的代理返回的页面，下面按「响应体不认识」处理
  }
  if (!response.ok) throw toError(response, body);
  const { code, data } = (body ?? {}) as { code?: unknown; data?: T };
  if (code !== 0 || !data) throw new EngineRequestError("引擎服务返回的内容不对，请稍后再试", null, response.status);
  return data;
}

/** 发请求，服务器忙时自动重试 */
async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  for (let attempt = 0; ; attempt++) {
    try {
      return await requestOnce<T>(path, init);
    } catch (error) {
      if (!(error instanceof EngineRequestError) || !BUSY_CODES.includes(error.code) || attempt >= BUSY_RETRIES) throw error;
      await sleep(Math.min(error.retryAfterMs ?? BUSY_RETRY_MS, BUSY_RETRY_MAX_MS), init.signal ?? undefined);
    }
  }
}

let catalogRequest: Promise<EngineCatalog> | null = null;

/** 引擎能算什么。和 `runEngineLatest` 互不影响。上一次还没回来时共用同一个请求；失败后再调用会重新请求 */
export function loadEngineCatalog(): Promise<EngineCatalog> {
  if (versionMismatch) return Promise.reject(versionMismatch);
  catalogRequest ??= request<EngineCatalog>("/calc-engine/catalog")
    .then((catalog) => {
      if (catalog.schemaVersion !== ENGINE_API_VERSION) throw markVersionMismatch(null);
      return catalog;
    })
    .finally(() => {
      catalogRequest = null;
    });
  return catalogRequest;
}

/** 请求体文本 → 结果，按最近用过的顺序排，最旧的在最前 */
const cache = new Map<string, EnginePublicResult>();

function remember(key: string, result: EnginePublicResult) {
  cache.delete(key);
  cache.set(key, result);
  if (cache.size > RUN_CACHE_SIZE) cache.delete(cache.keys().next().value!);
}

/** `sim` 由服务端定，不发；`notices.ignored` 服务端用不到，清空省体积 */
export function toRequestBody(input: EngineInput): string {
  const body: Partial<EngineInput> = { ...input, notices: { ...input.notices, ignored: [] } };
  delete body.sim;
  return JSON.stringify(body);
}

/** 还没有结果的那一次计算 */
let current: AbortController | null = null;

/** 放弃还没有结果的那一次计算：没发的不发了，在路上的取消。它的 Promise 得到 null */
export function cancelEngineRun() {
  current?.abort();
  current = null;
}

/**
 * 算一次。返回 null 表示这次请求已经被更新的请求取代（或被 `cancelEngineRun` 取消），调用方什么都不用做。
 */
export function runEngineLatest(input: EngineInput): Promise<EnginePublicResult | null> {
  cancelEngineRun();
  if (versionMismatch) return Promise.reject(versionMismatch);
  const body = toRequestBody(input);
  const cached = cache.get(body);
  if (cached) {
    remember(body, cached);
    return Promise.resolve(cached);
  }

  const controller = new AbortController();
  const { signal } = controller;
  current = controller;
  return new Promise((resolve, reject) => {
    // 取消时立刻有结果，不等 fetch 自己结束
    signal.addEventListener("abort", () => resolve(null), { once: true });
    sleep(RUN_DEBOUNCE_MS, signal)
      .then(() =>
        request<EnginePublicResult>("/calc-engine/run", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body,
          signal,
        }),
      )
      .then((result) => {
        remember(body, result);
        resolve(result);
      })
      // 取消之后再 reject 是空操作，前面已经 resolve 成 null 了
      .catch(reject);
  });
}
