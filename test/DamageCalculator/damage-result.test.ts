/**
 * 「伤害结果」这一块：各种状态下摆什么、说什么，锁定对比。数怎么换成一行一行的见 `result-view.test.ts`，两套方案怎么比见 `scheme.test.ts`。
 * 只渲染成静态的 HTML，store 用替身；静态渲染跑不了计时器，等得久不久由用例说。点击、键盘在页面上核对。
 */
import { createElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, test, vi } from "vitest";
import type { EngineState } from "~/stores/damageCalculator/calcTypes";
import type { CalculatorOutput } from "~/types/gameData";
import type { Scheme } from "~/modules/Tool/DamageCalculator/scheme/scheme";
import { ENGINE_API_VERSION } from "~/modules/Tool/DamageCalculator/engine-api/types";
import { findInternalWords } from "./internal-words";

const state: Record<string, unknown> = {};
const useDamageCalculatorStore = Object.assign((select: (s: unknown) => unknown = (s) => s) => select(state), { getState: () => state });
vi.doMock("~/stores/damageCalculatorStore", () => ({ useDamageCalculatorStore }));
vi.doMock("@heroui/react", () => ({ Tooltip: ({ children }: { children: ReactNode }) => children }));
/** 等得久了：该显示「计算中」了 */
let waited = false;
vi.doMock("~/modules/Tool/DamageCalculator/OperatorSection/use-lasting", () => ({ useLasting: (active: boolean) => active && waited }));

/** 页面上摆着的一套。真的怎么写出来见 `scheme.test.ts` */
const SCHEME: Scheme = {
  operator: [{ key: "name", label: "干员", value: "某人" }, { key: "level", label: "等级", value: "Lv.90" }],
  output: [{ key: "enemyCount", label: "敌人数量", value: "1" }],
  stage: [{ key: "topic", label: "主题", value: "某主题" }, { key: "enemy", label: "敌人", value: "某敌人" }],
  manual: [], enemy: [{ key: "def", label: "防御力", value: "100" }], isDummy: false, relics: [], mechanics: [],
  brief: { operator: "某人", skillIndex: 3, skill: "某技能", targets: 1, stage: ["第一层", "N15", "某关"], enemy: "某敌人" },
};
let scheme: Scheme | null = SCHEME;
let statuses = new Map();
vi.doMock("~/modules/Tool/DamageCalculator/scheme/use-scheme", () => ({ useScheme: () => scheme, useRelicStatuses: () => statuses }));
// 几个计算器模块互相引用，要先从入口进
await import("~/modules/Tool/DamageCalculator/calculator");
const { DamageResult } = await import("~/modules/Tool/DamageCalculator/OperatorSection/DamageResult");
const { engineView } = await import("~/modules/Tool/DamageCalculator/OperatorSection/result-view");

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
const catalog = (patch: object = {}) => ({ schemaVersion: ENGINE_API_VERSION, operators: [], noDamageSkills: {}, ...patch });

/** 渲染出来的字，一段一段用 | 隔开 */
const textOf = (html: string) => html.replace(/<title>.*?<\/title>/g, "").replace(/<[^>]+>/g, "|").replace(/\|+/g, "|").replace(/^\||\|$/g, "");
const htmlOf = (engineState: EngineState, patch: object = {}) => {
  Object.assign(state, { engineState, ...patch });
  return renderToStaticMarkup(createElement(DamageResult));
};
/** 藏品那一行以后、「复制结果」以前的字：标题和摘要每次都一样 */
const render = (engineState: EngineState, patch?: object) => /\|(?:无藏品|\d+ 件藏品)\|(.*)\|复制结果$/.exec(textOf(htmlOf(engineState, patch)))![1];
const isDisabled = (html: string, text: string) => / disabled=""/.test(new RegExp(`<button([^>]*)>(?:(?!</button>).)*${text}</button>`).exec(html)![1]);

beforeEach(() => {
  waited = false;
  scheme = SCHEME;
  statuses = new Map();
  Object.assign(state, {
    engineCatalog: catalog(), engineScenario: {}, calcOutput: formulaOf(0), charInput: { name: "某人", skillKey: "s" }, charData: { position: "MELEE" }, resultView: "simple", baseline: null,
    setEngineState: vi.fn(), setEngineScenario: vi.fn(), setResultView: vi.fn(), setBaseline: vi.fn(), captureInputs: vi.fn(),
  });
});

test("没选干员：只有一句话，没有数，也没有能锁定、复制的", () => {
  scheme = null;
  expect(textOf(htmlOf(engine("waiting"), { restored: true }))).toBe("伤害结果|内测|选择干员后查看伤害");
  // 还在读上次存的：不催着选
  expect(textOf(htmlOf(engine("waiting"), { restored: false }))).toBe("伤害结果|内测");
});

