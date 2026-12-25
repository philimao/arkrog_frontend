/**
 * 引擎面板和场景选项照清单和结果通用地渲染：清单加选项、结果多出不认识的字段或伤害类型，界面的代码都不用改。
 * 只渲染成静态的 HTML，store 和下拉用替身；真实的点击在页面上核对。
 */
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, test, vi } from "vitest";
import { ENGINE_API_VERSION, type EnginePublicResult } from "~/modules/Tool/DamageCalculator/engine-api/types";
import { findInternalWords } from "./internal-words";
import { everyKind } from "./scenario-options";

const { all } = everyKind;
const state: Record<string, unknown> = {};
vi.doMock("~/stores/damageCalculatorStore", () => ({ useDamageCalculatorStore: (select: (s: unknown) => unknown) => select(state) }));
vi.doMock("@heroui/react", () => ({ Button: () => null }));
type Select = Record<"label" | "description", string> & {
  array: unknown[];
  getValue: (item: unknown) => string;
  getKey: (item: unknown) => string;
  selectedKeys: string[];
  onChange: (event: { target: { value: string } }) => void;
};
let selects: Select[] = [];
vi.doMock("~/modules/Tool/components/ToolSelect", () => ({ default: (props: Select) => (selects.push(props), null) }));
// 几个计算器模块互相引用，要先从入口进
await import("~/modules/Tool/DamageCalculator/calculator");
const { EngineResultDisplay } = await import("~/modules/Tool/DamageCalculator/OperatorSection/EngineResultDisplay");
const { ScenarioOptions } = await import("~/modules/Tool/DamageCalculator/OperatorSection/ScenarioOptions");
const setEngineScenario = vi.fn();

const segment = { frames: 30, hits: 1, total: 6, byType: { phy: 1, mag: 0, pure: 0, element: 2, plasma: 3 }, dps: 6, future: 1 };
const result = {
  schemaVersion: ENGINE_API_VERSION, dataVersion: "", status: "ok", operatorId: "op", skillId: "s", dice: null,
  summary: {
    mode: "last", steady: { attack: segment, skill: segment, cycle: segment, future: {} }, idle: false, once: false, bigCycle: null,
    hitKinds: [{ segment: "skill", type: "plasma", value: 3, future: 1 }], future: [1],
  },
  unsupported: [], assumptions: [], estimated: [], panel: { atk: 1 },
} as unknown as EnginePublicResult;
const render = () => renderToStaticMarkup(createElement(EngineResultDisplay));
const renderOptions = () => {
  selects = [];
  return renderToStaticMarkup(createElement(ScenarioOptions));
};
beforeEach(() => {
  const zero = { dps: {}, total_damage: {} };
  Object.assign(state, {
    engineState: { status: "ok", result, error: null }, setEngineState: vi.fn(), engineScenario: { policy: "burst" }, setEngineScenario,
    engineCatalog: { schemaVersion: ENGINE_API_VERSION, operators: [{ id: "op", name: "某人", skills: [{ id: "s", scenarioOptions: all }], tokenIds: [] }], noDamageSkills: {} },
    calcOutput: { attack: zero, skill: zero, cycle: zero }, charInput: { skillKey: "s" }, charData: { position: "MELEE" }, activeCharName: "某人",
  });
});

test("每种类型一个下拉，名字、说明、当前值来自清单；不认识的类型不显示", () => {
  const html = renderOptions();
  expect(html).toContain("只影响下面的伤害结果，不改面板");
  expect(selects.map(({ label, array, getValue, selectedKeys }) => [label, array.map(getValue), selectedKeys])).toEqual([
    ["阻挡", ["是", "否"], ["1"]],
    ["摆好了", ["是", "否"], ["1"]],
    ["怎么放", ["马上放", "攒满连放"], ["burst"]],
    ["几个敌人", ["1", "2", "3"], ["1"]],
  ]);
  // 说明写在下拉外面，不交给下拉自己显示：那样标签会压在选中的值上
  expect(selects.map(({ description }) => description)).toEqual([undefined, undefined, undefined, undefined]);
  expect(html.split("攒着放还是马上放")).toHaveLength(2);
  // 写回去的是带类型的值，不是下拉的键
  selects[0].onChange({ target: { value: "0" } });
  selects[3].onChange({ target: { value: "2" } });
  expect(setEngineScenario.mock.calls).toEqual([[{ policy: "burst", blocking: false }], [{ policy: "burst", count: 2 }]]);
});

