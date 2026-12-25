/**
 * 冻结副本：主题配置化之前的 analyzeRogueDifficulty（取自 feat/calc-all-rogue-engine@cc5d81b 的
 * app/modules/Tool/DamageCalculator/calculator/helper.ts，仅把静态方法改成了导出函数）。
 *
 * 只给 test/DamageCalculator/topic-difficulty.test.ts 做新旧对照用，生产代码不引用它。
 * 请不要修改这里的数值或逻辑——它记录的是「改造前的行为」。对照测试稳定一段时间后可以整体删除。
 */
import type { EnemyData } from "~/types/gameData";
import type { RogueInput } from "~/stores/damageCalculator/calcTypes";
import { ALL_TOPIC_TECHTREE_BUFF_LEGACY } from "./techTree.legacy";
import { parseDefinedData } from "~/modules/Tool/DamageCalculator/utils";
import type { BuffContext } from "~/modules/Tool/DamageCalculator/calculator/buff-context";
import { ExpressionGroupNode, NumericLiteralNode } from "~/modules/Tool/DamageCalculator/calculator/ast";

/** 以下敌人不计算通用加成 */
const enemiesIgnore = [
  "trap_222_rgdysm", //雕伥
  "enemy_2101_dyspll", // 便符
];

export function analyzeRogueDifficultyLegacy(
  input: { rogueInput: RogueInput; enemyData?: EnemyData },
  context: BuffContext,
): BuffContext {
  const { rogueInput, enemyData } = input;
  /** 科技树加成 */
  const tech = parseFloat(rogueInput[rogueInput.topic].tech);
  if (tech > 1) {
    // 从常量中获取科技树对干员的属性加成
    const techTree = ALL_TOPIC_TECHTREE_BUFF_LEGACY[rogueInput.topic].find((item) => item.label === tech.toString());
    if (techTree) {
      context.relic_rune_mul.atk.addChild(new NumericLiteralNode((techTree.buff.atk * 100 - 100) / 100, "科技树"));
      context.relic_rune_mul.def.addChild(new NumericLiteralNode((techTree.buff.def * 100 - 100) / 100, "科技树"));
      context.relic_rune_mul.max_hp.addChild(
        new NumericLiteralNode((techTree.buff.max_hp * 100 - 100) / 100, "科技树"),
      );
    } else {
      console.error("科技树加成不存在", tech);
    }
  }

  /** 萨卡兹肉鸽 */
  if (rogueInput.topic === "rogue_4") {
    const { difficulty, thoughtLoad, layer } = rogueInput.rogue_4;
    if (difficulty === 18 && thoughtLoad === "CONFUSION") {
      context.relic_rune_mul.atk.addChild(new NumericLiteralNode(-0.2, "思绪混乱"));
      context.relic_rune_add.cost.addChild(new NumericLiteralNode(3, "思绪混乱"));
    }
    /** 肉鸽难度加成 */
    const enemyAttrMultipliers = [0, 0, 0, 0, 0, 1, 2, 3, 5, 6, 7, 8, 10, 13, 16, 20, 21, 22, 22];
    /** 层数选择器到实际层数的映射 */
    const layerToZoneMap: Record<string, number> = {
      layer_1: 1,
      layer_2: 2,
      layer_3: 3,
      layer_4: 4,
      layer_5: 5,
      layer_6: 6,
    };
    const enemyAttrMultiplier = enemyAttrMultipliers[difficulty];
    const zoneValue = layerToZoneMap[layer] || 1;
    // 根据肉鸽难度，计算敌人属性加成
    if (enemyAttrMultiplier) {
      const pow = new Array(zoneValue).fill(new NumericLiteralNode(enemyAttrMultiplier / 100 + 1, "每层+22%"));
      context.in_game_buff_final_mul.enemy_atk.addChild(
        new ExpressionGroupNode("*", `直面魂灵·${difficulty} | 每层加成${enemyAttrMultiplier}%`).addChild(...pow),
      );
      context.in_game_buff_final_mul.enemy_max_hp.addChild(
        new ExpressionGroupNode("*", `直面魂灵·${difficulty} | 每层加成${enemyAttrMultiplier}%`).addChild(...pow),
      );
    }
    // 低难度下有加成
    if (difficulty <= 2) {
      const diff2Hp = [0.8, 0.85, 0.9];
      context.in_game_buff_final_mul.enemy_max_hp.addChild(
        new NumericLiteralNode(
          diff2Hp[difficulty],
          `直面魂灵·${difficulty} | 所有敌人生命值-${Math.round((1 - diff2Hp[difficulty]) * 100)}%`,
        ),
      );
    }
    /** <年代之刺>与<饮泣之刺>的最大生命值+20% */
    if (difficulty >= 4 && enemyData && ["trap_760_skztzs", "enemy_2073_skzrck"].includes(enemyData.id)) {
      context.relic_rune_mul.enemy_max_hp.addChild(
        new NumericLiteralNode(0.2, `直面魂灵·4 | 年代之刺与饮泣之刺的最大生命值+20%`),
      );
    }
    /** 难度部分词条 精英和领袖敌人生命值+20% */
    if (difficulty >= 4 && enemyData && ["ELITE", "BOSS"].includes(parseDefinedData(enemyData.levelType)!)) {
      context.in_game_buff_final_mul.enemy_max_hp.addChild(
        new NumericLiteralNode(1.2, `直面魂灵·4 | 精英和领袖敌人生命值+20%`),
      );
    }
    /** 难度部分词条 精英和领袖敌人攻击力+10% */
    if (difficulty >= 7 && enemyData && ["ELITE", "BOSS"].includes(parseDefinedData(enemyData.levelType)!)) {
      context.in_game_buff_final_mul.enemy_atk.addChild(
        new NumericLiteralNode(1.1, `直面魂灵·7 | 精英和领袖敌人攻击力+10%`),
      );
    }
    if (difficulty >= 10 && enemyData && ["ELITE", "BOSS"].includes(parseDefinedData(enemyData.levelType)!)) {
      context.relic_rune_mul.enemy_damage_resistance.addChild(
        new NumericLiteralNode(0.1, `直面魂灵·10 | 精英及领袖敌人受到的物理与法术伤害降低10%`),
      );
    }
    /** N14大特血量加成 */
    if (difficulty >= 14 && enemyData && enemyData.id === "enemy_2081_skztxs") {
      context.in_game_buff_final_mul.enemy_max_hp.addChild(
        new NumericLiteralNode(1.5, `直面魂灵·14 | 特雷西斯，黑冠尊主的最大生命值提升至150%`),
      );
    }
    /** N15黑棺血量加成 */
    if (difficulty >= 15 && enemyData && enemyData.id === "enemy_2083_skzhg") {
      context.in_game_buff_final_mul.enemy_max_hp.addChild(
        new NumericLiteralNode(2, `直面魂灵·15 | “放逐的黑棺”的最大生命值提升至200%`),
      );
    }
  }
  /** 界园肉鸽 */
  if (rogueInput.topic === "rogue_5") {
    const { difficulty, layer } = rogueInput.rogue_5;
    /** 肉鸽难度加成 */
    const enemyAttrMultipliers = [0, 0, 0, 0, 1, 2, 3, 4, 5, 6, 7, 10, 11, 12, 13, 15];
    const enemyAttrMultiplier = enemyAttrMultipliers[difficulty];
    /** 层数选择器到实际层数的映射 */
    const layerToZoneMap: Record<string, number> = {
      layer_1: 1,
      layer_2: 2,
      layer_3: 3,
      layer_4: 4,
      layer_5: 5,
      layer_6: 6,
      layer_7: 7,
    };
    const zoneValue = layerToZoneMap[layer] || 1;

    if (enemyAttrMultiplier && (!enemyData || !enemiesIgnore.includes(enemyData.id))) {
      const pow = new Array(zoneValue).fill(
        new NumericLiteralNode(enemyAttrMultiplier / 100 + 1, `每层+${enemyAttrMultiplier}%`),
      );
      context.in_game_buff_final_mul.enemy_atk.addChild(
        new ExpressionGroupNode("*", `请君入园·${difficulty} | 每层加成${enemyAttrMultiplier}%`).addChild(...pow),
      );
      context.in_game_buff_final_mul.enemy_max_hp.addChild(
        new ExpressionGroupNode("*", `请君入园·${difficulty} | 每层加成${enemyAttrMultiplier}%`).addChild(...pow),
      );
    }
    /** N0 所有敌人最大生命值-20%，攻击力-20% */
    if (difficulty === 0) {
      context.in_game_buff_final_mul.enemy_max_hp.addChild(
        new NumericLiteralNode(0.8, `请君入园 | 所有敌人最大生命值-20%，攻击力-20%`),
      );
      context.in_game_buff_final_mul.enemy_atk.addChild(
        new NumericLiteralNode(0.8, `请君入园 | 所有敌人最大生命值-20%，攻击力-20%`),
      );
    }
    /** N0 所有敌人最大生命值-10%，攻击力-10% */
    if (difficulty === 1) {
      context.in_game_buff_final_mul.enemy_max_hp.addChild(
        new NumericLiteralNode(0.9, `请君入园·1 | 所有敌人最大生命值-10%，攻击力-10%`),
      );
      context.in_game_buff_final_mul.enemy_atk.addChild(
        new NumericLiteralNode(0.9, `请君入园·1 | 所有敌人最大生命值-10%，攻击力-10%`),
      );
    }
    /** N4 所有敌人的生命值+40%，便符的生命值+50% */
    if (difficulty >= 4 && (!enemyData || !enemiesIgnore.includes(enemyData.id))) {
      context.in_game_buff_final_mul.enemy_max_hp.addChild(
        new NumericLiteralNode(1.4, `请君入园·4 | 所有敌人的生命值+40%，便符的生命值+50%`),
      );
    }
    if (difficulty >= 4 && enemyData && enemyData.id === "enemy_2101_dyspll") {
      context.in_game_buff_final_mul.enemy_max_hp.addChild(
        new NumericLiteralNode(1.5, `请君入园·4 | 所有敌人的生命值+40%，便符的生命值+50%`),
      );
    }
    /** N5 所有敌人受到物理和法术伤害降低10％ */
    if (difficulty >= 5 && (!enemyData || !enemiesIgnore.includes(enemyData.id))) {
      context.relic_rune_mul.enemy_damage_resistance.addChild(
        new NumericLiteralNode(0.1, `请君入园·5 | 所有敌人受到物理和法术伤害降低10%`),
      );
    }
    /** N8 精英和领袖敌人防御力、生命值+20% */
    if (difficulty >= 8 && enemyData && ["ELITE", "BOSS"].includes(parseDefinedData(enemyData.levelType)!)) {
      context.in_game_buff_final_mul.enemy_def.addChild(
        new NumericLiteralNode(1.2, `请君入园·8 | 精英和领袖敌人防御力+20%`),
      );
      context.in_game_buff_final_mul.enemy_max_hp.addChild(
        new NumericLiteralNode(1.2, `请君入园·8 | 精英和领袖敌人生命值+20%`),
      );
    }
    /** N11 所有敌人的攻击力+20% */
    if (difficulty >= 11 && (!enemyData || !enemiesIgnore.includes(enemyData.id))) {
      context.in_game_buff_final_mul.enemy_atk.addChild(
        new NumericLiteralNode(1.2, `请君入园·11 | 所有敌人的攻击力+20%`),
      );
    }
    /** N13 <雕伥>的最大生命值+50% */
    if (difficulty >= 13 && enemyData && enemyData.id === "trap_222_rgdysm") {
      context.relic_rune_mul.enemy_max_hp.addChild(new NumericLiteralNode(0.5, `请君入园·13 | 雕伥的最大生命值+50%`));
    }
    /** N14 领袖敌人受到伤害降低20％ */
    if (difficulty >= 14 && enemyData && ["BOSS"].includes(parseDefinedData(enemyData.levelType)!)) {
      context.relic_rune_mul.enemy_damage_resistance.addChild(
        new NumericLiteralNode(0.2, `请君入园·14 | 领袖敌人受到伤害降低20％`),
      );
    }
    /** N15 “瑕”的攻击力和生命值+50% */
    if (difficulty >= 15 && enemyData && enemyData.id === "trap_226_dychss") {
      // trap_226_dychss
    }
  }
  /** 黑流树海肉鸽 */
  if (rogueInput.topic === "rogue_6") {
    const { difficulty, layer } = rogueInput.rogue_6;
    /**
     * 肉鸽难度加成（每层敌人属性提升百分比，下标 = 保密等级 N 值）
     * 取自游戏内难度面板「敌人难度」列（N0~N4 为 ——，N5 起 +1/+2/+3/+5/+6/+7/+8/+10/+12/+16/+20，DLC1 N16 为 +25）。
     * 该数组不存在于解包表（difficulties 只有 ruleDesc 文案），与 ro4/ro5 一样靠面板手抄。
     */
    const enemyAttrMultipliers = [0, 0, 0, 0, 0, 1, 2, 3, 5, 6, 7, 8, 10, 12, 16, 20, 25];
    const enemyAttrMultiplier = enemyAttrMultipliers[difficulty];
    /** 层数选择器到实际层数的映射（结局区域 zone_7 默认按第六层；手动选择第七层时按七层计算） */
    const layerToZoneMap: Record<string, number> = {
      layer_1: 1,
      layer_2: 2,
      layer_3: 3,
      layer_4: 4,
      layer_5: 5,
      layer_6: 6,
      layer_7: 7,
    };
    const zoneValue = layerToZoneMap[layer] || 1;

    if (enemyAttrMultiplier) {
      const pow = new Array(zoneValue).fill(
        new NumericLiteralNode(enemyAttrMultiplier / 100 + 1, `每层+${enemyAttrMultiplier}%`),
      );
      context.in_game_buff_final_mul.enemy_atk.addChild(
        new ExpressionGroupNode("*", `保密等级·${difficulty} | 每层加成${enemyAttrMultiplier}%`).addChild(...pow),
      );
      context.in_game_buff_final_mul.enemy_max_hp.addChild(
        new ExpressionGroupNode("*", `保密等级·${difficulty} | 每层加成${enemyAttrMultiplier}%`).addChild(...pow),
      );
    }
    /**
     * N0~N3 的敌人减益标注「仅限该难度」，不向上累积，故用 === 而非 >=
     */
    if (difficulty === 0) {
      context.in_game_buff_final_mul.enemy_max_hp.addChild(
        new NumericLiteralNode(0.6, `保密等级 | 所有敌人最大生命值-40%`),
      );
      context.in_game_buff_final_mul.enemy_atk.addChild(
        new NumericLiteralNode(0.7, `保密等级 | 所有敌人攻击力-30%`),
      );
    }
    if (difficulty === 1) {
      context.in_game_buff_final_mul.enemy_max_hp.addChild(
        new NumericLiteralNode(0.8, `保密等级·1 | 所有敌人最大生命值-20%`),
      );
      context.in_game_buff_final_mul.enemy_atk.addChild(
        new NumericLiteralNode(0.8, `保密等级·1 | 所有敌人攻击力-20%`),
      );
    }
    if (difficulty === 2) {
      context.in_game_buff_final_mul.enemy_max_hp.addChild(
        new NumericLiteralNode(0.85, `保密等级·2 | 所有敌人最大生命值-15%`),
      );
      context.in_game_buff_final_mul.enemy_atk.addChild(
        new NumericLiteralNode(0.85, `保密等级·2 | 所有敌人攻击力-15%`),
      );
    }
    if (difficulty === 3) {
      context.in_game_buff_final_mul.enemy_max_hp.addChild(
        new NumericLiteralNode(0.9, `保密等级·3 | 所有敌人最大生命值-10%`),
      );
      context.in_game_buff_final_mul.enemy_atk.addChild(
        new NumericLiteralNode(0.9, `保密等级·3 | 所有敌人攻击力-10%`),
      );
    }
    /** N5 所有敌人最大生命+30% */
    if (difficulty >= 5) {
      context.in_game_buff_final_mul.enemy_max_hp.addChild(
        new NumericLiteralNode(1.3, `保密等级·5 | 所有敌人最大生命+30%`),
      );
    }
    /** N8 精英及领袖敌人攻击力+15% */
    if (difficulty >= 8 && enemyData && ["ELITE", "BOSS"].includes(parseDefinedData(enemyData.levelType)!)) {
      context.in_game_buff_final_mul.enemy_atk.addChild(
        new NumericLiteralNode(1.15, `保密等级·8 | 精英及领袖敌人攻击力+15%`),
      );
    }
    /** N11 领袖敌人受到的伤害降低20% */
    if (difficulty >= 11 && enemyData && ["BOSS"].includes(parseDefinedData(enemyData.levelType)!)) {
      context.relic_rune_mul.enemy_damage_resistance.addChild(
        new NumericLiteralNode(0.2, `保密等级·11 | 领袖敌人受到的伤害降低20%`),
      );
    }
    /** N13 “玻利瓦尔，症结之核”的防御力提升至150% */
    if (difficulty >= 13 && enemyData && enemyData.id === "enemy_2150_shchmr") {
      context.in_game_buff_final_mul.enemy_def.addChild(
        new NumericLiteralNode(1.5, `保密等级·13 | “玻利瓦尔，症结之核”的防御力提升至150%`),
      );
    }
    /** N14 “源阶方”的最大生命值提升至200% */
    if (difficulty >= 14 && enemyData && enemyData.id === "enemy_2148_shorbb") {
      context.in_game_buff_final_mul.enemy_max_hp.addChild(
        new NumericLiteralNode(2, `保密等级·14 | “源阶方”的最大生命值提升至200%`),
      );
    }
    /** N15 “猎犬proto”的最大生命值提升至150% */
    if (difficulty >= 15 && enemyData && enemyData.id === "enemy_2137_shsdgo") {
      context.in_game_buff_final_mul.enemy_max_hp.addChild(
        new NumericLiteralNode(1.5, `保密等级·15 | “猎犬proto”的最大生命值提升至150%`),
      );
    }
    /**
     * 未实现（非敌人属性乘区，或计算器不建模的机制）：
     *   N13 “未熄之地”额外造成攻击力10%的灼燃损伤（伤害事件，非面板加成）
     *   N14 “猎犬proto”进入目标点后行动力-1；激活后全场我方每秒流失100点生命
     *   N15 “猎犬proto”攻击时为“卡德霍，黑流之源”回复1%最大生命
     */
  }
  return context;
}
