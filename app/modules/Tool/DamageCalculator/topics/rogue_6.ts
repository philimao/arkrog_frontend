import { RogueTopic } from "~/types/gameData";
import type { TopicConfig } from "./types";

/** 每层增幅：解包 `difficulties[].addDesc`「每进入一个新区域，所有敌人攻击力和生命值额外+N%」，N5 起有值；N16 是 DLC1 新增 */
const PER_LAYER = [0, 0, 0, 0, 0, 1, 2, 3, 5, 6, 7, 8, 10, 12, 16, 20, 25];

/**
 * 沉沦者的黑流树海
 *
 * 数值来源：
 * - 词条：解包 `details.rogue_6.difficulties[].ruleDesc`；解包只写「提升」没写数字的（N13~N15）取自 prts.wiki 难度表。
 * - N0~N3 的减益在解包里没有文案，取自游戏内难度面板（wiki 同）。标注「仅限该难度」，不向上累积。
 *
 * 没有建模的词条（不是面板数值）：
 * - N13「未熄之地」额外造成攻击力 10% 的灼燃损伤
 * - N14「猎犬proto」进入目标点后行动力 -1；「源阶方」激活后全场我方每秒流失 100 点生命
 * - N15「猎犬proto」攻击时为「卡德霍，黑流之源」回复 1% 最大生命
 */
export const rogue_6: TopicConfig = {
  key: RogueTopic.ROGUE_6,
  stagePrefix: "ro6",
  difficulty: {
    name: "保密等级",
    max: 16,
    // 结局区域 zone_7 默认按第六层；手动选第七层时按七层算
    perLayer: { atk: PER_LAYER, maxHp: PER_LAYER, maxLayer: 7 },
    rules: [
      { from: 0, only: true, target: "ALL", slot: "in_game_buff_final_mul.enemy_max_hp", value: 0.6, label: "所有敌人最大生命值-40%" },
      { from: 0, only: true, target: "ALL", slot: "in_game_buff_final_mul.enemy_atk", value: 0.7, label: "所有敌人攻击力-30%" },
      { from: 1, only: true, target: "ALL", slot: "in_game_buff_final_mul.enemy_max_hp", value: 0.8, label: "所有敌人最大生命值-20%" },
      { from: 1, only: true, target: "ALL", slot: "in_game_buff_final_mul.enemy_atk", value: 0.8, label: "所有敌人攻击力-20%" },
      { from: 2, only: true, target: "ALL", slot: "in_game_buff_final_mul.enemy_max_hp", value: 0.85, label: "所有敌人最大生命值-15%" },
      { from: 2, only: true, target: "ALL", slot: "in_game_buff_final_mul.enemy_atk", value: 0.85, label: "所有敌人攻击力-15%" },
      { from: 3, only: true, target: "ALL", slot: "in_game_buff_final_mul.enemy_max_hp", value: 0.9, label: "所有敌人最大生命值-10%" },
      { from: 3, only: true, target: "ALL", slot: "in_game_buff_final_mul.enemy_atk", value: 0.9, label: "所有敌人攻击力-10%" },
      { from: 5, target: "ALL", slot: "in_game_buff_final_mul.enemy_max_hp", value: 1.3, label: "所有敌人最大生命+30%" },
      { from: 8, target: "ELITE_BOSS", slot: "in_game_buff_final_mul.enemy_atk", value: 1.15, label: "精英及领袖敌人攻击力+15%" },
      { from: 11, target: "BOSS", slot: "relic_rune_mul.enemy_damage_resistance", value: 0.2, label: "领袖敌人受到的伤害降低20%" },
      {
        from: 13,
        target: { ids: ["enemy_2150_shchmr"] },
        slot: "in_game_buff_final_mul.enemy_def",
        value: 1.5,
        label: "“玻利瓦尔，症结之核”的防御力提升至150%",
      },
      {
        from: 14,
        target: { ids: ["enemy_2148_shorbb"] },
        slot: "in_game_buff_final_mul.enemy_max_hp",
        value: 2,
        label: "“源阶方”的最大生命值提升至200%",
      },
      {
        from: 15,
        target: { ids: ["enemy_2137_shsdgo"] },
        slot: "in_game_buff_final_mul.enemy_max_hp",
        value: 1.5,
        label: "“猎犬proto”的最大生命值提升至150%",
      },
    ],
  },
  // 解包 `customizeData.rogue_6.commonDevelopment.developments[].buffDisplayInfo` 求和：攻 20 / 防 20 / 生命 25
  techTree: [
    { label: "1", buff: { atk: 1, def: 1, max_hp: 1 } },
    { label: "1.2", buff: { atk: 1.2, def: 1.2, max_hp: 1.25 } },
  ],
  navigation: {
    bossZones: {
      zone_3: [1, 2, 3],
      zone_5: [4, 5],
      zone_6: [6], // 畸症
      zone_7: [7], // 熄日（DLC1）
    },
    bossSuffix: { zone_6: "症结之核", zone_7: "熄日" },
    // zone_7 是第六层的另一个结局区域，显示成 VI
    zoneDisplayLayer: { zone_7: 6 },
    duelZoneIndexes: [2, 3, 4],
    extraZones: [
      {
        id: "zone_special",
        name: "灰坑",
        match: (id) => id.startsWith("ro6_s_"),
        layer: "keep",
      },
      {
        id: "zone_portal",
        name: "未萌生的摇篮",
        // 传送门网格区，可出现在多层：沿用用户当前选择的层数
        match: (_id, args) => args[1] === "c",
        layer: "keep",
      },
    ],
  },
};
