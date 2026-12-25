/**
 * 「伤害结果」这一块：各种状态下摆什么、说什么。数怎么换成一行一行的见 `result-view.test.ts`。
 * 只渲染成静态的 HTML，store 用替身；静态渲染跑不了计时器，等得久不久由用例说。点击、键盘在页面上核对。
 */
import { createElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, test, vi } from "vitest";
import type { EngineState } from "~/stores/damageCalculator/calcTypes";
import type { CalculatorOutput } from "~/types/gameData";
import { ENGINE_API_VERSION } from "~/modules/Tool/DamageCalculator/engine-api/types";
import { findInternalWords } from "./internal-words";

const state: Record<string, unknown> = {};
vi.doMock("~/stores/damageCalculatorStore", () => ({ useDamageCalculatorStore: (select: (s: unknown) => unknown) => select(state) }));
vi.doMock("@heroui/react", () => ({ Tooltip: ({ children }: { children: ReactNode }) => children }));
/** 等得久了：该显示「计算中」了 */
let waited = false;
vi.doMock("~/modules/Tool/DamageCalculator/OperatorSection/use-lasting", () => ({ useLasting: (active: boolean) => active && waited }));
// 几个计算器模块互相引用，要先从入口进
await import("~/modules/Tool/DamageCalculator/calculator");
const { DamageResult } = await import("~/modules/Tool/DamageCalculator/OperatorSection/DamageResult");
const { engineHasNoNumbers } = await import("~/modules/Tool/DamageCalculator/OperatorSection/formula-fallback");

const segment = (dps: number, byType: object = { phy: dps * 10 }) => ({ frames: 300, hits: 5, total: dps * 10, byType, dps });
const steady = { attack: segment(1111), skill: segment(2222), cycle: segment(3333, { phy: 30000, plasma: 3330 }) };
const summary = { mode: "last", steady, idle: false, once: false, bigCycle: null, hitKinds: [{ segment: "skill", type: "phy", value: 456.7 }] };
const notice = (scope: string, id: string, message: string) => ({ scope, id, message });
const result = (patch: object = {}) => ({ status: "ok", skillId: "s", summary, dice: null, unsupported: [], assumptions: [], estimated: [], ...patch });
const engine = (status: string, patch: object = {}) => ({ status, result: null, error: null, ...patch }) as unknown as EngineState;
const ok = (patch?: object) => engine("ok", { result: result(patch) });
const formulaOf = (value: number) => {
  const part = { dph: 0, dps: { phy: value, mag: 0, pure: 0, ep: 0 }, total_damage: { phy: value, mag: 0, pure: 0, ep: 0 } };
  return { attack: part, skill: part, cycle: part, logs: [] } as unknown as CalculatorOutput;
};
/** 选了 3 个敌人时的场景选项 */
const enemyCount = { key: "enemyCount", kind: "count", label: "敌人数量", min: 1, max: 6, default: 1 };
const catalog = (patch: object = {}) => ({
  schemaVersion: ENGINE_API_VERSION,
  operators: [{ id: "op", name: "某人", skills: [{ id: "s", scenarioOptions: [enemyCount] }], tokenIds: [] }],
  noDamageSkills: {},
  ...patch,
});

/** 渲染出来的字，一段一段用 | 隔开 */
const textOf = (html: string) => html.replace(/<title>.*?<\/title>/g, "").replace(/<[^>]+>/g, "|").replace(/\|+/g, "|").replace(/^\||\|$/g, "");
const htmlOf = (engineState: EngineState, patch: object = {}) => {
  Object.assign(state, { engineState, ...patch });
  return renderToStaticMarkup(createElement(DamageResult));
};
const render = (engineState: EngineState, patch?: object) => textOf(htmlOf(engineState, patch)).replace("伤害结果|内测|简洁|详细", "").replace(/^\|/, "");
/** 每张表的每一行 */
const tablesOf = (html: string) =>
  [...html.matchAll(/<table[^>]*>(.*?)<\/table>/g)].map(([, table]) => [...table.matchAll(/<tr[^>]*>(.*?)<\/tr>/g)].map(([, row]) => [...row.matchAll(/<t[hd][^>]*>(.*?)<\/t[hd]>/g)].map(([, cell]) => textOf(cell))));

