/**
 * 养成那几个控件：没解锁的技能、带不了的模组置灰，等级框显示当前等级和范围。
 * 只渲染成静态的 HTML，下拉用替身；状态用真实的 store 动作摆，点击在页面上核对。
 */
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeAll, expect, test, vi } from "vitest";
import { createCalculator } from "./engine/harness";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
let selects: Record<string, Any> = {};
let input: Any;
let render: () => void;
let store: () => Any;
beforeAll(async () => {
  await createCalculator();
  const { useDamageCalculatorStore: real } = await import("~/stores/damageCalculatorStore");
  const { useGameDataStore } = await import("~/stores/gameDataStore");
  const { skill_table, uniequip_table } = useGameDataStore.getState() as Any;
  store = real.getState as Any;
  store().setActiveCharName("银灰", skill_table, uniequip_table);
  // 静态渲染时 zustand 给的是初始状态，换成当前的
  vi.doMock("~/stores/damageCalculatorStore", () => ({ useDamageCalculatorStore: (select: (s: Any) => unknown = (s) => s) => select(store()) }));
  vi.doMock("~/modules/Tool/components/ToolSelect", () => ({ default: (props: Any) => ((selects[props.label] = props), null) }));
  vi.doMock("@heroui/react", () => ({ Button: () => null, Tooltip: () => null, Input: (props: Any) => ((input = props), null) }));
  for (const path of ["~/components/Character/Operator/OperatorAvatar", "~/components/Character/CustomIcon"]) vi.doMock(path, () => ({ default: () => null }));
  vi.doMock("~/modules/Tool/DamageCalculator/OperatorSection/OperatorModifier", () => ({ default: () => null }));
  vi.doMock("~/modules/Tool/DamageCalculator/OperatorSection/OperatorAttributes", () => ({ default: () => null }));
  vi.doMock("~/modules/Tool/DamageCalculator/EnemySection/EnemyMiniPreview", () => ({ default: () => null }));
  vi.resetModules();
  // 几个计算器模块互相引用，要先从入口进
  await import("~/modules/Tool/DamageCalculator/calculator");
  const { default: OperatorDisplay } = await import("~/modules/Tool/DamageCalculator/OperatorSection/OperatorDisplay");
  render = () => {
    selects = {};
    renderToStaticMarkup(createElement(OperatorDisplay));
  };
}, 60_000);

test("满练：都能选，没有置灰的", () => {
  render();
  for (const label of ["选择精英化阶段", "技能等级", "选择模组", "模组等级"]) expect(selects[label].isDisabled, label).toBeFalsy();
  expect(selects["选择技能"].disabledKeys).toEqual([]);
  expect(selects["选择模组"].disabledKeys).toEqual([]);
  expect(input).toMatchObject({ value: "90", title: "可填 1～90" });
});

test("精英 0：没解锁的技能置灰并说明，模组整个置灰、显示「无模组」那一项", () => {
  store().setPhaseLevel("0");
  render();
  const skill = selects["选择技能"];
  expect(skill.disabledKeys).toEqual(["skchr_svrash_2", "skchr_svrash_3"]);
  expect(skill.array.map(skill.getDescription)).toEqual([undefined, "当前练度没有解锁", "当前练度没有解锁"]);
  expect(selects["技能等级"].array).toHaveLength(4);
  expect(selects["选择模组"]).toMatchObject({ isDisabled: true, selectedKeys: ["uniequip_001_svrash"], disabledKeys: ["uniequip_002_svrash"] });
  expect(selects["模组等级"].isDisabled).toBe(true);
  expect(input).toMatchObject({ value: "50", title: "可填 1～50" });
});