test("简洁版：一个大数，色带和占比，下面三个小的；数字取整带千分位；不认识的伤害类型用它的键名", () => {
  expect(render(ok())).toBe("周期 DPS|3,333|物理|90%|plasma|10%|普攻期 DPS|1,111|技能期 DPS|2,222|技能期总伤|22,220");
});

test("目标数旁跟随当前主题的开关，默认值也显示，简洁和详细共用", () => {
  const context = (fields: Scheme["operator"], resultView: "simple" | "detail") => {
    scheme = { ...SCHEME, operator: [...SCHEME.operator, ...fields] };
    return textOf(htmlOf(ok(), { resultView })).split("第一层")[0].replaceAll("|", "");
  };
  for (const mode of ["simple", "detail"] as const) {
    for (const value of ["清晰", "混乱"]) {
      expect(context([{ key: "thoughtLoad", label: "思维负荷", value }], mode)).toMatch(`1 目标 / 思维${value}`);
    }
    const garden = context([
      { key: "candleHolder", label: "伺烛客", value: "否" },
      { key: "dygmnyTile", label: "在化境地块上", value: "是" },
    ], mode);
    expect(garden).toContain("1 目标 / 伺烛客 否 / 在化境地块上 是");
    expect(garden).not.toContain("思维");
    expect(context([], mode)).not.toMatch(/思维|伺烛客|化境地块/);
  }
});

test("几个敌人的写明是合计，旁边是主目标，下面一人一条；开了就不关、只放一次、只算普攻的各有标签", () => {
  const enemies = [steady, steady, steady];
  const several = render(ok({ summary: { ...summary, enemies } }));
  expect(several.startsWith("周期 DPS · 合计|3,333|主目标 DPS|3,333|")).toBe(true);
  expect(several).toMatch(/各目标周期 DPS\|目标 1～3\|3,333$/);
  expect(render(ok({ summary: { ...summary, mode: "whole" } }))).toContain("技能期 DPS|永久生效|2,222");
  expect(render(ok({ summary: { ...summary, once: true } }))).toContain("技能期 DPS|只放一次|2,222");
  expect(render(ok({ summary: { ...summary, idle: true } }))).toBe("普攻期 DPS|只算普攻|1,111|物理|100%");
  expect(render(ok())).not.toContain("合计");
});

