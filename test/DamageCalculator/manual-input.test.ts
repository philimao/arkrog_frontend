/** 手填的数夹在范围里：再离谱的输入也变成有限的数，正常的输入原样通过 */
import { describe, expect, test } from "vitest";
import { createStore } from "zustand/vanilla";
import { devtools } from "zustand/middleware";
import { immer } from "zustand/middleware/immer";
// 几个计算器模块互相引用，要先从入口进
import "~/modules/Tool/DamageCalculator/calculator";
import { clampManual, levelLimit, MANUAL_LIMITS, manualRangeText, parseCharModifier, parseCopperLayer, parseLevel, parseRelicLayer } from "~/modules/Tool/DamageCalculator/manual-input";
import { copperLayerLimit, declaredMaxLayer, relicLayerLimit } from "~/modules/Tool/DamageCalculator/relics/layer-limit";
import { initialState } from "~/stores/damageCalculator/calcConstants";
import type { DCalculatorActions, DCalculatorState } from "~/stores/damageCalculator/calcTypes";
import { createRelicSlice } from "~/stores/damageCalculator/slices/relicSlice";
import type { RelicBuff } from "~/types/gameData";

const modifier = (atkOutPercent: string, atkInPercent: string, atkFinal: string, atkSpd: string) =>
  parseCharModifier({ atkOutPercent, atkInPercent, atkFinal, atkSpd });

describe("手填加成", () => {
  test("范围内的原样通过，攻速取整数", () => {
    expect(modifier("35.5", "-20", "-300", "45.9")).toEqual({ atkOutPercent: 35.5, atkInPercent: -20, atkFinal: -300, atkSpd: 45 });
  });

  test("超出范围的、无穷大的夹到两头", () => {
    const { atkPercent, atkFinal, attackSpeed } = MANUAL_LIMITS;
    const at = (end: "min" | "max") => ({ atkOutPercent: atkPercent[end], atkInPercent: atkPercent[end], atkFinal: atkFinal[end], atkSpd: attackSpeed[end] });
    expect(modifier("99999999", "1e300", "1e999", "99999999")).toEqual(at("max"));
    expect(modifier("-101", "-1e300", "-Infinity", "-99999999")).toEqual(at("min"));
  });

  test("不是数字的按 0 算", () => {
    expect(modifier("", "abc", "-", " ")).toEqual({ atkOutPercent: 0, atkInPercent: 0, atkFinal: 0, atkSpd: 0 });
  });
});

test("藏品层数：0～999 的整数", () => {
  expect(["0", "12", "3.7", "-5", "1000", "9".repeat(400), "x", ""].map((text) => parseRelicLayer(text))).toEqual([0, 12, 3, 0, 999, 999, 0, 0]);
});

test("藏品层数在 store 里也夹住，返回写回输入框的字", () => {
  const store = createStore<DCalculatorState & DCalculatorActions>()(
    devtools(immer((...args) => ({ ...initialState, ...createRelicSlice(...args) }) as DCalculatorState & DCalculatorActions)),
  );
  const { topic } = store.getState().rogueInput;
  store.setState((state) => void (state.relicWrapperMap[topic] = { x: { id: "x", layer: 1 } } as never));
  expect(store.getState().setRelicLayer("x", "123456")).toBe("999");
  expect(store.getState().relicWrapperMap[topic].x.layer).toBe(999);
  expect(store.getState().setRelicLayer("x", "-3")).toBe("0");
});

/** 解包里的写法，只留和上限有关的键 */
const buff = (key: string, blackboard: Record<string, number>): RelicBuff => ({
  key,
  blackboard: Object.entries(blackboard).map(([k, value]) => ({ key: k, value, valueStr: null })) as RelicBuff["blackboard"],
});

