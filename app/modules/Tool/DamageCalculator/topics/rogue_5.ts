import { RogueTopic } from "~/types/gameData";
import type { TopicConfig } from "./types";
import { COUNTED_OBJECT_ENEMIES } from "./shared";

/** 每层增幅：解包 `difficulties[].addDesc`，N4 起有值；N16~N18 是【内容拓展·Ⅱ】新增 */
const PER_LAYER = [0, 0, 0, 0, 1, 2, 3, 4, 5, 6, 7, 10, 11, 12, 13, 15, 18, 21, 25];

/** 雕伥 */
const DIAO_CHANG = "trap_222_rgdysm";
/** 便符 */
const BIAN_FU = "enemy_2101_dyspll";
/** “饮露餐风”：无法被攻击，wiki 点名不吃逐层增幅 */
const YIN_LU_CAN_FENG = "enemy_10062_cjblon";
/**
 * 不吃「所有敌人」类词条的单位（词条原文：不含装置）：雕伥、器物类敌人；便符另有自己的数值。
 * N0 / N1 的「所有敌人 -20% / -10%」不在此列，对它们照常生效（tomimi：N0 的铁矛头生命 30 → 24）。
 */
const NOT_GENERIC = [DIAO_CHANG, BIAN_FU, ...COUNTED_OBJECT_ENEMIES];

/**
 * 岁时的档位：0 朦胧 / 1 真切 / 2 入髓。
 * 解包 ruleDesc：N6「效果从朦胧提升至真切」、N12「岁时的效果从真切提升至入髓」。
 */
export function getRogue5WrathLevel(difficulty: number): 0 | 1 | 2 {
  return difficulty < 6 ? 0 : difficulty < 12 ? 1 : 2;
}

/**
 * 岁的界园志异
 *
 * 数值来源：
 * - 词条：解包 `details.rogue_5.difficulties[].ruleDesc`（N0~N18）；N0、N1 的减益在解包里没有文案，取自游戏内难度面板（wiki 同）。
 * - 解包只写「提升」没写数字的（N14 的“岁”、N16 的后兽与矩兽、N17 的敛傲与愠怒）取自 prts.wiki 难度表。
 *
 * 没有建模的词条（不是面板数值，或条件无法在计算器里表达）：
 * - N0「岁兽残识中的敌人极为虚弱」（生命 ×0.5、攻击 ×0.75，N7 起取消）
 * - N10「受符的干员攻击力降低」、N15「受符的干员对自身及周围单位造成伤害与灼燃损伤」
 * - N13「“易”切换晦明状态后获得更多的屏障」、N18「“朔壳”闪避所有非自身阻挡单位的物理和法术伤害」
 * - wiki 标注 N4 受符的生命也是 +50%；受符在敌人列表里被隐藏，没有登记。
 * - N14「被“岁”拍击退场后再部署时间提升」、N16「“后兽”召唤的敌人不同」、N17「“醉生”“谋炎”效果增强」、N18「部分战斗出现额外敌人」
 * - N15「“瑕”的攻击力和生命值+50%」：“瑕”（trap_226_dychss）不在任何关卡的敌人列表里，选不到，没有登记。
 *
 * 交叉核对：tomimi.dev「破岁阵祀」第五层的言省（精英）与易（领袖）在 N0 / N3 / N4 / N5 / N11 / N15 / N18 的
 * 生命、攻击、防御、攻击间隔，与本配置算出的倍率逐项一致（写成了 topic-difficulty.test.ts 的用例）。
 */
