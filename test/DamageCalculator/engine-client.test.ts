/**
 * 界面请求引擎的调用端：防抖、取消、缓存、重试、各种失败各说什么话。`fetch` 换成替身，不发真的请求。
 * 缓存和「版本不符」记在模块里，所以每个用例重新加载一遍模块。
 */
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import {
  ENGINE_API_VERSION,
  type EngineCatalog,
  type EngineInput,
  type EnginePublicResult,
} from "~/modules/Tool/DamageCalculator/engine-api/types";

type Client = typeof import("~/modules/Tool/DamageCalculator/engine-client/client");

const BASE = "http://engine.test";
const fetchMock = vi.fn<(url: string, init: RequestInit) => Promise<Response>>();
let client: Client;
let logged: ReturnType<typeof vi.spyOn>;

/** 只有请求函数看得到的几个字段是真的；`atk` 用来区分不同的输入 */
const input = (atk: number) =>
  ({
    schemaVersion: ENGINE_API_VERSION,
    dataVersion: "",
    sim: { maxFrames: 15000, deployFrame: 60 },
    operator: { id: "char_x", base: { atk } },
    notices: {
      unsupported: [{ scope: "relic", id: "甲", message: "没算" }],
      ignored: [{ scope: "relic", id: "乙", message: "忽略" }],
      assumptions: [],
    },
  }) as unknown as EngineInput;

const resultOf = (operatorId: string) => ({ status: "ok", operatorId }) as EnginePublicResult;
const catalog: EngineCatalog = { schemaVersion: ENGINE_API_VERSION, operators: [], noDamageSkills: {} };

const json = (status: number, body: unknown, headers?: Record<string, string>) => new Response(JSON.stringify(body), { status, headers });
const ok = (data: unknown) => json(200, { code: 0, data });
const engineError = (status: number, code: string, message: string, headers?: Record<string, string>) =>
  json(status, { success: false, message, code }, headers);
const busy = () => engineError(503, "CALC_BUSY", "计算的人太多", { "Retry-After": "1" });

/** 一直不回的请求，取消时像真的 fetch 一样 reject */
const hang = (_url: string, init: RequestInit) =>
  new Promise<Response>((_, reject) => init.signal?.addEventListener("abort", () => reject(new DOMException("aborted", "AbortError"))));

/** 把成功、失败都收成值，免得推进时间时报「没有处理的 rejection」 */
const settle = <T>(promise: Promise<T>) =>
  promise.then(
    (value) => ({ value }),
    (error: InstanceType<Client["EngineRequestError"]>) => ({ error }),
  );
const run = async (atk = 1) => {
  const settled = settle(client.runEngineLatest(input(atk)));
  await vi.runAllTimersAsync();
  return settled;
};