test.each<[string, RelicBuff[], number | undefined]>([
  ["圆石祭坛：写在攒层数的那条里", [buff("layer_after_battle_data", { max: 10 }), buff("layer_char_attribute_mul", { atk: 0.05 })], 10],
  ["老磨盘：写在效果里", [buff("global_buff_normal", { attack_speed: 6, max_stack_cnt: 10 })], 10],
  ["折戟-裂岩：最多几名干员", [buff("char_ability_new", { atk: 0.08, max_valid_stack_cnt: 8 })], 8],
  ["树海贵宾套餐", [buff("global_buff_normal", { max_hp: 0.03, cnt_max: 50 })], 50],
  ["乌萨斯弯刀（重铸）：两处都写了，取小的", [buff("global_buff_layer", { max_stack_cnt: 99 }), buff("layer_zone_in_up_elite_down", { max: 6 })], 6],
  ["断杖-波纹：只写了倍率的上限", [buff("global_buff_normal", { damage_scale_factor: 0.12, max_value: 1.96 })], 8],
  ["久居之手：带着另一件时能多叠", [buff("global_buff_normal", { max_stack_cnt: 5 }), buff("global_buff_normal", { max_stack_cnt_override: 8 })], 8],
  ["花-武人之争：通宝", [buff("copper_unlock_layer", { max: 3 })], 3],
  ["老蒲扇：没写；max_hp 不是上限", [buff("char_squad_attribute_mul", { atk: 0.1, max_hp: 0.5 })], undefined],
])("数据里写的上限：%s", (_name, buffs, max) => {
  expect(declaredMaxLayer(buffs)).toBe(max);
  expect(relicLayerLimit({ buffs })).toEqual({ min: 0, max: max ?? 999 });
  expect(copperLayerLimit({ buffs })).toEqual({ min: 1, max: max ?? 999 });
});

test("store 按每件自己的上限夹；层数同步的几件各按各的", () => {
  const store = createStore<DCalculatorState & DCalculatorActions>()(
    devtools(immer((...args) => ({ ...initialState, ...createRelicSlice(...args) }) as DCalculatorState & DCalculatorActions)),
  );
  const { topic } = store.getState().rogueInput;
  // “岁花”和飞驮客运填的都是编队里的伺烛客人数，改一件另一件跟着变
  const caps = { rogue_5_relic_custog_11: 15, rogue_5_relic_explore_6: 10, open: undefined };
  store.setState((state) => {
    state.relicWrapperMap[topic] = Object.fromEntries(Object.keys(caps).map((id) => [id, { id, layer: 1 }])) as never;
    state.relicDataMap[topic] = Object.fromEntries(
      Object.entries(caps).map(([id, max]) => [id, { id, buffs: [buff("global_buff_normal", max ? { max_stack_cnt: max } : {})] }]),
    ) as never;
  });
  const layers = () => Object.values(store.getState().relicWrapperMap[topic]).map(({ layer }) => layer);
  expect(store.getState().setRelicLayer("rogue_5_relic_custog_11", "999")).toBe("15");
  expect(layers()).toEqual([15, 10, 1]);
  expect(store.getState().setRelicLayer("rogue_5_relic_explore_6", "12")).toBe("10");
  expect(layers()).toEqual([12, 10, 1]);
  expect(store.getState().setRelicLayer("open", "500")).toBe("500");
});

test("通宝投出的次数：至少 1", () => {
  expect(["3", "2.9", "0", "-4", "Infinity", "", "x"].map((text) => parseCopperLayer(text))).toEqual([3, 2, 1, 1, 999, 1, 1]);
});

test("干员等级：夹到 1～满级；清空了、填的不是数字就还是原来的等级", () => {
  const limit = levelLimit(90);
  expect(["45", "999", "0", "-3", "59.9", "1e3"].map((text) => parseLevel(text, limit, 60))).toEqual([45, 90, 1, 1, 59, 1]);
  expect(["", " ", "abc", "级"].map((text) => parseLevel(text, limit, 60))).toEqual([60, 60, 60, 60]);
  // 原来的等级在新范围外（换了阶段）也夹回来
  expect(parseLevel("", levelLimit(50), 80)).toBe(50);
});

test("没写上限的只夹一头；提示写明范围", () => {
  expect(clampManual(-1, { min: 0 })).toBe(0);
  expect(clampManual(5e9, { min: 0 })).toBe(5e9);
  expect(manualRangeText(MANUAL_LIMITS.enemyMagicResistance)).toBe("可填 0～100");
});
