import type { RelicBuff } from "~/types/gameData";
import { MANUAL_LIMITS, type ManualLimit } from "../manual-input";

/**
 * 一件藏品或通宝，层数框里最多能填几。数据里写了上限的按它自己的，没写的返回 undefined。
 *
 * 解包里有三种写法，同时出现时取最小的那个：
 * - 说明层数怎么攒的那条 buff（`layer_…`、`copper_unlock_layer`）里的 `max`；
 * - 效果自己的 `max_stack_cnt`、`max_valid_stack_cnt`、`cnt_max`。另有 `max_stack_cnt_override` 的（久居之手，
 *   带着锈刃-久居时）放宽到它：输入框不看另一件带没带；
 * - 断杖-波纹、断杖-和声只写了倍率的上限 `max_value` 和每层加多少，换算成层数。
 */
export function declaredMaxLayer(buffs: RelicBuff[]): number | undefined {
  const caps: number[] = [];
  const overrides: number[] = [];
  for (const { key, blackboard } of buffs) {
    const value = (name: string) => blackboard.find((bb) => bb.key === name)?.value;
    if (key.startsWith("layer_") || key === "copper_unlock_layer") caps.push(value("max") ?? Infinity);
    for (const name of ["max_stack_cnt", "max_valid_stack_cnt", "cnt_max"]) caps.push(value(name) ?? Infinity);
    overrides.push(value("max_stack_cnt_override") ?? 0);
    const [maxValue, perLayer] = [value("max_value"), value("damage_scale_factor")];
    if (maxValue && perLayer) caps.push(Math.round((maxValue - 1) / perLayer));
  }
  const cap = Math.max(Math.min(...caps), ...overrides);
  return Number.isFinite(cap) ? cap : undefined;
}

const limitOf = (base: ManualLimit, buffs: RelicBuff[] | undefined): ManualLimit => ({
  min: base.min,
  max: Math.min(declaredMaxLayer(buffs ?? []) ?? base.max, base.max),
});

/** 藏品层数框的范围 */
export const relicLayerLimit = (relic: { buffs: RelicBuff[] } | undefined): ManualLimit => limitOf(MANUAL_LIMITS.relicLayer, relic?.buffs);
/** 写在层数框后面的上限，让人看得出现在是不是叠满了。数据里没写上限、或者写的是 999（等于不封顶）的，不写 */
export function shownLayerCap(relic: { buffs: RelicBuff[] }): number | undefined {
  const { max } = relicLayerLimit(relic);
  return max < MANUAL_LIMITS.relicLayer.max ? max : undefined;
}
/** 通宝「共计投出」框的范围 */
export const copperLayerLimit = (copper: { buffs: RelicBuff[] } | undefined): ManualLimit => limitOf(MANUAL_LIMITS.copperLayer, copper?.buffs);
