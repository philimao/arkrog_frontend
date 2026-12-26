import { RogueTopic } from "~/types/gameData";
import type { TopicConfig } from "./types";
import { CHAR_ATTRIBUTE_FINAL_SCALER, enemyBuff, entryEmpowerBuffs, forNonBoss } from "./shared";

/**
 * 每层增幅：解包 `difficulties[].addDesc`。N1~N16 攻击与生命相同；
 * N17「攻击力额外+20%，生命值额外+25%」、N18「攻击力额外+20%，生命值额外+30%」，两项从这里分开。
 */
const PER_LAYER_ATK = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 20, 20, 20];
const PER_LAYER_HP = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 20, 25, 30];

/**
 * 水月与深蓝之树
 *
 * 数值来源：
 * - 词条：解包 `details.rogue_2.difficulties[].ruleDesc`（N0~N18）。
 * - 叠加方式：prts.wiki 难度表原注「同类百分比提升效果作叠乘计算，其余为叠加」，所以 N5 / N11 / N15 之间连乘，
 *   两次法抗 +10 相加。
 * - 逐层增幅从第 1 层起算；隐藏层「绀碧摇篮」不再提升，继承进入前所在层的水平（wiki 原注）。
 * - 局外成长「认知塑造」：解包 `customizeData.rogue_2.developments[].buffDisplayInfo` 求和，
 *   基础 20/20/20，后续更新（enroll_2）防御、生命各再 +10。
 *
 * 没有写成词条的条目：
 * - N1 / N8 / N13「受到的元素损伤提高 15%」：我方受伤，不影响输出。
 * - N18「精英和领袖单位登场后 20 秒内受到物理和法术伤害 -50%，攻击力 +30%」：限时效果，做成敌人词条里的可选项。
 * - N16 / N17 的排异反应：做成主题机制选项。
 */