describe("详细版", () => {
  const detail = (patch: object = {}, more: object = {}) => render(ok(patch), { resultView: "detail", ...more });

  test("主要的数、随机波动、主目标；每个敌人一行；一段一段的，最多两位小数。攻击力照面板表的写法，不加逗号", () => {
    const atkUsed = { attack: null, skill: { min: 1000, max: 2000.5 } };
    const panel = { base: { attackSpeed: 100 }, skill: { attackSpeed: 130.5 } };
    const enemy = (dps: number) => ({ attack: segment(0), skill: segment(dps), cycle: segment(dps / 2) });
    const text = detail({ panel, summary: { ...summary, atkUsed, enemies: [enemy(2000), enemy(111), enemy(111)] }, dice: { seeds: 64, cycleDps: { min: 3000.127, max: 3500 } } });
    expect(text).toBe(
      [
        "合计 周期 DPS|3,333|主目标 DPS|1,000|随机波动 |3,000.13～3,500",
        "每个敌人的 DPS|目标|普攻期|技能期|周期|1| · 主目标|0|2,000|1,000|2～3|0|111|55.5",
        "普攻期|1,111| DPS（合计）|物理|1,111|100%|总伤|11,110|时长（秒）|10|次数|5",
        "技能期|2,222| DPS（合计）|物理|2,222|100%|总伤|22,220|时长（秒）|10|次数|5|单击伤害|攻击力 |1000～2000.5|攻速 |130.5|物理|456.7",
        "周期|3,333| DPS（合计）|物理|3,000|90%|plasma|333|10%|总伤|33,330|时长（秒）|10|次数|5",
      ].join("|"),
    );
  });

  test("没有的不摆：一个敌人的没有逐个的表；开了就不关的没有总伤、时长、次数；旧版本的后端没有攻击力、攻速", () => {
    const text = detail({ summary: { ...summary, mode: "whole" } });
    expect(text).toBe("技能期 DPS|永久生效|2,222|普攻期|1,111| DPS|物理|1,111|100%|技能期|2,222| DPS|物理|2,222|100%|单击伤害|物理|456.7");
  });

  test("召唤物会打伤害的：构成下面一行写本体、召唤物各多少，单击里召唤物的另起一段。简洁版不写", () => {
    const part = (dps: number, summon: number) => ({ ...segment(dps), summons: { hits: 1, total: summon * 10, dps: summon } });
    const hitKinds = [{ segment: "skill", type: "phy", value: 456.7 }, { segment: "skill", type: "mag", value: 50, summon: true }];
    const patch = { summary: { ...summary, steady: { attack: part(1000, 250), skill: part(2000, 2000), cycle: part(1500, 900) }, hitKinds } };
    const text = detail(patch);
    expect(text).toContain("普攻期|1,000| DPS|物理|1,000|100%|本体|750|75%|召唤物|250|25%|总伤");
    expect(text).toContain("技能期|2,000| DPS|物理|2,000|100%|召唤物|2,000|100%|总伤|20,000|时长（秒）|10|次数|5|单击伤害|物理|456.7|召唤物|法术|50|");
    expect(text).toContain("周期|1,500| DPS|物理|1,500|100%|本体|600|40%|召唤物|900|60%|总伤");
    expect(render(ok(patch), { resultView: "simple" })).not.toMatch(/本体|召唤物/);
  });

  test("一种类型的单击：6 种逐个列，再多只写最小到最大", () => {
    const kinds = (n: number) => Array.from({ length: n }, (_, i) => ({ segment: "skill", type: "phy", value: 100 + i }));
    const cell = (n: number) => /单击伤害\|物理\|(.*?)\|周期/.exec(detail({ summary: { ...summary, hitKinds: kinds(n) } }))![1];
    expect([cell(6), cell(7), cell(80)]).toEqual(["100|101|102|103|104|105", "100～106", "100～179"]);
  });

  test("计算假设、公式估算是收着的两条，公式标明只算一个敌人；公式没有数时没有后一条", () => {
    const facts = { assumptions: [notice("sim", "a", "站桩"), notice("sim", "b", "站桩")], estimated: [notice("timing", "timing", "估的")] };
    const folds = (more?: object) => [...htmlOf(ok(facts), { resultView: "detail", ...more }).matchAll(/<button[^>]*aria-expanded="false"[^>]*>(.*?)<\/button>/g)].map(([, title]) => textOf(title));
    expect(folds()).toEqual(["计算假设|2 条"]);
    expect(folds({ calcOutput: formulaOf(777) })).toEqual(["计算假设|2 条", "公式估算|1 个敌人"]);
    // 收着的时候里面的东西不渲染
    expect(detail(facts, { calcOutput: formulaOf(777) })).not.toMatch(/站桩|777/);
  });
});

test("未计入：简洁版只列用户自己选的东西的名字，没有就不出现；详细版收成一条。藏品的不在这里，在件数那一行", () => {
  const unsupported = [notice("talent", "x", "没有做"), notice("topic", "某机制", "没有做"), notice("relic", "《归来》", "没有做")];
  expect(render(ok({ unsupported }))).toMatch(/未计入：某机制$/);
  expect(render(ok({ unsupported: unsupported.slice(0, 1) }))).not.toContain("未计入");
  expect(render(ok({ unsupported }), { resultView: "detail" })).toMatch(/未计入\|1 项$/);
});

test("藏品：只写总数；有停用、没有计入、只计入一部分的才多写几件，停用的也在总数里", () => {
  const relic = (id: string) => ({ id, name: `藏品${id}`, active: true });
  const line = () => /某敌人\|(.*?)\|周期/.exec(textOf(htmlOf(ok())))![1];
  expect(line()).toBe("无藏品");
  scheme = { ...SCHEME, relics: ["1", "2", "3", "4"].map(relic) };
  expect(line()).toBe("4 件藏品");
  statuses = new Map([["1", { state: "paused", reasons: [] }], ["2", { state: "partial", reasons: ["回复生命"] }], ["3", { state: "excluded", reasons: [] }]]);
  expect(line().replaceAll("|", "")).toBe("4 件藏品 · 1 件部分计入 · 1 件未计入 · 1 件已停用部分计入 藏品2没有算：回复生命未计入 藏品3已停用 藏品1");
});