beforeEach(() => {
  waited = false;
  Object.assign(state, {
    engineCatalog: catalog(), engineScenario: {}, calcOutput: formulaOf(0), charInput: { skillKey: "s" }, charData: { position: "MELEE" }, resultView: "simple",
    setEngineState: vi.fn(), setEngineScenario: vi.fn(), setResultView: vi.fn(),
  });
});

test("简洁版：一块大的、三块小的，数字取整带千分位；不认识的伤害类型也有方块", () => {
  expect(render(ok())).toBe("周期 DPS|3,333|物|90%|p|10%|普攻期 DPS|1,111|技能期 DPS|2,222|技能期总伤|22,220");
});

test("几个敌人的写明是合计；开了就不关、只放一次、放不出来的各有标签", () => {
  const enemies = [steady, steady, steady];
  expect(render(ok({ summary: { ...summary, enemies } }))).toContain("周期 DPS|3 个敌人合计|3,333");
  expect(render(ok({ summary: { ...summary, mode: "whole", enemies } }))).toContain("技能期 DPS|3 个敌人合计|永久生效|2,222");
  expect(render(ok({ summary: { ...summary, once: true } }))).toContain("技能期 DPS|只放一次|2,222");
  expect(render(ok({ summary: { ...summary, idle: true } }))).toBe("普攻期 DPS|技能放不出来|1,111|物|100%");
  expect(render(ok())).not.toContain("合计");
});

describe("详细版", () => {
  const detail = (patch: object = {}, more: object = {}) => htmlOf(ok(patch), { resultView: "detail", ...more });

  test("三张表：每一段、单击、每个敌人；最多两位小数。一个敌人时没有最后一张", () => {
    const atkUsed = { attack: null, skill: { min: 1000, max: 2000.5 } };
    const panel = { base: { attackSpeed: 100 }, skill: { attackSpeed: 130.5 } };
    const enemy = (dps: number) => ({ attack: segment(0), skill: segment(dps), cycle: segment(dps / 2) });
    const html = detail({ panel, summary: { ...summary, atkUsed, enemies: [enemy(2000), enemy(111), enemy(111)] }, dice: { seeds: 64, cycleDps: { min: 3000.127, max: 3500 } } });
    const [phases, singles, enemies] = tablesOf(html);
    expect(phases).toEqual([
      ["3 个敌人合计", "DPS", "构成", "总伤", "时长", "次数"],
      ["普攻期", "1,111", "物|1,111", "11,110", "10| 秒", "5"],
      ["技能期", "2,222", "物|2,222", "22,220", "10| 秒", "5"],
      ["周期", "3,333|随机波动 |3,000.13～3,500", "物|3,000|p|333", "33,330", "10| 秒", "5"],
    ]);
    // 攻击力照面板表的写法，不加逗号
    expect(singles).toEqual([["", "攻击力", "攻速", "伤害"], ["技能期", "1000～2000.5", "130.5", "物|456.7"]]);
    expect(enemies).toEqual([["", "普攻期", "技能期", "周期", ""], ["1|主目标", "0", "2,000", "1,000", ""], ["2～3", "0", "111", "55.5", ""]]);
    expect(tablesOf(detail())).toHaveLength(2);
  });

  test("整列都没有的列不摆：开了就不关的没有总伤、时长、次数；旧版本的后端没有攻击力、攻速", () => {
    const [phases, singles] = tablesOf(detail({ summary: { ...summary, mode: "whole" } }));
    expect(phases.map(([name, ...rest]) => [name, rest.length])).toEqual([["", 2], ["普攻期", 2], ["技能期|永久生效", 2]]);
    expect(singles[0]).toEqual(["", "伤害"]);
  });

  test("一种类型的单击：6 种逐个列，再多只写最小到最大", () => {
    const kinds = (n: number) => Array.from({ length: n }, (_, i) => ({ segment: "skill", type: "phy", value: 100 + i }));
    const cell = (n: number) => tablesOf(detail({ summary: { ...summary, hitKinds: kinds(n) } }))[1][1][1];
    expect(cell(6)).toBe("物|100|101|102|103|104|105");
    expect(cell(7)).toBe("物|100～106");
    expect(cell(80)).toBe("物|100～179");
  });

  test("手机上的卡片：主要的一段在最前，攻击力、单击并在卡片里；没有的项不写", () => {
    const html = detail({ panel: { base: { attackSpeed: 100 }, skill: { attackSpeed: 100 } }, summary: { ...summary, atkUsed: { attack: null, skill: { min: 1374.14, max: 1374.14 } } } });
    const cards = [...html.matchAll(/<header>(.*?)<\/header>.*?(?=<header>|$)/g)].map(([card]) => textOf(card));
    expect(cards.map((card) => card.split("|")[0])).toEqual(["周期", "普攻期", "技能期"]);
    expect(cards[1]).toBe("普攻期|1,111|物|1,111|总伤|11,110|时长|10| 秒|次数|5");
    expect(cards[2]).toContain("攻击力|1374.14|攻速|100|单击|物|456.7");
  });

  test("计算假设、公式估算是收着的两条；公式没有数时没有后一条，选了几个敌人时标明公式只算一个", () => {
    const facts = { assumptions: [notice("sim", "a", "站桩"), notice("sim", "b", "站桩")], estimated: [notice("timing", "timing", "估的")] };
    const collapsed = (html: string) => [...html.matchAll(/<button[^>]*aria-expanded="false"[^>]*>(.*?)<\/button>/g)].map(([, title]) => textOf(title));
    expect(collapsed(detail(facts))).toEqual(["计算假设|2"]);
    expect(collapsed(detail(facts, { calcOutput: formulaOf(777) }))).toEqual(["计算假设|2", "公式估算"]);
    const several = { summary: { ...summary, enemies: [steady, steady] } };
    expect(collapsed(detail(several, { calcOutput: formulaOf(777) }))).toEqual(["公式估算|1 个敌人"]);
    // 收着的时候里面的东西不渲染
    expect(detail(facts, { calcOutput: formulaOf(777) })).not.toMatch(/站桩|777/);
  });
});

