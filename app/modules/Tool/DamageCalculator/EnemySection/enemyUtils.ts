import type { EnemyData, EnemyInput, RogueKey, StageData, ZoneOfRogue } from "~/types/gameData";
import { parseDefinedData } from "../utils";
import { intToRoman } from "~/utils/tools";
import type { RogueInput } from "~/stores/damageCalculator/calcTypes";
import { getTopicConfig, type LayerPolicy, type TopicNavigationConfig } from "../topics";

export const enemyTagMap: Record<string, string> = {
  infection: "感染生物",
  collapsal: "坍缩体",
  animated: "化物",
  seamonster: "海怪",
  drone: "无人机",
  machine: "机械",
  origen: "源石造物",
  sarkaz: "萨卡兹",
  mutant: "宿主",
  originiumartscraft: "法术造物",
  wildanimal: "野生动物",
};

export const levelTypeMap: Record<string, string> = {
  NORMAL: "普通",
  ELITE: "精英",
  BOSS: "领袖",
};

/**
 * 解析敌人数据
 * @param enemyData
 * @param stageData 关卡数据（用于获取难度）
 * @param levelData 关卡数据（用于获取符文）
 * @returns
 */
export function parseEnemyData(enemyData: EnemyData): EnemyInput {
  const attributes = enemyData.attributes;
  return {
    id: enemyData.id,
    level: enemyData.level,
    name: parseDefinedData(enemyData.name)!,
    description: parseDefinedData(enemyData.description)!,
    attributes: {
      maxHp: parseDefinedData(attributes.maxHp)!,
      atk: parseDefinedData(attributes.atk)!,
      def: parseDefinedData(attributes.def)!,
      magicResistance: parseDefinedData(attributes.magicResistance)!,
      cost: parseDefinedData(attributes.cost)!,
      blockCnt: parseDefinedData(attributes.blockCnt)!,
      moveSpeed: parseDefinedData(attributes.moveSpeed)!,
      attackSpeed: parseDefinedData(attributes.attackSpeed)!,
      baseAttackTime: parseDefinedData(attributes.baseAttackTime)!,
      respawnTime: parseDefinedData(attributes.respawnTime)!,
      hpRecoveryPerSec: parseDefinedData(attributes.hpRecoveryPerSec)!,
      spRecoveryPerSec: parseDefinedData(attributes.spRecoveryPerSec)!,
      maxDeployCount: parseDefinedData(attributes.maxDeployCount)!,
      massLevel: parseDefinedData(attributes.massLevel)!,
      baseForceLevel: parseDefinedData(attributes.baseForceLevel)!,
      tauntLevel: parseDefinedData(attributes.tauntLevel)!,
      disarmedCombatImmune: parseDefinedData(attributes.disarmedCombatImmune)!,
      fearedImmune: parseDefinedData(attributes.fearedImmune)!,
      epDamageResistance: parseDefinedData(attributes.epDamageResistance)!,
      epResistance: parseDefinedData(attributes.epResistance)!,
      damageHitratePhysical: parseDefinedData(attributes.damageHitratePhysical)!,
      damageHitrateMagical: parseDefinedData(attributes.damageHitrateMagical)!,
      stunImmune: parseDefinedData(attributes.stunImmune)!,
      silenceImmune: parseDefinedData(attributes.silenceImmune)!,
      sleepImmune: parseDefinedData(attributes.sleepImmune)!,
      frozenImmune: parseDefinedData(attributes.frozenImmune)!,
      levitateImmune: parseDefinedData(attributes.levitateImmune)!,
      palsyImmune: parseDefinedData(attributes.palsyImmune)!,
      damageResistance: 0,
    },
    levelType: parseDefinedData(enemyData.levelType)!,
    rangedRadius: parseDefinedData(enemyData.rangeRadius),
    applyWay: parseDefinedData(enemyData.applyWay)!,
    enemyTags: parseDefinedData(enemyData.enemyTags) || [],
  };
}

/**
 * 关卡导航：把一个主题的关卡分到「区域」下拉的各个分区里，并决定选中分区 / 关卡时的默认层数。
 *
 * 每个主题的差异（险路恶敌在哪一层、有哪些特殊分区、哪些事件战算行商、关卡默认层）都在
 * `topics/<主题>.ts` 的 `navigation` 里；这里只有通用规则。关卡 id 的约定是
 * `ro{n}_{类型码}_{编号}[_变体]`：n 普通作战、e 紧急作战、b 险路恶敌、t 不期而遇里的作战、
 * ev 事件战、duel 狭路相逢，其余类型码由各主题的特殊分区自行认领。
 */

/** 区域下拉里的一个分区 */
export interface NavZone {
  id: string;
  name: string;
  /** 关卡是否属于这个分区 */
  filter: (stage: StageData) => boolean;
  /** 选中这个分区时层数怎么定（关卡自己登记了默认层的，以关卡为准） */
  layer: LayerPolicy;
}

const EMPTY_NAVIGATION: TopicNavigationConfig = { bossZones: {} };

const isBase = (args: string[]) => args[1] === "n" || args[1] === "e";

// 不期而遇里的作战（含紧急版本 e_t）
const isIncident = (args: string[]) => args[1] === "t" || args[2] === "t";

// 事件战
const isEvent = (args: string[]) => args[1] === "ev";

// 指点迷津：fs 为渡劫，dv 为分明
const isStashedRecruit = (args: string[]) => args[1] === "fs" || args[1] === "dv";

