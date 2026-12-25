/**
 * 公式的估算收在折叠区里：默认收起；引擎给不出数、公式有数时自动展开。
 * 只渲染成静态的 HTML，store 和组件库用替身；点开、合上在页面上核对。
 */
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, test, vi } from "vitest";
import type { EngineState } from "~/stores/damageCalculator/calcTypes";
import type { CalculatorOutput } from "~/types/gameData";
import { ENGINE_API_VERSION } from "~/modules/Tool/DamageCalculator/engine-api/types";

const state: Record<string, unknown> = {};
vi.doMock("~/stores/damageCalculatorStore", () => ({ useDamageCalculatorStore: (select: (s: unknown) => unknown) => select(state) }));
vi.doMock("@heroui/react", () => ({ Button: () => null }));
vi.doMock("~/modules/Tool/components/ToolSelect", () => ({ default: () => null }));
// 几个计算器模块互相引用，要先从入口进
await import("~/modules/Tool/DamageCalculator/calculator");
const { FormulaResult } = await import("~/modules/Tool/DamageCalculator/OperatorSection/FormulaResult");
const { EngineResultDisplay } = await import("~/modules/Tool/DamageCalculator/OperatorSection/EngineResultDisplay");
const { engineHasNoNumbers, shouldShowFormula } = await import("~/modules/Tool/DamageCalculator/OperatorSection/formula-fallback");

const part = (value: number) => ({ dph: 0, dps: { phy: value, mag: 0, pure: 0, ep: 0 }, total_damage: { phy: value, mag: 0, pure: 0, ep: 0 } });
const output = (value: number) => ({ attack: part(value), skill: part(value), cycle: part(value), logs: [] }) as unknown as CalculatorOutput;
const segment = { frames: 30, hits: 1, total: 1234, byType: { phy: 1234 }, dps: 1234 };
const summary = { mode: "last", steady: { attack: segment, skill: segment, cycle: segment }, idle: false, once: false, bigCycle: null, hitKinds: [] };
const result = (patch: object = {}) => ({ status: "ok", skillId: "skchr_svrash_3", summary, dice: null, unsupported: [], assumptions: [], estimated: [], ...patch });
const engine = (status: string, patch: object = {}) => ({ status, result: null, error: null, ...patch }) as unknown as EngineState;

const working = engine("ok", { result: result() });
const refused = engine("ok", { result: result({ status: "unsupported", summary: null }) });
/** 引擎给不出数的几种情况 */
const failures: [string, EngineState][] = [
  ["清单里没有这个技能", engine("unsupported")],
  ["后端连不上，取不到清单", engine("catalogError", { error: "引擎服务暂时连不上" })],
  ["这一次没有算出来", engine("error", { error: "引擎服务暂时连不上" })],
  ["版本不符", engine("outdated", { error: "请刷新页面" })],
  ["引擎说这次算不了", refused],
  ["没有完整的循环", engine("ok", { result: result({ summary: { ...summary, steady: null } }) })],
  ["失败之后正在重新算", engine("computing", { error: "引擎服务暂时连不上" })],
];

const render = (engineState: EngineState, calcOutput: CalculatorOutput) => {
  Object.assign(state, { engineState, calcOutput });
  return { formula: renderToStaticMarkup(createElement(FormulaResult)), engine: renderToStaticMarkup(createElement(EngineResultDisplay)) };
};
const HINT = "下面是公式估算的结果";

beforeEach(() => {
  Object.assign(state, {
    engineCatalog: { schemaVersion: ENGINE_API_VERSION, operators: [], noDamageSkills: {} }, engineScenario: {}, setEngineState: vi.fn(), setEngineScenario: vi.fn(),
    charInput: { skillKey: "skchr_svrash_3" }, charData: { position: "MELEE" }, activeCharName: "银灰",
  });
});

test("引擎有结果：收起，看不到公式的数", () => {
  const html = render(working, output(777));
  expect(html.formula).toContain('aria-expanded="false"');
  expect(html.formula).toContain("旧的公式估算（仅供对照）");
  expect(html.formula).not.toContain("777");
  expect(html.engine).toContain("1234");
  expect(html.engine).not.toContain(HINT);
});

describe.each(failures)("%s", (_name, engineState) => {
  test("公式有数：自动展开，原因下面说一句", () => {
    const html = render(engineState, output(777));
    expect(html.formula).toContain('aria-expanded="true"');
    expect(html.formula).toContain("777");
    expect(html.engine).toContain(HINT);
  });

  test("公式也没有数：不展开", () => {
    const html = render(engineState, output(0));
    expect(html.formula).toContain('aria-expanded="false"');
    expect(html.engine).not.toContain(HINT);
  });
});

test("引擎算的是几个敌人：折叠区写明公式只算一个，不显示差多少；一个敌人时照旧", async () => {
  // 点开折叠区：静态渲染点不了，让引擎这一次算出错、上一次的结果还留着
  const three = { ...summary, enemies: [summary.steady, summary.steady, summary.steady] };
  const NOTE = "公式只算一个敌人，下面的数字不能和上面 3 个敌人合计的「伤害结果」比。";
  const { FormulaComparison } = await import("~/modules/Tool/DamageCalculator/OperatorSection/EngineResultDisplay");
  const open = (patch: object) => {
    Object.assign(state, { engineState: engine("computing", { result: result(patch), error: "上一次出错" }), calcOutput: output(777) });
    return renderToStaticMarkup(createElement(FormulaResult)).replaceAll("<!-- -->", "");
  };
  const compare = (patch: object) => {
    Object.assign(state, { engineState: engine("ok", { result: result(patch) }), calcOutput: output(777) });
    return renderToStaticMarkup(createElement(FormulaComparison));
  };
  expect(open({ summary: three })).toContain('aria-expanded="true"');
  expect(open({ summary: three })).toContain(NOTE);
  expect(compare({ summary: three })).toBe("");
  expect(open({})).not.toContain("公式只算一个敌人");
  expect(compare({})).toContain("公式 DPS");
});

test("选了几个敌人而引擎答不支持：自动展开的公式写明只算一个；没有选就不写", () => {
  const scenarioOptions = [{ key: "enemyCount", kind: "count", label: "几个敌人", min: 1, max: 6, default: 1 }];
  const engineCatalog = { schemaVersion: ENGINE_API_VERSION, operators: [{ id: "x", name: "银灰", skills: [{ id: "skchr_svrash_3", scenarioOptions }], tokenIds: [] }], noDamageSkills: {} };
  Object.assign(state, { engineCatalog, engineScenario: { enemyCount: 3 } });
  expect(render(refused, output(777)).formula).toContain("公式只算一个敌人，下面不是 3 个敌人的伤害。");
  Object.assign(state, { engineScenario: {} });
  expect(render(refused, output(777)).formula).not.toContain("公式只算一个敌人");
});

test("还在等、第一次在算、重新计算时上一次有结果：不算给不出数，不展开", () => {
  for (const engineState of [engine("waiting"), engine("computing"), engine("computing", { result: result() })]) {
    expect(engineHasNoNumbers(engineState)).toBe(false);
    expect(shouldShowFormula(engineState, output(777))).toBe(false);
  }
});