test("未计入：简洁版只列用户自己选的东西的名字，没有就不出现；详细版全列，跟着原因", () => {
  const unsupported = [notice("talent", "x", "没有做"), notice("relic", "《归来》", "触发闪避后的几秒里才有，没有算进结果")];
  expect(render(ok({ unsupported }))).toMatch(/未计入\|《归来》$/);
  expect(render(ok({ unsupported: unsupported.slice(0, 1) }))).not.toContain("未计入");
  expect(render(ok({ unsupported }), { resultView: "detail" })).toContain("未计入|天赋|没有做|《归来》|触发闪避后的几秒里才有");
});

describe("引擎给不出数", () => {
  const failures: [name: string, state: EngineState, text: string, action?: string][] = [
    ["没有接入", engine("unsupported"), "这个技能还没有接入"],
    ["答不支持，用它给的原因", ok({ status: "unsupported", summary: null, reason: notice("sim", "x", "总攻击力是负数，算不出伤害") }), "总攻击力是负数，算不出伤害"],
    ["答不支持，旧版本的后端没有单独给原因", ok({ status: "unsupported", summary: null, unsupported: [notice("relic", "甲", "没算"), notice("skill", "x", "最后一条才是原因")] }), "最后一条才是原因"],
    ["答不支持，没有说原因", ok({ status: "unsupported", summary: null }), "这次算不出来"],
    ["没有形成循环", ok({ summary: { ...summary, steady: null } }), "没有形成完整的技能循环"],
    ["开了就不关的，一直没有开出来", ok({ summary: { ...summary, steady: null, mode: "whole" } }), "技能一直没有开出来"],
    ["清单取不到", engine("catalogError", { error: "连不上计算服务" }), "连不上计算服务", "重试"],
    ["这一次没有算出来", engine("error", { error: "计算的人太多，请稍后再试" }), "计算的人太多，请稍后再试", "重试"],
    ["失败之后正在重新算", engine("computing", { error: "连不上计算服务" }), "连不上计算服务", "重试"],
    ["页面过期", engine("outdated", { error: "不用这一句" }), "页面有新版本", "刷新"],
  ];

  test.each(failures)("%s，公式也没有数：一句短话", (_name, engineState, text, action) => {
    expect(engineHasNoNumbers(engineState)).toBe(true);
    for (const resultView of ["simple", "detail"]) expect(render(engineState, { resultView })).toBe(action ? `${text}|${action}` : text);
  });

  test.each(failures)("%s，公式有数：摆公式的，标上「公式估算」；有事可做的那句话留在上面，别的收进问号", (_name, engineState, text, action) => {
    const html = htmlOf(engineState, { calcOutput: formulaOf(777) });
    expect(render(engineState)).toBe(`${action ? `${text}|${action}|` : ""}周期 DPS|公式估算|777|物|100%|普攻期 DPS|777|技能期 DPS|777|技能期总伤|777`);
    expect(html.includes(`aria-label="${text}"`)).toBe(!action);
    // 主要的位置已经是公式了，详细版不再收一份
    const detail = render(engineState, { resultView: "detail" });
    expect(detail).toContain("周期|公式估算|777");
    expect(detail.match(/公式估算/g)).toHaveLength(2); // 宽屏的表、手机的卡片各一处
  });

  test("公式只算一个敌人，选了几个的标出来", () => {
    const patch = { calcOutput: formulaOf(777), engineScenario: { enemyCount: 3 } };
    expect(render(engine("unsupported"), patch)).toContain("公式估算|1 个敌人|777");
    expect(render(engine("unsupported"), { engineScenario: {} })).not.toContain("个敌人");
  });

  test("不造成伤害的技能：照实说，不说没有接入", () => {
    expect(render(engine("unsupported"), { engineCatalog: catalog({ operators: [], noDamageSkills: { s: "清单里的说明" } }) })).toBe("这个技能不造成伤害");
  });
});

