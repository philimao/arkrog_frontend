import { RogueTopic } from "~/types/gameData";
import type { TopicConfig } from "./types";
import { COUNTED_OBJECT_ENEMIES } from "./shared";

/** 每层增幅：解包 `difficulties[].addDesc`「每进入新的一层，所有敌人攻击力和生命值额外+N%」，N5 起有值 */
const PER_LAYER = [0, 0, 0, 0, 0, 1, 2, 3, 5, 6, 7, 8, 10, 13, 16, 20, 21, 22, 22];

/**
 * 年代进程的档位：0 初始 / 1 扩张期 / 2 鼎盛期。
 * 解包 ruleDesc：N6「年代进入扩张期」、N12「年代进入鼎盛期」。
 */
export function getRogue4DisasterLevel(difficulty: number): 0 | 1 | 2 {
  return difficulty < 6 ? 0 : difficulty < 12 ? 1 : 2;
}

/**
 * 萨卡兹的无终奇语
 *
 * 数值来源：
 * - 词条：解包 `details.rogue_4.difficulties[].ruleDesc`；解包只写「提升」没写数字的（N14、N15）取自 prts.wiki 难度表。
 * - N0~N2 的生命减益在解包里没有文案，取自游戏内难度面板（wiki 同）。
 * - 思维负担「思绪混乱」读的是用户选项而不是难度等级，留在 `CalculatorHelper.analyzeRogueDifficulty` 里。
 * - N14「年代印痕」的减伤是敌人特殊词条（N14 起每个敌人都有这个选项，年代之刺、饮泣之刺固定为「是」），不在这里的 rules 里。
 * - 指定敌人的词条（N14 特雷西斯、N15 黑棺）与通用词条是连乘：tomimi.dev「朝谒」第五层 N14 的特雷西斯生命
 *   453674 = 120000 × 1.2 × 1.5 × 1.16^5；相加的话是 428470。
 *
 * 没有建模的词条：见 docs/known-issues.md「主题适配的口径与待核项」。
 */
export const rogue_4: TopicConfig = {
  key: RogueTopic.ROGUE_4,
  stagePrefix: "ro4",
  difficulty: {
    name: "直面魂灵",
    max: 18,
    // 无终安息（zone_8）默认按第七层：wiki 把它标为「层级 7」，在通过第六层之后进入。
    // tomimi.dev 标的是「6/7」且默认按 6 层算——两种说法并存，待核；用户可以在层数下拉里改成第六层。
    perLayer: { atk: PER_LAYER, maxHp: PER_LAYER, maxLayer: 7 },
    perLayerExclude: COUNTED_OBJECT_ENEMIES,
    rules: [
      { from: 0, only: true, target: "ALL", slot: "in_game_buff_final_mul.enemy_max_hp", value: 0.8, label: "所有敌人生命值-20%" },
      { from: 1, only: true, target: "ALL", slot: "in_game_buff_final_mul.enemy_max_hp", value: 0.85, label: "所有敌人生命值-15%" },
      { from: 2, only: true, target: "ALL", slot: "in_game_buff_final_mul.enemy_max_hp", value: 0.9, label: "所有敌人生命值-10%" },
      {
        from: 3,
        target: { ids: ["trap_760_skztzs", "enemy_2073_skzrck"] },
        // 与藏品对这两个单位的生命加成加算
        slot: "relic_rune_mul.enemy_max_hp",
        value: 0.2,
        label: "年代之刺与饮泣之刺的最大生命值+20%",
      },
      { from: 4, target: "ELITE_BOSS", slot: "in_game_buff_final_mul.enemy_max_hp", value: 1.2, label: "精英和领袖敌人生命值+20%" },
      { from: 7, target: "ELITE_BOSS", slot: "in_game_buff_final_mul.enemy_atk", value: 1.1, label: "精英和领袖敌人攻击力+10%" },
      {
        from: 10,
        target: "ELITE_BOSS",
        slot: "relic_rune_mul.enemy_damage_resistance",
        value: 0.1,
        label: "精英及领袖敌人受到的物理与法术伤害降低10%",
      },
      {
        from: 14,
        target: { ids: ["enemy_2081_skztxs"] },
        slot: "in_game_buff_final_mul.enemy_max_hp",
        value: 1.5,
        label: "特雷西斯，黑冠尊主的最大生命值提升至150%",
      },
      {
        from: 15,
        target: { ids: ["enemy_2083_skzhg"] },
        slot: "in_game_buff_final_mul.enemy_max_hp",
        value: 2,
        label: "“放逐的黑棺”的最大生命值提升至200%",
      },
    ],
  },
  // 解包 `customizeData.rogue_4.commonDevelopment.developments[].buffDisplayInfo` 求和：基础 20/20/20，后续更新再 +10/10/10
  techTree: [
    { label: "1", buff: { atk: 1, def: 1, max_hp: 1 } },
    { label: "1.2", buff: { atk: 1.2, def: 1.2, max_hp: 1.2 } },
    { label: "1.3", buff: { atk: 1.3, def: 1.3, max_hp: 1.3 } },
  ],
  navigation: {
    bossZones: {
      zone_3: [1, 2, 3],
      zone_5: [4, 5],
      zone_6: [6], // 圣城
      zone_7: [7], // 授法
      zone_8: [8], // 不容拒绝
      // ro4_b_9 是没有名字的占位关，不登记
    },
    bossSuffix: { zone_6: "爱国者", zone_7: "奎隆", zone_8: "魔王阿米娅" },
    duelZoneIndexes: [2, 3, 4],
    stageLayer: {
      ro4_ev_1: "layer_1", // 物权纠纷
      ro4_ev_2: "layer_4", // 叙事要约
      ro4_e_t_2: "layer_5", // 紧急信号灯
      ro4_t_1: "layer_1", // 失败的试胆
      ro4_t_2: "layer_2", // 普通信号灯
      ro4_t_3: "layer_3", // 劫虚济实
      ro4_t_4: "layer_6", // 鸭速公路
      ro4_t_5: "layer_4", // 战场侧面
      ro4_t_6: "layer_4", // 继承
      ro4_t_7: "layer_4", // 时光凯旋
      ro4_t_8: "layer_5", // 玩具的报复
    },
  },
};