/** 按层数规则算出层数；current 是用户当前选的层 */
function resolveLayer(policy: LayerPolicy, current: string): string {
  if (policy === "keep") return current;
  if (typeof policy === "string") return policy;
  const currentNum = Number(current.split("_")[1]);
  const maxNum = Number(policy.max.split("_")[1]);
  return currentNum > maxNum ? policy.max : current;
}

/**
 * 某个主题的分区列表。
 *
 * 传入 `stages`（该主题的全部关卡）时，会去掉一个关卡都没有的分区——
 * 空分区选中后没有关卡可选，不应该出现在下拉里。
 */
export function getNavOfZone(
  rogueKey: RogueKey,
  zones: Record<string, ZoneOfRogue>,
  stages?: Record<string, StageData>,
): NavZone[] {
  const nav = getTopicConfig(rogueKey)?.navigation ?? EMPTY_NAVIGATION;
  const zoneOfRogue = zones[rogueKey] ?? {};

  const baseZones: NavZone[] = Object.values(zoneOfRogue)
    // 仅保留常规层（zone_1、zone_2 …）；隐藏区域、传送门区域的 id 第二段不含数字
    .filter((zone) => /\d/.test(zone.id.split("_")[1]))
    .map((zoneData, i) => {
      const layerKey = zoneData.id.split("_")[1];
      const bosses = nav.bossZones[zoneData.id] ?? [];
      const displayLayer =
        nav.zoneDisplayLayer && zoneData.id in nav.zoneDisplayLayer ? nav.zoneDisplayLayer[zoneData.id] : i + 1;
      const prefix = displayLayer === null ? "" : intToRoman(displayLayer) + " ";
      const bossSuffix = nav.bossSuffix?.[zoneData.id];
      return {
        id: zoneData.id,
        name: prefix + zoneData.name + (bossSuffix ? " · " + bossSuffix : ""),
        filter: (stage: StageData) => {
          const args = stage.id.split("_");
          // 狭路相逢可出现在复数层
          if (args[1] === "duel") return !!nav.duelZoneIndexes?.includes(i);
          // 险路恶敌按配置登记的序号归层
          if (args[1] === "b") return bosses.includes(parseInt(args[2]));
          // 普通 / 紧急作战按 id 第三段归层
          return isBase(args) && args[2] === layerKey;
        },
        // 第 7 个常规区域起是第六层的另一个结局区域，层数比序号少 1；有例外的主题在配置里覆盖
        layer: nav.zoneLayer?.[zoneData.id] ?? (`layer_${i + 1 > 6 ? i : i + 1}` as const),
      };
    });

  const extraZones: NavZone[] = (nav.extraZones ?? []).map((zone) => ({
    id: zone.id,
    name: zone.name,
    filter: (stage: StageData) => zone.match(stage.id, stage.id.split("_")),
    layer: zone.layer,
  }));

  // 事件战里哪些算行商战：配置没写就是全部
  const isShopStage = (stage: StageData, args: string[]) =>
    isEvent(args) && (nav.shopStages ? nav.shopStages.includes(stage.id) : true);

  const sharedZones: NavZone[] = [
    {
      id: "zone_incident",
      name: "不期而遇",
      filter: (stage: StageData) => {
        const args = stage.id.split("_");
        return isIncident(args) || (isEvent(args) && !isShopStage(stage, args));
      },
      layer: "keep",
    },
    {
      id: "zone_shop",
      name: "诡意行商",
      filter: (stage: StageData) => isShopStage(stage, stage.id.split("_")),
      layer: "keep",
    },
    {
      id: "zone_stashed_recruit",
      name: "指点迷津",
      filter: (stage: StageData) => isStashedRecruit(stage.id.split("_")),
      layer: "layer_4",
    },
  ];

  // 显式指定了分区的关卡只出现在指定的分区里
  const stageZone = nav.stageZone ?? {};
  const all = [...baseZones, ...extraZones, ...sharedZones].map((zone) => ({
    ...zone,
    filter: (stage: StageData) => (stage.id in stageZone ? stageZone[stage.id] === zone.id : zone.filter(stage)),
  }));
  if (!stages) return all;
  const stageList = Object.values(stages);
  return all.filter((zone) => stageList.some((stage) => zone.filter(stage)));
}

/**
 * 选中分区时的默认层数。stageId 是该分区里将被选中的关卡（列表第一个）。
 * 关卡在配置里登记了默认层的以关卡为准，否则按分区的层数规则。
 */
export const getDefaultLayerForZone = (
  stageId: string,
  rogueInput: RogueInput,
  zones: Record<string, ZoneOfRogue>,
): string => {
  const topic = rogueInput.topic;
  const stageLayer = getTopicConfig(topic)?.navigation.stageLayer?.[stageId];
  if (stageLayer) return stageLayer;
  const navOfZone = getNavOfZone(topic, zones);
  const zone = navOfZone.find((item) => item.id === rogueInput[topic].zone) || navOfZone[0];
  return zone ? resolveLayer(zone.layer, rogueInput[topic].layer) : "layer_1";
};

/** 选中关卡时的默认层数：配置里登记了就用登记值，否则保持当前层 */
export const getDefaultLayerForStage = (stageId: string, rogueInput: RogueInput): string => {
  const topic = rogueInput.topic;
  return getTopicConfig(topic)?.navigation.stageLayer?.[stageId] ?? rogueInput[topic].layer;
};
