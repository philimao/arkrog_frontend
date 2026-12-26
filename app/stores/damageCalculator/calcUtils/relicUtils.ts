import type { RogueKey, RelicBuff, RelicData, ItemData, RelicDataExt, RelicWrapper } from "~/types/gameData";
import { layerValueStrs } from "~/modules/Tool/DamageCalculator/utils";
import { withAssignedBuffs } from "~/modules/Tool/DamageCalculator/relics/assigned-buffs";
import { declaredMaxLayer } from "~/modules/Tool/DamageCalculator/relics/layer-limit";
import { withZoneLayers } from "~/modules/Tool/DamageCalculator/relics/zone-buffs";

/** 解包写法和计算器对不上的几件，进来时先整理好：给了某一名干员的，每进入新区域加一次的。别的原样返回 */
export const normalizeRelic = <T extends { id: string; buffs: RelicBuff[] }>(relic: T): T => withZoneLayers(withAssignedBuffs(relic));

/** 获取藏品列表 */

export function getRelicsData(
  relics: Record<RogueKey, Record<string, RelicData>>,
  items: Record<RogueKey, Record<string, ItemData>>,
  rogueKey: RogueKey,
): Record<string, RelicDataExt> {
  const relicsData: Record<string, RelicDataExt> = {};
  for (const [itemId, item] of Object.entries(items[rogueKey])) {
    if (item.type === "RELIC") {
      const relicData = relics[rogueKey][itemId];
      if (relicData) {
        relicsData[itemId] = normalizeRelic({
          ...item,
          ...relicData,
        });
      }
    }
  }
  return relicsData;
} /** 设置藏品状态 */

export function getRelicWrappers(relicsData: Record<string, RelicDataExt>): Record<string, RelicWrapper> {
  const relicWrappers: Record<string, RelicWrapper> = {};
  for (const [relicId, relicData] of Object.entries(relicsData)) {
    relicWrappers[relicId] = wrapRelicData(relicData);
  }
  return relicWrappers;
}

/** 藏品是否可叠层。上限只有 1 层的（手镯轮）是有和没有的事，用勾选项 */
export function relicHasLayer(relicDataExt: RelicDataExt): boolean {
  if (declaredMaxLayer(relicDataExt.buffs) === 1) return false;
  return relicDataExt.buffs.some(
    (buff) =>
      buff.key.startsWith("layer_char") ||
      buff.key.startsWith("char_squad") ||
      buff.blackboard.some((bb) => layerValueStrs.includes(bb.valueStr!) || bb.key.includes("stack")),
  );
}

// 层数从 0 起算的藏品：层数表示「已经叠了几层」，没叠时就是基础效果
const zeroInitLayerRelicNames = ["家常小炒", "乌萨斯弯刀（重铸）"];

// 初始就是满层的效果（按 buff 的 valueStr）：战斗里自己叠上去的，默认按叠满算，用户可以改小。
// 取的是这条效果自己的上限：久居之手带着锈刃-久居时能多叠，初始仍按单独带时的算
const fullInitLayerValueStrs = [
  "rogue_2_atk_up_on_output_damage[stack]", // 轰鸣之手、碎靶之手
  "rogue_6_caster_attack", // 断杖-新典训
  "rogue_6_pioneer_skill", // 钝爪-新典训
  "rogue_4_pioneer_hand[skill]", // 掠食之手
  "rogue_4_special_hand[time]", // 久居之手
  // 这三件多半叠不满：层数框后面写着上限，看得出现在填的是满层
  "rogue_5_attack_speed_up_not_in_skill", // 鸣脊兽
  "rogue_5_attribute_up_when_take_damage", // 老磨盘
  "atk_up_on_skill_start[stacked]", // 《拳经三问》
];

/** 藏品刚加载时的层数 */
function initialLayer(relicDataExt: RelicDataExt): number {
  if (zeroInitLayerRelicNames.includes(relicDataExt.name)) return 0;
  const full = relicDataExt.buffs.find((buff) =>
    buff.blackboard.some((bb) => bb.key === "key" && fullInitLayerValueStrs.includes(bb.valueStr!)),
  );
  return full?.blackboard.find((bb) => bb.key === "max_stack_cnt")?.value ?? 1;
}

/**
 * 计算藏品相关属性
 * @param relicDataExt
 * @param charData
 */
export function wrapRelicData(relicDataExt: RelicDataExt): RelicWrapper {
  const hasLayer = relicHasLayer(relicDataExt);
  return {
    id: relicDataExt.id,
    name: relicDataExt.name,
    rarity: relicDataExt.rarity,
    usage: relicDataExt.usage,
    userActive: true,
    isFavorite: false,
    hasLayer: hasLayer,
    layer: initialLayer(relicDataExt),
    pinyin: relicDataExt.pinyin.replace(/_/g, ""),
    initials: relicDataExt.pinyin
      .split("_")
      .map((s) => s[0])
      .join(""),
    disabled: false,
  };
}
