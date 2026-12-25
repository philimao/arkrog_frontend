/**
 * 面板表占位的时限：引擎一直不答，到时候先用公式的数；答了再换过来。
 * 只测钩子：`useState`、`useEffect` 用几行的替身，每次 `render` 相当于重新渲染一遍
 */
import { afterEach, beforeEach, expect, test, vi } from "vitest";

type Effect = { deps: unknown[]; cleanup?: void | (() => void) };
let cells: unknown[] = [];
let at = 0;
vi.doMock("react", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  useState: (initial: unknown) => {
    const i = at++;
    if (!(i in cells)) cells[i] = initial;
    return [cells[i], (value: unknown) => void (cells[i] = value)];
  },
  useEffect: (run: () => void | (() => void), deps: unknown[]) => {
    const i = at++;
    const last = cells[i] as Effect | undefined;
    if (last && last.deps.every((dep, k) => Object.is(dep, deps[k]))) return;
    last?.cleanup?.();
    cells[i] = { deps, cleanup: run() } satisfies Effect;
  },
}));
const state: Record<string, unknown> = {};
vi.doMock("~/stores/damageCalculatorStore", () => ({ useDamageCalculatorStore: (select: (s: unknown) => unknown) => select(state) }));
// 几个计算器模块互相引用，要先从入口进
await import("~/modules/Tool/DamageCalculator/calculator");
const { PLACEHOLDER_MS, useEnginePanel } = await import("~/modules/Tool/DamageCalculator/OperatorSection/use-engine-result");

const panel = { base: { atk: 1, def: 2, maxHp: 3, attackSpeed: 4 }, skill: { atk: 5, def: 6, maxHp: 7, attackSpeed: 8 } };
const result = (skillId: string) => ({ status: "ok", skillId, shown: panel, panel, summary: null, unsupported: [], assumptions: [] });
const set = (skillKey: string, status: string, shown: unknown = null) =>
  Object.assign(state, { charInput: { skillKey }, engineState: { status, result: shown, error: null } });
/** 状态变了会重新渲染；替身不会自己来，多渲染几遍到不再变 */
const render = () => {
  for (let i = 0; i < 3; i++) {
    at = 0;
    useEnginePanel("base");
  }
  at = 0;
  const { panel: shown, pending } = useEnginePanel("base");
  return shown ? "引擎" : pending ? "占位" : "公式";
};

beforeEach(() => {
  vi.useFakeTimers();
  cells = [];
});
afterEach(() => void vi.useRealTimers());

test.each(["waiting", "computing"])("%s：占位到时限为止，之后用公式的，答了就换成引擎的", (status) => {
  set("一", status);
  expect(render()).toBe("占位");
  vi.advanceTimersByTime(PLACEHOLDER_MS - 1);
  expect(render()).toBe("占位");
  vi.advanceTimersByTime(1);
  expect(render()).toBe("公式");
  set("一", "ok", result("一"));
  expect(render()).toBe("引擎");
});

test("超时以后又换了干员，引擎还是不答：直接用公式的，不再从头占位；恢复以后照常", () => {
  set("一", "computing");
  render();
  vi.advanceTimersByTime(PLACEHOLDER_MS);
  expect(render()).toBe("公式");
  set("二", "computing");
  expect(render()).toBe("公式");
  set("二", "ok", result("二"));
  expect(render()).toBe("引擎");
  set("三", "computing", result("二"));
  expect(render()).toBe("占位");
});