export const rogue_5: TopicConfig = {
  key: RogueTopic.ROGUE_5,
  stagePrefix: "ro5",
  difficulty: {
    name: "请君入园",
    max: 18,
    perLayer: { atk: PER_LAYER, maxHp: PER_LAYER, maxLayer: 7 },
    perLayerExclude: [...NOT_GENERIC, YIN_LU_CAN_FENG],
    rules: [
      { from: 0, only: true, target: "ALL", slot: "in_game_buff_final_mul.enemy_max_hp", value: 0.8, label: "所有敌人最大生命值-20%，攻击力-20%" },
      { from: 0, only: true, target: "ALL", slot: "in_game_buff_final_mul.enemy_atk", value: 0.8, label: "所有敌人最大生命值-20%，攻击力-20%" },
      { from: 1, only: true, target: "ALL", slot: "in_game_buff_final_mul.enemy_max_hp", value: 0.9, label: "所有敌人最大生命值-10%，攻击力-10%" },
      { from: 1, only: true, target: "ALL", slot: "in_game_buff_final_mul.enemy_atk", value: 0.9, label: "所有敌人最大生命值-10%，攻击力-10%" },
      {
        from: 4,
        target: "ALL",
        exclude: NOT_GENERIC,
        slot: "in_game_buff_final_mul.enemy_max_hp",
        value: 1.4,
        label: "所有敌人的生命值+40%，便符的生命值+50%",
      },
      {
        from: 4,
        target: { ids: [BIAN_FU] },
        slot: "in_game_buff_final_mul.enemy_max_hp",
        value: 1.5,
        label: "所有敌人的生命值+40%，便符的生命值+50%",
      },
      {
        from: 5,
        target: "ALL",
        exclude: NOT_GENERIC,
        slot: "relic_rune_mul.enemy_damage_resistance",
        value: 0.1,
        label: "所有敌人受到物理和法术伤害降低10%",
      },
      { from: 8, target: "ELITE_BOSS", slot: "in_game_buff_final_mul.enemy_def", value: 1.2, label: "精英和领袖敌人防御力+20%" },
      { from: 8, target: "ELITE_BOSS", slot: "in_game_buff_final_mul.enemy_max_hp", value: 1.2, label: "精英和领袖敌人生命值+20%" },
      {
        from: 11,
        target: "ALL",
        exclude: NOT_GENERIC,
        slot: "in_game_buff_final_mul.enemy_atk",
        value: 1.2,
        label: "所有敌人的攻击力+20%",
      },
      {
        from: 13,
        target: { ids: [DIAO_CHANG] },
        // 与「厉-安硕鼷」等藏品对雕伥的生命加成加算
        slot: "relic_rune_mul.enemy_max_hp",
        value: 0.5,
        label: "雕伥的最大生命值+50%",
      },
      {
        // 与 N5 的 10% 取较大值，即领袖改为 20%
        from: 14,
        target: "BOSS",
        slot: "relic_rune_mul.enemy_damage_resistance",
        value: 0.2,
        label: "领袖敌人受到伤害降低20％",
      },
      {
        from: 14,
        target: { ids: ["enemy_2119_dyshhj", "enemy_2119_dyshhj_2"] },
        slot: "in_game_buff_final_mul.enemy_atk",
        value: 1.5,
        label: "“岁”“岁躯”的攻击力提升至150%",
      },
      // 敌人攻速目前只出现在「敌方加成」一览里：敌人面板不显示攻速，干员伤害也不读它
      {
        from: 16,
        target: "ALL",
        exclude: NOT_GENERIC,
        slot: "in_game_buff_add.enemy_attack_speed",
        value: 20,
        label: "所有敌人攻击速度+20",
      },
      {
        from: 16,
        target: { ids: ["enemy_2123_dyjsww"] },
        slot: "in_game_buff_final_mul.enemy_max_hp",
        value: 2,
        label: "“后兽”生命值提升至200%",
      },
      {
        from: 16,
        target: { ids: ["enemy_2124_dyjsfg"] },
        slot: "in_game_buff_final_mul.enemy_atk",
        value: 2,
        label: "“矩兽”攻击力提升至200%",
      },
      { from: 17, target: "BOSS", slot: "in_game_buff_final_mul.enemy_atk", value: 1.2, label: "领袖敌人攻击力+20％" },
      {
        from: 17,
        target: { ids: ["enemy_2130_dyswrd", "enemy_2131_dyfire"] },
        slot: "in_game_buff_final_mul.enemy_atk",
        value: 2,
        label: "“敛傲”“愠怒”攻击力提升至200%",
      },
    ],
  },
  // 解包 `customizeData.rogue_5.commonDevelopment.developments[].buffDisplayInfo` 求和：
  // 基础 攻 20 / 防 20 / 生命 24；拓展Ⅱ（enroll_2）再 攻 6 / 防 10 / 生命 16
  techTree: [
    { label: "1", buff: { atk: 1, def: 1, max_hp: 1 } },
    { label: "1.2", buff: { atk: 1.2, def: 1.2, max_hp: 1.24 } },
    // label 只是查表键：攻击 1.26，防御 1.3，生命 1.4
    { label: "1.26", buff: { atk: 1.26, def: 1.3, max_hp: 1.4 } },
  ],
  navigation: {
    bossZones: {
      zone_3: [1, 2, 3],
      zone_5: [4, 5],
      zone_6: [6], // 谋岁者
      zone_7: [7], // 末狩
      zone_8: [9, 10], // 止变（五个分支）/ 定乾坤（两个版本）
    },
    bossSuffix: { zone_6: "望", zone_7: "后兽", zone_8: "朔" },
    // 录忆的 id 是险路恶敌的格式，但它和分明一样是特殊挑战，不在来去处
    stageZone: { ro5_b_8: "zone_stashed_recruit" },
    duelZoneIndexes: [2, 3, 4],
    extraZones: [
      {
        id: "zone_sky_1",
        name: "岁兽残识 · 是非境",
        match: (_id, args) => args[1] === "sv" && args[args.length - 1] !== "dlc1",
        // 在六层以下保持层数不变
        layer: { max: "layer_5" },
      },
      {
        id: "zone_sky_2",
        name: "岁兽残识 · 今昔境",
        match: (_id, args) => args[1] === "sv" && args[args.length - 1] === "dlc1",
        layer: "layer_6",
      },
    ],
    stageLayer: {
      ro5_ev_1: "layer_1", // 神游天外
      ro5_ev_2: "layer_4", // 作壁上观
      ro5_t_1: "layer_1", // 源源不断
      ro5_t_2: "layer_3", // 闪闪发光
      ro5_t_3: "layer_3", // 循循善诱
      ro5_t_4: "layer_6", // 易易鸭鸭
      ro5_t_5: "layer_6", // 劫罚
      ro5_t_6: "layer_5", // 生百相
      ro5_t_7: "layer_3", // 硕果累累
      ro5_t_8: "layer_3", // 以逸待劳
      ro5_t_9_a: "layer_4", // 喜从驮来
      ro5_t_9_b: "layer_4", // 硅基伥的宴席
      ro5_t_9_c: "layer_4", // 彻底失控
      ro5_t_10: "layer_3", // 为崖作伥
      ro5_b_8: "layer_5", // 录忆
      ro5_dv_5: "layer_5", // 分明
      ro5_fs_1: "layer_5", // 谤天
      ro5_fs_1_b: "layer_5",
      ro5_fs_2: "layer_5", // 迎雷
      ro5_fs_2_b: "layer_5",
      ro5_fs_3: "layer_5", // 蔑震
      ro5_fs_3_b: "layer_5",
      ro5_fs_4: "layer_5", // 赴陨
      ro5_fs_4_b: "layer_5",
      ro5_fs_5: "layer_5", // 斥洪
      ro5_fs_5_b: "layer_5",
    },
  },
};