describe("后端给不出数", () => {
  const BLANK = "—|普攻期 DPS|—|技能期 DPS|—|技能期总伤|—";
  const refusals: [name: string, state: EngineState, reason: string][] = [
    ["没有接入", engine("unsupported"), "这个技能还没有接入"],
    ["答不支持，用它给的原因", ok({ status: "unsupported", summary: null, reason: notice("sim", "x", "总攻击力是负数，算不出伤害") }), "总攻击力是负数，算不出伤害"],
    ["答不支持，旧版本的后端没有单独给原因", ok({ status: "unsupported", summary: null, unsupported: [notice("relic", "甲", "没算"), notice("skill", "x", "最后一条才是原因")] }), "最后一条才是原因"],
    ["答不支持，没有说原因", ok({ status: "unsupported", summary: null }), "这次算不出来"],
    ["没有形成循环", ok({ summary: { ...summary, steady: null } }), "没有形成完整的技能循环"],
    ["开了就不关的，一直没有开出来", ok({ summary: { ...summary, steady: null, mode: "whole" } }), "技能一直没有开出来"],
  ];
  const usable = (html: string) => ["锁定对比", "复制结果"].map((text) => !isDisabled(html, text));

  test.each(refusals)("%s，公式也没有数：「暂未支持」，原因在问号里，不能锁定、复制", (_name, engineState, reason) => {
    const html = htmlOf(engineState);
    expect(render(engineState)).toBe(`周期 DPS|暂未支持|${BLANK}`);
    expect(html).toContain(`aria-label="${reason}"`);
    expect(usable(html)).toEqual([false, false]);
  });

  test.each(refusals)("%s，公式有数：摆公式的，标上「公式估算」，能锁定、复制", (_name, engineState, reason) => {
    const html = htmlOf(engineState, { calcOutput: formulaOf(777) });
    expect(render(engineState)).toBe("周期 DPS|公式估算|777|物理|100%|普攻期 DPS|777|技能期 DPS|777|技能期总伤|777");
    expect(html).toContain(`aria-label="${reason}"`);
    expect(usable(html)).toEqual([true, true]);
    // 主要的位置已经是公式了，详细版不再收一份
    expect(render(engineState, { resultView: "detail" }).match(/公式估算/g)).toHaveLength(1);
  });

  test("公式只算一个敌人，选了几个的标出来", () => {
    scheme = { ...SCHEME, brief: { ...SCHEME.brief, targets: 3 } };
    expect(render(engine("unsupported"), { calcOutput: formulaOf(777) })).toContain("公式估算|1 个敌人|777");
  });

  test("不造成伤害的技能：照实说，不说没有接入", () => {
    expect(render(engine("unsupported"), { engineCatalog: catalog({ noDamageSkills: { s: "清单里的说明" } }) })).toBe(`周期 DPS|没有伤害|${BLANK}`);
  });

  test("没有算出来、清单取不到：「计算失败 · 重试」，不拿公式的顶上；详细版下面还看得到公式的", () => {
    for (const status of ["error", "catalogError"]) {
      const failed = engine(status, { error: "连不上计算服务" });
      expect(render(failed, { calcOutput: formulaOf(777), resultView: "simple" })).toBe(`周期 DPS|计算失败 ·|重试|${BLANK}`);
      expect(htmlOf(failed)).toContain('aria-label="连不上计算服务"');
      expect(usable(htmlOf(failed))).toEqual([false, false]);
      expect(render(failed, { resultView: "detail" })).toMatch(/公式估算\|1 个敌人$/);
    }
  });

  test("页面旧了：说要刷新，只说一处", () => {
    const text = textOf(htmlOf(engine("outdated", { error: "不用这一句" }), { calcOutput: formulaOf(777) }));
    expect(text).toContain("锁定对比|版本已更新，请刷新后继续计算|刷新|某人");
    expect(text).toContain(`周期 DPS|${BLANK}`);
  });
});

describe("正在算", () => {
  const BLANK = "—|普攻期 DPS|—|技能期 DPS|—|技能期总伤|—";
  const formula = { calcOutput: formulaOf(777) };

  test("还没有结果：照平常的样子排，数字都是「—」，不先摆公式的；等一小会儿才写「计算中」", () => {
    for (const engineState of [engine("waiting"), engine("computing")]) {
      waited = false;
      expect(render(engineState, formula)).toBe(`周期 DPS|${BLANK}`);
      waited = true;
      expect(render(engineState, formula)).toBe(`周期 DPS|计算中|${BLANK}`);
    }
    // 清单还没到、干员数据还没到也不报错
    expect(render(engine("waiting"), { engineCatalog: null, charInput: undefined })).toContain("—");
  });

  test("重新算的先留着上一次的数，等得久了都换成「—」；失败以后重试的马上说在算", () => {
    const again = engine("computing", { result: result() });
    expect(render(again)).toMatch(/^周期 DPS\|3,333/);
    waited = true;
    expect(render(again)).toBe(`周期 DPS|计算中|${BLANK}`);
    expect(render(ok())).not.toContain("计算中");
    waited = false;
    expect(render(engine("computing", { error: "连不上计算服务" }))).toBe(`周期 DPS|计算中|${BLANK}`);
  });

  test("换技能：上一个有数的先留着；答不支持、没有循环的马上收起来，不能拿来摆这一个的公式估算", () => {
    const refused = { status: "unsupported", summary: null, reason: notice("sim", "x", "上一个技能的原因") };
    for (const [i, old] of [result(), result(refused), result({ summary: { ...summary, steady: null } })].entries()) {
      const engineState = engine("computing", { result: { ...old, skillId: "上一个" } });
      expect(render(engineState, formula)).toMatch(i === 0 ? /^周期 DPS\|3,333/ : /^周期 DPS\|—/);
    }
  });
});

