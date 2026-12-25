import type { RelicBuff } from "~/types/gameData";

/**
 * 「器物」类敌人：不攻击、无法被阻挡、需要固定次数的伤害才能击倒（生命值就是次数）。
 * 它们在 rogue_4（逍遥兰若一线）和 rogue_5 都会出现，不吃逐层增幅；在 rogue_5 也不吃「所有敌人」类词条。
 *
 * 依据：
 * - prts.wiki rogue_4 难度表「敌人难度」注：「下述敌人除外：诗画卷轴、红木瑞印、红木镇纸、黄铜镜、铁矛头、铁灯盘
 *   （但这些敌人仍然享受其他加成）」；rogue_5 同一位置写的是「“饮露餐风”、职业为装置的敌方单位」。
 * - tomimi.dev 的关卡面板（2026-12-23 查看）：rogue_5「破岁阵祀」的铁矛头、黄铜镜在 N3~N18 生命恒为 30 / 35，
 *   只有 N0 的「所有敌人生命 -20%」作用在它们身上。
 */
export const COUNTED_OBJECT_ENEMIES = [
  "enemy_1196_msfyin_2", // 红木瑞印
  "enemy_1198_msfshu_2", // 诗画卷轴
  "enemy_1200_msfjin_2", // 黄铜镜
  "enemy_1202_msfzhi_2", // 红木镇纸
  "enemy_1208_msfji_2", // 铁矛头
  "enemy_1210_msfden_2", // 铁灯盘
];

type Blackboard = RelicBuff["blackboard"];

/** 一条对全体敌人生效的敌方 buff。数值是倍率（1.1 = ×1.1）；攻速、法抗是加值 */
export function enemyBuff(blackboard: Blackboard): RelicBuff {
  return { key: "enemy_attribute_mul", blackboard };
}

/** 只对指定级别的敌人生效。级别选择器一条 buff 只能写一个，所以每个级别拆一条 */
export function enemyBuffFor(levelTypes: Array<"NORMAL" | "ELITE" | "BOSS">, blackboard: Blackboard): RelicBuff[] {
  return levelTypes.map((levelType) => ({
    key: "enemy_attribute_mul",
    blackboard: [...blackboard, { key: "selector.enemy_level_type", value: 0, valueStr: levelType }],
  }));
}

/** 对非领袖敌人生效 */
export const forNonBoss = (blackboard: Blackboard) => enemyBuffFor(["NORMAL", "ELITE"], blackboard);

/**
 * 高难度的「登场强化」：精英和领袖登场后 20 秒内受到的物理、法术伤害 -50%，攻击力 +30%。
 * rogue_1 的 N14 与 rogue_2 的 N18 是同一条词条。减伤走局内减伤槽（与年代印痕同一个乘区）。
 */
export function entryEmpowerBuffs(): RelicBuff[] {
  return [
    ...enemyBuffFor(["ELITE", "BOSS"], [{ key: "atk", value: 1.3, valueStr: null }]),
    ...enemyBuffFor(["ELITE", "BOSS"], [
      { key: "key", value: 0, valueStr: TOPIC_ENEMY_DAMAGE_RESISTANCE },
      { key: "damage_resistance", value: 0.5, valueStr: null },
    ]),
  ];
}

/** 黑板注册键：主题机制给敌人的局内减伤（见 calculator/blackboard.ts） */
export const TOPIC_ENEMY_DAMAGE_RESISTANCE = "topic_enemy_damage_resistance";
/** 黑板注册键：主题机制给干员的局内攻击力，和天赋、技能的百分比相加（见 calculator/blackboard.ts） */
export const TOPIC_CHAR_ATK = "topic_char_atk";
/** 黑板注册键：对干员攻击力的最终乘算（见 calculator/blackboard.ts） */
export const CHAR_ATTRIBUTE_FINAL_SCALER = "char_attribute_final_scaler";