test("结果里有不认识的伤害类型、多出来的字段：类型照样显示，字段无视", () => {
  const html = render();
  for (const text of ["物理", "元素", "plasma"]) expect(html).toContain(`<label>${text}</label>`);
  expect(html).not.toContain("<label>法术</label>");
  expect(html).toContain("单击 plasma 3");
});

const panelOf = (atk: number) => ({ atk, def: 500, maxHp: 3000.5, attackSpeed: 115 });

test("后端带了面板：平时和技能期各一行，放不出来的技能也照样显示；没带就不显示", () => {
  const show = (patch: object) => {
    Object.assign(state, { engineState: { status: "ok", error: null, result: { ...result, ...patch } } });
    return render();
  };
  const panel = { base: panelOf(1000), skill: panelOf(2500) };
  const html = show({ panel });
  expect(html).toContain("<b>平时面板</b><span>攻击力 1000、防御 500、生命 3000.50、攻速 115</span>");
  expect(html).toContain("<b>技能期面板</b><span>攻击力 2500、防御 500、生命 3000.50、攻速 115</span>");
  for (const nothing of [null, undefined]) expect(show({ panel: nothing })).not.toContain("面板");
  const idle = show({ panel, summary: { ...result.summary, idle: true } });
  expect(idle).toContain("平时面板");
  expect(idle).toContain("技能期面板");
});

describe("几个敌人", () => {
  const show = (dps: [attack: number, skill: number, cycle: number][] | undefined, patch: object = {}) => {
    const enemies = dps?.map(([attack, skill, cycle]) => ({
      attack: { ...segment, dps: attack }, skill: { ...segment, dps: skill }, cycle: { ...segment, dps: cycle },
    }));
    Object.assign(state, { engineState: { status: "ok", error: null, result: { ...result, summary: { ...result.summary, enemies, ...patch } } } });
    return render();
  };
  const lines = (html: string) => [...html.matchAll(/<b>(第 [^<]*个各?)<\/b><span>([^<]*)<\/span>/g)].map(([, name, text]) => `${name}：${text}`);

  test("数值全不同：一个一行，写明上面是合计", () => {
    const html = show([[100, 300.5, 200], [50, 150, 100], [25, 75, 50]]);
    expect(lines(html)).toEqual([
      "第 1 个：普攻期 100、技能期 300.50、周期 200",
      "第 2 个：普攻期 50、技能期 150、周期 100",
      "第 3 个：普攻期 25、技能期 75、周期 50",
    ]);
    expect(html).toContain("，3 个敌人合计");
    expect(html).toContain("每个敌人的 DPS");
    expect(html).toContain("打 3 个站在同一格的站桩敌人");
  });

  test("挨着的几个显示出来一样的合成一行；不挨着的不合", () => {
    expect(lines(show([[100, 300, 200], [0, 150, 100], [0, 150.001, 100]]))).toEqual([
      "第 1 个：普攻期 100、技能期 300、周期 200",
      "第 2～3 个各：普攻期 0、技能期 150、周期 100",
    ]);
    expect(lines(show([[1, 1, 1], [2, 2, 2], [1, 1, 1]]))).toHaveLength(3);
  });

  test("6 个", () => {
    const rest = Array.from({ length: 5 }, (): [number, number, number] => [0, 150, 100]);
    expect(lines(show([[100, 300, 200], ...rest]))).toEqual([
      "第 1 个：普攻期 100、技能期 300、周期 200",
      "第 2～6 个各：普攻期 0、技能期 150、周期 100",
    ]);
  });

  test("只摆一段的技能，每个敌人也只写那一段", () => {
    expect(lines(show([[1, 300, 200], [2, 300, 100]], { once: true }))).toEqual(["第 1～2 个各：技能期 300"]);
  });

  test("没有这个字段（一个敌人、旧版本的后端）：不显示", () => {
    const html = show(undefined);
    expect(lines(html)).toEqual([]);
    expect(html).not.toMatch(/敌人合计|每个敌人/);
    expect(html).toContain("打一个站桩敌人");
  });
});

