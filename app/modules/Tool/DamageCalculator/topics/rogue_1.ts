import { RogueTopic } from "~/types/gameData";
import type { TopicConfig } from "./types";
import { enemyBuff, entryEmpowerBuffs, forNonBoss } from "./shared";

/**
 * 傀影与猩红孤钻
 *
 * 数值来源：
 * - 词条：解包 `details.rogue_1.difficulties[].ruleDesc`（`modeDifficulty === "NORMAL"`，N0~N15）。
 * - 没有逐层增幅：解包 `addDesc` 全空，prts.wiki 难度表也没有「敌人难度」一列。
 * - 局外成长「幕后筹备」：解包 `customizeData.rogue_1.developments[].buffDisplayInfo` 求和，攻 / 防 / 生命各 +10%。
 * - 险路恶敌所在层、关卡默认层：prts.wiki「关卡一览」与 tomimi.dev（二手），见 docs/11-topic-config.md。
 *
 * 没有写成词条的条目：
 * - N10「紧急作战和险路恶敌中，敌人的攻击力和生命+15%」：wiki 以删除线标注为现已不生效；解包里对应的机制物品
 *   `rogue_1_lv10_f` 写的是 ×1.2 且限定键有笔误。三方不一致，按「不生效」处理，登记在 known-issues.md。
 * - N14「精英和领袖单位登场后 20 秒内受到物理和法术伤害 -50%，攻击力 +30%」：是限时效果，做成敌人词条里的可选项。
 * - N1/N2/N8/N11 的幻觉、N6 的猩红剧目：做成主题机制选项。
 */