export const rogue_2: TopicConfig = {
  key: RogueTopic.ROGUE_2,
  stagePrefix: "ro2",
  difficulty: {
    name: "波涛迭起",
    max: 18,
    perLayer: { atk: PER_LAYER_ATK, maxHp: PER_LAYER_HP, maxLayer: 6 },
    rules: [
      { from: 3, target: "ALL", slot: "in_game_buff_add.enemy_magic_resistance", value: 10, label: "所有敌人法术抗性+10" },
      {
        from: 5,
        target: "BOSS",
        slot: "in_game_buff_final_mul.enemy_atk",
        value: 1.15,
        label: "所有领袖单位攻击力和防御力额外+15%",
      },
      {
        from: 5,
        target: "BOSS",
        slot: "in_game_buff_final_mul.enemy_def",
        value: 1.15,
        label: "所有领袖单位攻击力和防御力额外+15%",
      },
      { from: 7, target: "ALL", slot: "in_game_buff_final_mul.enemy_move_speed", value: 1.15, label: "所有敌人的移动速度+15%" },
      // 敌人攻速目前只出现在「敌方加成」一览里：敌人面板不显示攻速，干员伤害也不读它
      { from: 9, target: "ALL", slot: "in_game_buff_add.enemy_attack_speed", value: 15, label: "所有敌人的攻击速度+15" },
      {
        from: 11,
        target: "ELITE_BOSS",
        slot: "in_game_buff_final_mul.enemy_max_hp",
        value: 1.2,
        label: "所有精英和领袖单位生命值+20%",
      },
      { from: 12, target: "ALL", slot: "in_game_buff_add.enemy_magic_resistance", value: 10, label: "所有敌人法术抗性+10" },
      {
        from: 15,
        target: "ELITE_BOSS",
        slot: "in_game_buff_final_mul.enemy_atk",
        value: 1.2,
        label: "所有精英和领袖单位攻击力、防御力和生命值额外+20%",
      },
      {
        from: 15,
        target: "ELITE_BOSS",
        slot: "in_game_buff_final_mul.enemy_def",
        value: 1.2,
        label: "所有精英和领袖单位攻击力、防御力和生命值额外+20%",
      },
      {
        from: 15,
        target: "ELITE_BOSS",
        slot: "in_game_buff_final_mul.enemy_max_hp",
        value: 1.2,
        label: "所有精英和领袖单位攻击力、防御力和生命值额外+20%",
      },
    ],
  },
  techTree: [
    { label: "1", name: "未点亮", buff: { atk: 1, def: 1, max_hp: 1 } },
    { label: "1.2", name: "认知塑造 +20%", buff: { atk: 1.2, def: 1.2, max_hp: 1.2 } },
    // label 只是查表键：攻击仍是 1.2，防御、生命是 1.3
    { label: "1.3", name: "扩展后 防/生命 +30%", buff: { atk: 1.2, def: 1.3, max_hp: 1.3 } },
  ],
  navigation: {
    bossZones: {
      zone_3: [1, 2, 3], // 永恒安息 / 分离与统一 / 纠错（各有一个变体）
      zone_5: [4, 5], // 认知即重担 / “命运的宠儿”
      zone_6: [6, 7], // 大群所向 / 人之光辉（持有决心、观望、犹疑之一时替换）
      zone_7: [8, 9, 10], // 隐藏层的险路恶敌：荒地群猎 / 寒灾之咒 / 险路勿近
    },
    bossSuffix: { zone_6: "伊莎玛拉 / 伊祖米克" },
    // 绀碧摇篮是从「误入奇境」节点进入的隐藏层：不编号；继承进入前所在的层，默认按第四层
    zoneDisplayLayer: { zone_7: null },
    zoneLayer: { zone_7: "layer_4" },
    shopStages: ["ro2_ev_4", "ro2_ev_5"], // 竭泽而渔 / 图穷匕见
    stageLayer: {
      ro2_t_1: "layer_1", // 犹豫不决（一、二层）
      ro2_t_2: "layer_3", // 监工现场
      ro2_t_3: "layer_4", // 拳拳到肉
      ro2_t_4: "layer_5", // 抱头狗窜
      ro2_t_5: "layer_5", // 鸭本运作
      ro2_ev_1: "layer_3", // 真相（三至五层）
      ro2_ev_2: "layer_4", // 狂信如火（四、五层）
      ro2_ev_3: "layer_3", // “喜”从箱来（三至五层）
      ro2_ev_4: "layer_1", // 竭泽而渔（一至三层）
      ro2_ev_5: "layer_4", // 图穷匕见（四至六层）
    },
  },
  /**
   * 文案与数值取自解包 `details.rogue_2` 的 `variationData`（回响）、`taskData`（地区委托）、
   * `squadBuffData`（启示）、`charBuffData`（排异反应）。只列了会改变敌我面板的条目。
   */
  mechanics: [
    {
      id: "rogue_2_variation",
      title: "大群的呼唤（回响）",
      max: 2,
      items: [
        {
          id: "rogue_2_variation_2",
          name: "回响：争斗",
          description: "本层中，所有我方单位和敌方非领袖单位攻速+50，我方单位受到的治疗和生命回复效果-70%",
          buffs: [
            { key: "char_attribute_add", blackboard: [{ key: "attack_speed", value: 50, valueStr: null }] },
            ...forNonBoss([{ key: "attack_speed", value: 50, valueStr: null }]),
          ],
        },
        {
          id: "rogue_2_variation_5",
          name: "回响：给养",
          description: "本层战斗后有30%的几率掉落一张招募券；所有敌方单位的法术抗性+15",
          buffs: [enemyBuff([{ key: "magic_resistance", value: 15, valueStr: null }])],
        },
        {
          id: "rogue_2_variation_6",
          name: "回响：众我",
          description: "本层我方指挥经验获取+50%；敌方单位的防御力+50%",
          buffs: [enemyBuff([{ key: "def", value: 1.5, valueStr: null }])],
        },
      ],
    },
    {
      id: "rogue_2_task",
      title: "地区委托",
      items: [
        {
          id: "rogue_2_task_002",
          name: "死战不退",
          description: "通过接下来四场战斗，并且敌人的生命值，攻击力+30%",
          buffs: [
            enemyBuff([
              { key: "max_hp", value: 1.3, valueStr: null },
              { key: "atk", value: 1.3, valueStr: null },
            ]),
          ],
        },
      ],
    },
    {
      id: "rogue_2_virtue",
      title: "启示",
      max: 1,
      items: [
        {
          id: "rogue_2_virtue_1",
          name: "乌萨斯的怒号",
          description: "战斗开始后30秒内，所有敌人攻击力-30%，移动速度-30%",
          // 强化后是 300 秒内，数值相同
          buffs: [
            enemyBuff([
              { key: "atk", value: 0.7, valueStr: null },
              { key: "move_speed", value: 0.7, valueStr: null },
            ]),
          ],
        },
      ],
    },
    {
      id: "rogue_2_mutation",
      // 干员灯火不足时产生。只列了直接改面板的一种
      title: "排异反应（当前干员）",
      uncounted: "造血障碍、专注失调、神经退行、进化",
      max: 1,
      items: [
        {
          id: "rogue_2_mutation_4",
          name: "血肉畸变",
          description: "产生排异反应的干员生命上限、防御力、攻击力、部署费用和再部署时间-50%",
          // 都是最终乘算，乘区里只有攻击力的位置（calculator/blackboard.ts 的 char_attribute_final_scaler）
          uncounted: "生命、防御、部署费用、再部署",
          buffs: [
            {
              key: "char_attribute_final_scaler",
              blackboard: [
                { key: "key", value: 0, valueStr: CHAR_ATTRIBUTE_FINAL_SCALER },
                { key: "atk", value: 0.5, valueStr: null },
              ],
            },
          ],
        },
        {
          id: "rogue_2_mutation_8",
          name: "血肉畸变+",
          description: "干员生命上限、防御力、攻击力、部署费用和再部署时间-75%，但初始技力+80",
          uncounted: "生命、防御、部署费用、再部署",
          minDifficulty: 16,
          buffs: [
            {
              key: "char_attribute_final_scaler",
              blackboard: [
                { key: "key", value: 0, valueStr: CHAR_ATTRIBUTE_FINAL_SCALER },
                { key: "atk", value: 0.25, valueStr: null },
              ],
            },
            {
              key: "char_ability_new_at_root",
              blackboard: [
                { key: "key", value: 0, valueStr: "passive_modify_sp[born]" },
                { key: "sp", value: 80, valueStr: null },
              ],
            },
          ],
        },
      ],
    },
    {
      id: "rogue_2_difficulty",
      title: "难度限时效果",
      items: [
        {
          id: "rogue_2_n18_entry",
          name: "登场强化",
          description: "所有精英和领袖单位登场后20秒内受到物理和法术伤害-50%，攻击力+30%",
          minDifficulty: 18,
          buffs: entryEmpowerBuffs(),
        },
      ],
    },
  ],
};