test("主结果里不再有公式的数，写死的文字里没有内部用语", () => {
  const some = { dps: { phy: 777 }, total_damage: { phy: 777 } };
  Object.assign(state, {
    calcOutput: { attack: some, skill: some, cycle: some },
    engineState: { status: "ok", error: null, result: { ...result, estimated: [{ scope: "timing", id: "timing", message: "某个动作" }] } },
  });
  const html = render();
  expect(html).toContain("伤害结果");
  expect(html).not.toContain("777");
  expect(html).not.toMatch(/公式|官方|样本|实验/);
  expect(findInternalWords(html)).toEqual([]);
});

test("场景选项不看有没有结果：答不支持、出错、还在等的时候都在，不然选了算不了的选项就改不回去；结果区里不再有", () => {
  const states = [
    { status: "ok", error: null, result: { ...result, status: "unsupported", summary: null, panel: null } },
    { status: "error", error: "连不上", result: null },
    { status: "waiting", error: null, result: null },
    { status: "computing", error: null, result },
  ];
  for (const engineState of states) {
    Object.assign(state, { engineState });
    renderOptions();
    expect(selects.map(({ label }) => label), engineState.status).toEqual(["阻挡", "摆好了", "怎么放", "几个敌人"]);
    selects = [];
    render();
    expect(selects, engineState.status).toEqual([]);
  }
});

test("引擎答不支持：显示引擎给的原因，不说没有接入；清单里没有的技能才说没有接入", () => {
  const notice = (scope: string, id: string, message: string) => ({ scope, id, message });
  const unsupported = [notice("relic", "某藏品", "这件没有算"), notice("skill", "x", "某个输入引擎处理不了")];
  const refused = (list: unknown[]) => ({ status: "ok", error: null, result: { ...result, status: "unsupported", summary: null, unsupported: list } });
  Object.assign(state, { engineState: refused(unsupported) });
  let html = render();
  expect(html).toContain("引擎这次给不出结果：某个输入引擎处理不了。");
  expect(html).toContain("这件没有算（某藏品）");
  expect(html).not.toContain("还没有接入");
  // 后端单独给了原因的，用它，不看列表的顺序；同一条不再列一遍
  const withReason = refused([unsupported[1], unsupported[0]]);
  Object.assign(state, { engineState: { ...withReason, result: { ...withReason.result, reason: { ...unsupported[1] } } } });
  html = render();
  expect(html).toContain("引擎这次给不出结果：某个输入引擎处理不了。");
  expect(html).toContain("这件没有算（某藏品）");
  expect(html.split("某个输入引擎处理不了")).toHaveLength(2);
  Object.assign(state, { engineState: refused([]) });
  expect(render()).toContain("引擎这次给不出结果，没有说明原因。");

  Object.assign(state, { engineState: { status: "unsupported", result: null, error: null } });
  html = render();
  expect(html).toContain("还没有接入逐帧引擎");
  expect(html).not.toContain("给不出结果：");
  // 不造成伤害的技能照清单的说明写
  Object.assign(state, { engineCatalog: { schemaVersion: ENGINE_API_VERSION, operators: [], noDamageSkills: { s: "只治疗，不造成伤害" } } });
  html = render();
  expect(html).toContain("只治疗，不造成伤害。");
  expect(html).not.toContain("还没有接入");
});

test("没有选项的技能、没接入的技能、只有页面不认识的选项、清单还没到：场景这一块不渲染", () => {
  const catalogOf = (scenarioOptions: unknown[]) => ({
    schemaVersion: ENGINE_API_VERSION, operators: [{ id: "op", name: "某人", skills: [{ id: "s", scenarioOptions }], tokenIds: [] }], noDamageSkills: {},
  });
  for (const scenarioOptions of [[], [{ key: "x", kind: "slider", label: "没见过的", default: 1 }]]) {
    Object.assign(state, { engineCatalog: catalogOf(scenarioOptions) });
    expect(renderOptions()).toBe("");
  }
  Object.assign(state, { engineCatalog: catalogOf(all), charInput: { skillKey: "other" } });
  expect(renderOptions()).toBe("");
  Object.assign(state, { engineCatalog: null, charInput: undefined, charData: undefined, engineState: { status: "waiting", result: null, error: null } });
  expect(renderOptions()).toBe("");
  expect(render()).toContain("伤害结果");
});