describe("锁定对比", () => {
  const baseline = (patch: object = {}) => ({ scheme: SCHEME, view: engineView(result() as never)!, formula: false, restore: vi.fn(), ...patch });
  const more = { ...SCHEME, relics: [{ id: "a", name: "甲", active: true, layer: "3 层" }] };

  test("配置一样：没有差别，不能恢复、替换；能解除", () => {
    const html = htmlOf(ok(), { baseline: baseline() });
    const text = textOf(html);
    expect(text).toContain("解除锁定|基准 周期 DPS|3,333|持平|恢复基准|替换基准");
    expect(text).toContain("方案对比|配置相同|");
    expect(text).toContain("伤害指标|基准|当前|变化|周期 DPS|3,333|3,333|持平|技能期总伤|22,220|22,220|持平");
    expect(["恢复基准", "替换基准"].map((name) => isDisabled(html, name))).toEqual([true, true]);
  });

  test("差了几处、差了多少；和各目标的条不一起摆", () => {
    scheme = more;
    const stronger = { ...summary, steady: { ...steady, cycle: segment(6666) }, enemies: [steady, steady] };
    const html = htmlOf(ok({ summary: stronger }), { baseline: baseline() });
    expect(textOf(html)).toContain("方案对比|1 项配置差异|");
    expect(textOf(html)).toContain("藏品|0 件 → 1 件|新增 1|甲 · 3 层|");
    expect(textOf(html)).toContain("合计 DPS|3,333|6,666|+100.0%|主目标 DPS|3,333|3,333|持平");
    expect(html).not.toContain("各目标");
    expect(["恢复基准", "替换基准"].map((name) => isDisabled(html, name))).toEqual([false, false]);
  });

  test("换了敌人、换了口径：标题那里写「跨场景对比」，不写百分比", () => {
    scheme = { ...SCHEME, stage: [{ key: "enemy", label: "敌人", value: "别的敌人" }] };
    const text = textOf(htmlOf(ok({ summary: { ...summary, mode: "whole" } }), { baseline: baseline() }));
    expect(text).toContain("基准 DPS|3,333|跨场景对比|");
    expect(text).toContain("跨场景对比 · 敌人变化 · 关卡条件变化 · 统计口径变化");
  });

  test("当前这一边没有数：基准的照旧，差别写「—」并说原因；能恢复，不能替换", () => {
    scheme = more;
    const html = htmlOf(engine("unsupported"), { baseline: baseline() });
    const text = textOf(html);
    expect(text).toContain("当前方案暂未支持，无法计算伤害差异");
    expect(text).toContain("周期 DPS|3,333|—|—|技能期总伤|22,220|—|—");
    expect(["恢复基准", "替换基准", "解除锁定"].map((name) => isDisabled(html, name))).toEqual([false, true, false]);
  });

  test("基准是公式估算的，一直标着", () => {
    const text = textOf(htmlOf(ok(), { baseline: baseline({ formula: true }) }));
    expect(text).toContain("0 藏品 · 公式估算|");
    expect(text).toContain("跨场景对比 · 统计口径变化");
  });
});

test("写死的文字里没有内部用语", () => {
  const facts = { unsupported: [notice("equip", "x", "没有做")], assumptions: [notice("sim", "a", "站桩")] };
  const html = ["simple", "detail"].map((resultView) => htmlOf(ok(facts), { resultView, calcOutput: formulaOf(777) })).join("");
  expect(html).not.toMatch(/样本|实验|模拟出来/);
  expect(findInternalWords(html)).toEqual([]);
});

test("重算时暂留的旧数字不能搭着新配置复制或锁定", () => {
  const html = htmlOf(engine("computing", { result: result() }));
  expect(textOf(html)).toContain("3,333");
  for (const action of ["锁定对比", "复制结果"]) {
    expect(isDisabled(html, action)).toBe(true);
    expect(isDisabled(htmlOf(ok()), action)).toBe(false);
  }
});