test("还没有结果：照平常的样子排，数字的位置是「…」，不先摆公式的", () => {
  for (const engineState of [engine("waiting"), engine("computing")]) {
    expect(engineHasNoNumbers(engineState)).toBe(false);
    expect(render(engineState, { calcOutput: formulaOf(777), resultView: "simple" })).toBe("周期 DPS|…|普攻期 DPS|…|技能期 DPS|…|技能期总伤|…");
    expect(tablesOf(htmlOf(engineState, { resultView: "detail" }))[0].at(-1)).toEqual(["周期", "…", "", "…", "…| 秒", "…"]);
    expect(htmlOf(engineState)).toContain('aria-busy="true"');
  }
  // 清单还没到、干员数据还没到也不报错
  expect(render(engine("waiting"), { engineCatalog: null, charInput: undefined, charData: undefined, resultView: "simple" })).toContain("…");
});

describe("正在算", () => {
  const PLACEHOLDER = "周期 DPS|…|普攻期 DPS|…|技能期 DPS|…|技能期总伤|…";
  const all = (engineState: EngineState, patch?: object) => textOf(htmlOf(engineState, patch));

  test("等得久了才写「计算中」；重新算的留着上一次的数", () => {
    const again = engine("computing", { result: result() });
    expect(render(again)).toMatch(/^周期 DPS\|3,333/);
    expect(htmlOf(again)).toContain('aria-busy="true"');
    waited = true;
    expect(all(again)).toMatch(/^伤害结果\|内测\|计算中\|简洁\|详细\|周期 DPS\|3,333/);
    expect(all(engine("computing"))).toBe(`伤害结果|内测|计算中|简洁|详细|${PLACEHOLDER}`);
    expect(all(ok())).not.toContain("计算中");
  });

  test("换技能：上一个有数的先留着，等得久了才收起来占位；答不支持、没有循环的马上占位，不能拿来摆这一个的公式估算", () => {
    const refused = { status: "unsupported", summary: null, reason: notice("sim", "x", "上一个技能的原因") };
    const previous = [result(), result(refused), result({ summary: { ...summary, steady: null } })];
    for (const [i, old] of previous.entries()) {
      const engineState = engine("computing", { result: { ...old, skillId: "上一个" } });
      waited = false;
      expect(render(engineState, { calcOutput: formulaOf(777) })).toMatch(i === 0 ? /^周期 DPS\|3,333/ : new RegExp(`^${PLACEHOLDER.replaceAll("|", "\\|")}$`));
      waited = true;
      expect(all(engineState, { calcOutput: formulaOf(777) })).toBe(`伤害结果|内测|计算中|简洁|详细|${PLACEHOLDER}`);
      // 同一个技能重新算，照上一次的，不来回换
      expect(all(engine("computing", { result: old }), { calcOutput: formulaOf(777) })).not.toContain("…");
    }
  });
});

test("写死的文字里没有内部用语", () => {
  const facts = { unsupported: [notice("equip", "x", "没有做")], assumptions: [notice("sim", "a", "站桩")] };
  const html = ["simple", "detail"].map((resultView) => htmlOf(ok(facts), { resultView, calcOutput: formulaOf(777) })).join("");
  expect(html).not.toMatch(/样本|实验|模拟出来/);
  expect(findInternalWords(html)).toEqual([]);
});
