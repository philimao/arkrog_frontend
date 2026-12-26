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
/** 层数框里填的其实是人数、件数的，框前面写明填什么。按效果键 */
const LAYER_LABELS: Record<string, string> = {
  rogue_3_rangedATKUp: "人数", // 岩角号：周围 4 格
  rogue_3_rangedATKSpeedUp: "人数", // 不灭的火炬：周围 4 格
  rogue_6_char_invisible_aura: "人数", // 犬植浆
  rogue_2_atk_up_in_range: "辅助", // 支柱-援护
  rogue_3_relic_book_4: "近卫", // 折戟-战吼、折戟-裂岩
  rogue_3_relic_book_6: "狙击", // 残弩-连珠
  rogue_6_medic_book_2: "医疗", // 医者-地缘策略
  rogue_5_token_attri_up_aura: "数量", // 电弧的掌机：场上有几名召唤物。写三个字的话，窗口 1024px 时会伸出卡片
  rogue_6_relic_inventory: "零件", // 悲伤的红
};
/** 效果写的是一般的属性、没有自己的键的，按藏品 id */
const LAYER_LABELS_BY_ID: Record<string, string> = {
  rogue_6_start_4: "新区域", // 襁褓九头蛇
};
export function layerLabel({ id, buffs }: { id: string; buffs: RelicBuff[] }): string {
  if (Object.hasOwn(LAYER_LABELS_BY_ID, id)) return LAYER_LABELS_BY_ID[id];
  const keys = buffs.map(({ blackboard }) => blackboard.find((bb) => bb.key === "key")?.valueStr ?? "");
  const known = keys.find((key) => Object.hasOwn(LAYER_LABELS, key));
  return known ? LAYER_LABELS[known] : "层数";
}
/** 通宝「共计投出」框的范围 */
export const copperLayerLimit = (copper: { buffs: RelicBuff[] } | undefined): ManualLimit => limitOf(MANUAL_LIMITS.copperLayer, copper?.buffs);