beforeEach(async () => {
  vi.useFakeTimers();
  vi.stubEnv("VITE_API_BASE_URL", BASE);
  vi.stubGlobal("fetch", fetchMock);
  fetchMock.mockReset();
  logged = vi.spyOn(console, "error").mockImplementation(() => {});
  vi.resetModules();
  client = await import("~/modules/Tool/DamageCalculator/engine-client/client");
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("runEngineLatest：什么时候发请求", () => {
  test("请求的地址和内容：不带 sim，notices.ignored 是空数组，其余原样", async () => {
    fetchMock.mockResolvedValue(ok(resultOf("甲")));
    expect(await run(7)).toEqual({ value: resultOf("甲") });
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe(`${BASE}/calc-engine/run`);
    expect(init).toMatchObject({ method: "POST", credentials: "include", headers: { "Content-Type": "application/json" } });
    const expected: Record<string, unknown> = { ...input(7), notices: { ...input(7).notices, ignored: [] } };
    delete expected.sim;
    expect(JSON.parse(init.body as string)).toEqual(expected);
  });

  test("防抖：连续调用只发最后一次，前面的得到 null", async () => {
    fetchMock.mockResolvedValue(ok(resultOf("甲")));
    const first = client.runEngineLatest(input(1));
    await vi.advanceTimersByTimeAsync(client.RUN_DEBOUNCE_MS - 1);
    const second = client.runEngineLatest(input(2));
    await vi.advanceTimersByTimeAsync(client.RUN_DEBOUNCE_MS - 1);
    expect(fetchMock).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    expect(await first).toBeNull();
    expect(await second).toEqual(resultOf("甲"));
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(JSON.parse(fetchMock.mock.calls[0][1].body as string).operator.base.atk).toBe(2);
  });

  test("新的调用取消还在路上的请求，旧的得到 null", async () => {
    fetchMock.mockImplementationOnce(hang).mockResolvedValueOnce(ok(resultOf("乙")));
    const first = client.runEngineLatest(input(1));
    await vi.advanceTimersByTimeAsync(client.RUN_DEBOUNCE_MS);
    const signal = fetchMock.mock.calls[0][1].signal!;
    expect(signal.aborted).toBe(false);
    const second = client.runEngineLatest(input(2));
    expect(signal.aborted).toBe(true);
    expect(await first).toBeNull();
    await vi.runAllTimersAsync();
    expect(await second).toEqual(resultOf("乙"));
  });

  test("cancelEngineRun：没发的不发了", async () => {
    const pending = client.runEngineLatest(input(1));
    client.cancelEngineRun();
    expect(await pending).toBeNull();
    await vi.runAllTimersAsync();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  test("同样的输入用缓存：不发请求、不等防抖，还会取消上一个", async () => {
    fetchMock.mockResolvedValueOnce(ok(resultOf("甲"))).mockImplementationOnce(hang);
    await run(1);
    const other = client.runEngineLatest(input(2));
    await vi.advanceTimersByTimeAsync(client.RUN_DEBOUNCE_MS);
    // 不推进时间就有结果
    expect(await client.runEngineLatest(input(1))).toEqual(resultOf("甲"));
    expect(await other).toBeNull();
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  test("缓存装满后丢掉最久没用过的", async () => {
    fetchMock.mockImplementation(async () => ok(resultOf("甲")));
    for (let i = 0; i < client.RUN_CACHE_SIZE; i++) await run(i);
    await run(0); // 刚用过，留着
    await run(client.RUN_CACHE_SIZE); // 挤掉 1
    fetchMock.mockClear();
    await run(0);
    expect(fetchMock).not.toHaveBeenCalled();
    await run(1);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  test("失败的结果不进缓存", async () => {
    fetchMock.mockResolvedValueOnce(engineError(500, "CALC_ENGINE_ERROR", "引擎出错了")).mockResolvedValueOnce(ok(resultOf("甲")));
    expect(await run()).toHaveProperty("error");
    expect(await run()).toEqual({ value: resultOf("甲") });
  });
});

describe("runEngineLatest：失败", () => {
  test("服务器忙：隔约 1 秒重试，第三次成功", async () => {
    fetchMock.mockResolvedValueOnce(busy()).mockResolvedValueOnce(engineError(503, "CALC_UNAVAILABLE", "重启中")).mockResolvedValueOnce(ok(resultOf("甲")));
    const settled = settle(client.runEngineLatest(input(1)));
    await vi.advanceTimersByTimeAsync(client.RUN_DEBOUNCE_MS);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(999);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(1);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    await vi.advanceTimersByTimeAsync(1000);
    expect(await settled).toEqual({ value: resultOf("甲") });
  });

  test("服务器忙：重试两次还不行，给出服务器的话", async () => {
    fetchMock.mockImplementation(async () => busy());
    expect(await run()).toMatchObject({ error: { message: "计算的人太多", code: "CALC_BUSY", status: 503 } });
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });

  test("等着重试的时候来了新的调用：旧的不再重试", async () => {
    fetchMock.mockResolvedValueOnce(busy()).mockResolvedValueOnce(ok(resultOf("乙")));
    const first = client.runEngineLatest(input(1));
    await vi.advanceTimersByTimeAsync(client.RUN_DEBOUNCE_MS + 500);
    const second = client.runEngineLatest(input(2));
    await vi.runAllTimersAsync();
    expect([await first, await second]).toEqual([null, resultOf("乙")]);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  test("409：提示刷新，之后算和取清单都不再发请求", async () => {
    fetchMock.mockResolvedValue(engineError(409, "CALC_VERSION_MISMATCH", "版本不对"));
    const expected = { error: { message: "页面版本和服务器不一致，请刷新页面", code: "CALC_VERSION_MISMATCH", isVersionMismatch: true } };
    expect(await run(1)).toMatchObject(expected);
    expect(await run(2)).toMatchObject(expected);
    expect(await settle(client.loadEngineCatalog())).toMatchObject(expected);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  test.each([
    ["429 限流", () => json(429, { code: 429, message: "操作过于频繁" }, { "Retry-After": "60" }), "操作过于频繁", 429],
    ["限流返回的 503", () => json(503, { code: 503, message: "服务暂时不可用" }), "服务暂时不可用", 503],
    ["500", () => engineError(500, "CALC_ENGINE_ERROR", "引擎出错了"), "引擎出错了", "CALC_ENGINE_ERROR"],
    ["504", () => engineError(504, "CALC_TIMEOUT", "算得太久"), "算得太久", "CALC_TIMEOUT"],
    ["代理返回的网页", () => new Response("<html>", { status: 502 }), "引擎服务暂时不可用（HTTP 502），请稍后再试", null],
    ["成功但内容不对", () => new Response("<html>", { status: 200 }), "引擎服务返回的内容不对，请稍后再试", null],
  ])("%s：显示原因，不重试", async (_name, response, message, code) => {
    fetchMock.mockImplementation(async () => response());
    expect(await run()).toMatchObject({ error: { message, code } });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  test.each([
    [400, "CALC_INVALID_INPUT"],
    [413, "CALC_BODY_TOO_LARGE"],
  ])("%i：细节记到控制台，界面上是一句通用的话", async (status, code) => {
    fetchMock.mockResolvedValue(engineError(status, code, "operator.level 超出范围"));
    expect(await run()).toMatchObject({ error: { message: "页面发给引擎的数据有问题，这次没有算出结果", code } });
    expect(logged).toHaveBeenCalledWith(expect.stringContaining(code), "operator.level 超出范围");
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  test("连不上", async () => {
    fetchMock.mockRejectedValue(new TypeError("Failed to fetch"));
    expect(await run()).toMatchObject({ error: { message: "引擎服务暂时连不上", code: null, status: null } });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});

describe("loadEngineCatalog", () => {
  test("成功；同时要两次只发一个请求，也不取消正在算的", async () => {
    fetchMock.mockImplementation(async (url) => ok(url.endsWith("/catalog") ? catalog : resultOf("甲")));
    const running = client.runEngineLatest(input(1));
    expect(await Promise.all([client.loadEngineCatalog(), client.loadEngineCatalog()])).toEqual([catalog, catalog]);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0]).toMatchObject([`${BASE}/calc-engine/catalog`, { credentials: "include" }]);
    await vi.runAllTimersAsync();
    expect(await running).toEqual(resultOf("甲"));
  });

  test("失败后再调用会重新请求", async () => {
    fetchMock.mockRejectedValueOnce(new TypeError("Failed to fetch")).mockResolvedValueOnce(ok(catalog));
    expect(await settle(client.loadEngineCatalog())).toMatchObject({ error: { message: "引擎服务暂时连不上" } });
    expect(await client.loadEngineCatalog()).toEqual(catalog);
  });

  test("清单的格式版本和页面不同，按版本不符处理", async () => {
    fetchMock.mockResolvedValue(ok({ ...catalog, schemaVersion: ENGINE_API_VERSION + 1 }));
    expect(await settle(client.loadEngineCatalog())).toMatchObject({ error: { isVersionMismatch: true } });
    expect(await run()).toMatchObject({ error: { isVersionMismatch: true } });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});