export const rogue_1: TopicConfig = {
  key: RogueTopic.ROGUE_1,
  stagePrefix: "ro1",
  difficulty: {
    name: "正式调查",
    max: 15,
    perLayer: null,
    rules: [
      {
        from: 5,
        target: "ELITE_BOSS",
        slot: "in_game_buff_final_mul.enemy_max_hp",
        value: 1.2,
        label: "所有精英和领袖敌人的生命值+20%",
      },
    ],
  },
  techTree: [
    { label: "1", name: "未点亮", buff: { atk: 1, def: 1, max_hp: 1 } },
    { label: "1.1", name: "幕后筹备 +10%", buff: { atk: 1.1, def: 1.1, max_hp: 1.1 } },
  ],
  navigation: {
    bossZones: {
      zone_3: [1, 2, 3, 4, 5], // 开门请当心 / 大盗当头 / 恐怖传说 / 悦耳杀机 / 寒渊惜别
      zone_5: [6, 7], // 覆水难收 / 别无所求
      zone_6: [8, 9], // 诸事不顺 / 再启新篇
    },
    bossSuffix: { zone_6: "“剧团喉舌” / “剧作家”" },
    // 本主题的事件战（ev）都不是行商战，全部归「不期而遇」
    shopStages: [],
    stageLayer: {
      ro1_t_1: "layer_1", // 鸭爵的戏剧（一、二层）
      ro1_t_2: "layer_3", // 鸭爵的宴会
      ro1_t_3: "layer_4", // 高普尼克之拳
      ro1_t_4: "layer_5", // 这位乌萨斯人
      ro1_ev_1: "layer_5", // “骑士对决”
      ro1_ev_2: "layer_2", // 邪异囚笼（二至四层）
      ro1_ev_3: "layer_4", // 无序盛宴（四、五层）
      ro1_ev_4: "layer_1", // 自缚（一至三层）
      ro1_ev_5: "layer_4", // 观察（四、五层）
    },
  },
  /**
   * 文案取自解包 `details.rogue_1.variationData / fusionData` 与 `items`（剧目）。
   * 幻觉的具体数值解包里没有，取自 prts.wiki「傀影与猩红孤钻/猩红珍藏」的「幻觉报告册」。
   * 只列了会改变敌我面板的条目；其余幻觉、剧目不影响伤害计算。
   */
  mechanics: [
    {
      id: "rogue_1_variation",
      title: "幻觉",
      hint: "正式调查·1 起进入区域时可能出现，·2 起可能同时出现两种，·11 起特定组合会融合出额外效果。",
      max: 3,
      items: [
        {
          id: "rogue_1_variation_7",
          name: "臆想",
          description: "本层中所有敌方单位攻击力、防御力和生命提升。",
          note: "攻击力、防御力、生命值提升至 110%",
          minDifficulty: 1,
          buffs: [
            enemyBuff([
              { key: "atk", value: 1.1, valueStr: null },
              { key: "def", value: 1.1, valueStr: null },
              { key: "max_hp", value: 1.1, valueStr: null },
            ]),
          ],
        },
        {
          id: "rogue_1_variation_8",
          name: "生存",
          description: "本层中所有我方单位和非领袖敌人都持续受到伤害，但攻击力与攻击速度提升。",
          note: "我方攻击力 +50%、攻速 +50；非领袖敌人攻击力提升至 150%、攻速 +50。每秒的真实伤害没有计入",
          minDifficulty: 1,
          buffs: [
            {
              key: "char_attribute_mul",
              blackboard: [{ key: "atk", value: 0.5, valueStr: null }],
            },
            {
              key: "char_attribute_add",
              blackboard: [{ key: "attack_speed", value: 50, valueStr: null }],
            },
            ...forNonBoss([
              { key: "atk", value: 1.5, valueStr: null },
              { key: "attack_speed", value: 50, valueStr: null },
            ]),
          ],
        },
        {
          id: "rogue_1_variation_10",
          name: "焦虑",
          description: "本层中敌人的移动速度增加，作战时获得临时生命",
          note: "敌方移动速度提升至 200%",
          minDifficulty: 8,
          buffs: [enemyBuff([{ key: "move_speed", value: 2, valueStr: null }])],
        },
        {
          id: "rogue_1_variation_12",
          name: "颓废",
          description: "本层中干员的技力回复速度和技力消耗降低，初始技力增加",
          note: "技力回复速度 -80%、技力消耗 -70%、初始技力 +15。计算器暂不支持改技力消耗，未计入",
          minDifficulty: 8,
          buffs: [],
        },
        {
          id: "rogue_1_variation_14",
          name: "慎敏症",
          description: "所有敌人出现后攻击力逐渐提升",
          note: "敏感 + 谨慎的融合。出现后 50 秒内逐渐提升至最高 +50%，这里按最高值算",
          minDifficulty: 11,
          buffs: [enemyBuff([{ key: "atk", value: 1.5, valueStr: null }])],
        },
        {
          id: "rogue_1_variation_16",
          name: "慎想症",
          description: "本层中我方再部署时间+100%，生命+100%，防御+100%",
          note: "谨慎 + 臆想的融合",
          minDifficulty: 11,
          buffs: [
            {
              key: "char_attribute_mul",
              blackboard: [
                { key: "max_hp", value: 1, valueStr: null },
                { key: "def", value: 1, valueStr: null },
                { key: "respawn_time", value: 1, valueStr: null },
              ],
            },
          ],
        },
      ],
    },
    {
      id: "rogue_1_capsule",
      title: "剧目",
      hint: "对本层下一次战斗生效，一次只有一出；猩红剧目在正式调查·6 起出现。",
      max: 1,
      items: [
        {
          id: "rogue_1_capsule_6",
          name: "《霜牡与雪牝》",
          description: "本层下一次战斗中，我方所有单位的攻击力和生命值+15%",
          buffs: [
            {
              key: "char_attribute_mul",
              blackboard: [
                { key: "atk", value: 0.15, valueStr: null },
                { key: "max_hp", value: 0.15, valueStr: null },
              ],
            },
          ],
        },
        {
          id: "rogue_1_capsule_19",
          name: "猩红《霜牡与雪牝》",
          description: "本层下一次战斗中，我方所有单位的攻击力+30%，生命值-30%",
          minDifficulty: 6,
          buffs: [
            {
              key: "char_attribute_mul",
              blackboard: [
                { key: "atk", value: 0.3, valueStr: null },
                { key: "max_hp", value: -0.3, valueStr: null },
              ],
            },
          ],
        },
        {
          id: "rogue_1_capsule_8",
          name: "《七丘的狼母》",
          description: "本层下一次紧急作战中，非领袖敌人的移动速度-50%",
          buffs: forNonBoss([{ key: "move_speed", value: 0.5, valueStr: null }]),
        },
        {
          id: "rogue_1_capsule_21",
          name: "猩红《七丘的狼母》",
          description: "本层下一次紧急作战中，非领袖敌人的生命值+100%，移动速度-75%",
          minDifficulty: 6,
          buffs: forNonBoss([
            { key: "max_hp", value: 2, valueStr: null },
            { key: "move_speed", value: 0.25, valueStr: null },
          ]),
        },
      ],
    },
    {
      id: "rogue_1_difficulty",
      title: "难度限时效果",
      hint: "只在敌人登场后的一段时间内成立，按需勾选。",
      items: [
        {
          id: "rogue_1_n14_entry",
          name: "登场强化",
          description: "所有精英和领袖单位登场后20秒内受到物理和法术伤害-50%，攻击力+30%",
          note: "正式调查·14 的词条",
          minDifficulty: 14,
          buffs: entryEmpowerBuffs(),
        },
      ],
    },
  ],
};
