/**
 * 场景条照清单通用地摆：清单加选项，界面的代码不用改。哪些该显示的规则见 `engine-scenario.test.ts`。
 * 只渲染成静态的 HTML，store 和分段按钮用替身；真实的点击、键盘在页面上核对。
 */
import { createElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, expect, test, vi } from "vitest";
import { ENGINE_API_VERSION } from "~/modules/Tool/DamageCalculator/engine-api/types";
import { everyKind } from "./scenario-options";

const { all, blocking, count } = everyKind;
const state: Record<string, unknown> = {};
vi.doMock("~/stores/damageCalculatorStore", () => ({ useDamageCalculatorStore: (select: (s: unknown) => unknown) => select(state) }));
vi.doMock("@heroui/react", () => ({ Tooltip: ({ children }: { children: ReactNode }) => children }));
interface Control {
  label: string;
  options: { value: string; label: string }[];
  value: string;
  onChange: (value: string) => void;
}
let controls: Control[] = [];
vi.doMock("~/components/ui/SegmentedControl", () => ({ SegmentedControl: (props: Control) => (controls.push(props), null) }));
interface SelectProps {
  "aria-label": string;
  array: { key: string; label: string }[];
  selectedKeys: string[];
  onSelectionChange: (keys: Set<string>) => void;
}
let selects: SelectProps[] = [];
vi.doMock("~/modules/Tool/components/ToolSelect", () => ({ default: (props: SelectProps) => (selects.push(props), null) }));
// 几个计算器模块互相引用，要先从入口进
await import("~/modules/Tool/DamageCalculator/calculator");
const { ScenarioOptions } = await import("~/modules/Tool/DamageCalculator/OperatorSection/ScenarioOptions");
const setEngineScenario = vi.fn();
const catalogOf = (scenarioOptions: unknown[]) => ({
  schemaVersion: ENGINE_API_VERSION,
  operators: [{ id: "op", name: "某人", skills: [{ id: "s", scenarioOptions }], tokenIds: [] }],
  noDamageSkills: {},
});
const render = (patch: object = {}) => {
  controls = [];
  selects = [];
  Object.assign(state, patch);
  return renderToStaticMarkup(createElement(ScenarioOptions));
};
const shown = () => controls.map(({ label }) => label);
beforeEach(() => {
  setEngineScenario.mockClear();
  Object.assign(state, {
    engineScenario: { policy: "burst" }, setEngineScenario, engineCatalog: catalogOf(all),
    charInput: { skillKey: "s", phaseLevel: 2, level: 90 }, charData: { position: "MELEE" },
  });
});

test("每个选项一排按钮，名字、能选的、现在的值都来自清单；不认识的类型不显示", () => {
  render();
  expect(controls.map(({ label, options, value }) => [label, options.map((option) => option.label), value])).toEqual([
    ["阻挡", ["是", "否"], "1"],
    ["摆好了", ["是", "否"], "1"],
    ["怎么放", ["马上放", "攒满连放"], "burst"],
    ["几个敌人", ["1", "2", "3"], "1"],
  ]);
  // 写回去的是带类型的值，不是按钮的键；没碰过的选项不写
  controls[0].onChange("0");
  controls[3].onChange("2");
  expect(setEngineScenario.mock.calls).toEqual([[{ policy: "burst", blocking: false }], [{ policy: "burst", count: 2 }]]);
});

test("多于 6 档的用下拉，不用一长排按钮；写回去的一样是数字", () => {
  const stacks = { ...count, key: "stacks", label: "叠层", min: 0, max: 10, default: 10 };
  render({ engineCatalog: catalogOf([{ ...count, max: 6 }, stacks]) });
  expect(shown()).toEqual(["几个敌人"]);
  expect(selects.map((select) => [select["aria-label"], select.array.map(({ label }) => label).join(), select.selectedKeys])).toEqual([["叠层", "0,1,2,3,4,5,6,7,8,9,10", ["10"]]]);
  selects[0].onSelectionChange(new Set(["3"]));
  expect(setEngineScenario.mock.calls).toEqual([[{ policy: "burst", stacks: 3 }]]);
});

test("没有标题和说明文字：选项的说明收在问号里，几选一里每一项的说明不显示", () => {
  const html = render();
  expect(html).toMatch(/^<div role="group" aria-label="场景"/);
  expect(html.replace(/<[^>]+>/g, "|").replace(/\|+/g, "|")).toBe("|阻挡|摆好了|怎么放|几个敌人|");
  expect(html.match(/<button[^>]*aria-label="[^"]*"/g)).toEqual([expect.stringContaining('aria-label="攒着放还是马上放"')]);
  expect(html).not.toContain("先攒满");
});

test("照清单里的 `when` 摆：练度、模组、别的选项现在的值", () => {
  const needsModule = { ...blocking, when: { equip: [{ id: "m", minLevel: 3 }] } };
  const needsEnemies = { ...everyKind.placed, when: { scenario: [{ key: "count", atLeast: 2 }] } };
  const engineCatalog = catalogOf([needsModule, needsEnemies, count]);
  const charInput = { skillKey: "s", phaseLevel: 2, level: 90, uniEquipId: "m", uniEquip: { equipLevel: 3 } };
  render({ engineCatalog });
  expect(shown()).toEqual(["几个敌人"]);
  render({ charInput });
  expect(shown()).toEqual(["阻挡", "几个敌人"]);
  render({ engineScenario: { count: 2 } });
  expect(shown()).toEqual(["阻挡", "几个敌人", "摆好了"]);
});

test("不看有没有结果：答不支持、出错、还在等的时候都在，不然选了算不了的选项就改不回去", () => {
  for (const status of ["ok", "error", "waiting", "computing"]) {
    render({ engineState: { status, error: null, result: null } });
    expect(shown(), status).toEqual(["阻挡", "摆好了", "怎么放", "几个敌人"]);
  }
});

test("一个能摆的都没有时整条不显示：没有选项、都没有用、页面都不认识、没接入、清单还没到", () => {
  const useless = [{ ...blocking, when: { never: true } }];
  for (const scenarioOptions of [[], useless, [everyKind.unknown]]) expect(render({ engineCatalog: catalogOf(scenarioOptions) })).toBe("");
  expect(render({ engineCatalog: catalogOf(all), charInput: { skillKey: "other" } })).toBe("");
  expect(render({ engineCatalog: null, charInput: undefined, charData: undefined })).toBe("");
});
