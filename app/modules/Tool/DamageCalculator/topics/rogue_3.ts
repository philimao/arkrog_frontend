import { RogueTopic } from "~/types/gameData";
import type { RelicBuff } from "~/types/gameData";
import type { TopicConfig } from "./types";
import { enemyBuff } from "./shared";

/** 只对【坍缩体】生效的敌方 buff */
function forCollapsal(blackboard: RelicBuff["blackboard"]): RelicBuff {
  return enemyBuff([...blackboard, { key: "tag", value: 0, valueStr: "collapsal" }]);
}

/** 每层增幅：解包 `difficulties[].addDesc`「每进入新的一层，所有敌人攻击力和生命值额外+N%」，N5 起有值 */
const PER_LAYER = [0, 0, 0, 0, 0, 1, 2, 3, 4, 5, 6, 8, 10, 12, 14, 16];

/** 同类词条相加的分组（本主题的追加条件之间是加算） */
const SUM = "追加条件";

/**
 * 探索者的银凇止境
 *
 * 数值来源：
 * - 词条：解包 `details.rogue_3.difficulties[].ruleDesc`（N0~N15）。
 * - 叠加方式：prts.wiki 难度表原注「同类百分比效果叠加计算」，所以同一属性的各条词条先相加再乘到敌人面板上
 *   （例：N15 的普通敌人攻击 = 1 + 5% + 10% + 10% = ×1.25）；减伤同理，领袖在 N13 合计 15%。
 *   逐层增幅、紧急作战倍率、藏品仍与它们相乘。
 * - 局外成长「文化比较」：解包 `customizeData.rogue_3.developments[].buffDisplayInfo` 求和，攻 / 防 / 生命各 +20%。
 * - 「大自然的怜悯」三个节点点亮后按难度自动生效，门槛取自解包 `developmentsDifficultyNodeInfos[].enableGrade`：
 *   生命 +3%（N≥3）、攻击 +3%（N≥6）、防御 +3%（N≥9）。与文化比较的 +20% 按加算处理（N≥9 时合计 +23%）。
 *
 * 没有写成词条的条目：坍缩范式、密文板做成主题机制选项。
 */
export const rogue_3: TopicConfig = {
  key: RogueTopic.ROGUE_3,
  stagePrefix: "ro3",
  difficulty: {
    name: "挑战自然",
    max: 15,
    // 层数上限给到 7：永恒之尘如果是在通过第六层「远见之构」之后才进入的，就是第七个区域
    perLayer: { atk: PER_LAYER, maxHp: PER_LAYER, maxLayer: 7 },
    rules: [
      // —— 局外成长「大自然的怜悯」：选了科技树档位才生效 ——
      { from: 3, target: "OPERATOR", requiresTech: true, slot: "relic_rune_mul.max_hp", value: 0.03, label: "鼷兽囤积的收藏：生命值+3%" },
      { from: 6, target: "OPERATOR", requiresTech: true, slot: "relic_rune_mul.atk", value: 0.03, label: "羽兽衔来的琥珀：攻击力+3%" },
      { from: 9, target: "OPERATOR", requiresTech: true, slot: "relic_rune_mul.def", value: 0.03, label: "角兽踏出的小径：防御力+3%" },
      // —— 追加条件 ——
      { from: 4, target: "ELITE", sumGroup: SUM, slot: "in_game_buff_final_mul.enemy_atk", value: 0.1, label: "精英敌人的攻击力+10%" },
      { from: 5, target: "ALL", sumGroup: SUM, slot: "in_game_buff_final_mul.enemy_atk", value: 0.05, label: "所有敌人的攻击力+5%，生命值+5%" },
      { from: 5, target: "ALL", sumGroup: SUM, slot: "in_game_buff_final_mul.enemy_max_hp", value: 0.05, label: "所有敌人的攻击力+5%，生命值+5%" },
      { from: 7, target: "ALL", sumGroup: SUM, slot: "in_game_buff_final_mul.enemy_def", value: 0.1, label: "所有敌人的防御力+10%" },
      { from: 8, target: "ALL", sumGroup: SUM, slot: "relic_rune_mul.enemy_damage_resistance", value: 0.05, label: "所有敌人受到的物理和法术伤害-5%" },
      { from: 10, target: "ALL", sumGroup: SUM, slot: "in_game_buff_final_mul.enemy_atk", value: 0.1, label: "所有敌人的攻击力+10%" },
      { from: 11, target: "BOSS", sumGroup: SUM, slot: "relic_rune_mul.enemy_damage_resistance", value: 0.05, label: "领袖敌人受到的物理和法术伤害-5%" },
      {
        from: 13,
        target: "ELITE_BOSS",
        sumGroup: SUM,
        slot: "relic_rune_mul.enemy_damage_resistance",
        value: 0.05,
        label: "精英和领袖敌人受到的物理和法术伤害-5%",
      },
      { from: 14, target: "ALL", sumGroup: SUM, slot: "in_game_buff_final_mul.enemy_def", value: 0.05, label: "所有敌人的防御力+5%，生命值+5%" },
      { from: 14, target: "ALL", sumGroup: SUM, slot: "in_game_buff_final_mul.enemy_max_hp", value: 0.05, label: "所有敌人的防御力+5%，生命值+5%" },
      { from: 15, target: "ALL", sumGroup: SUM, slot: "in_game_buff_final_mul.enemy_atk", value: 0.1, label: "所有敌人的攻击力、防御力、生命值+10%" },
      { from: 15, target: "ALL", sumGroup: SUM, slot: "in_game_buff_final_mul.enemy_def", value: 0.1, label: "所有敌人的攻击力、防御力、生命值+10%" },
      { from: 15, target: "ALL", sumGroup: SUM, slot: "in_game_buff_final_mul.enemy_max_hp", value: 0.1, label: "所有敌人的攻击力、防御力、生命值+10%" },
    ],
  },
  techTree: [
    { label: "1", name: "未点亮", buff: { atk: 1, def: 1, max_hp: 1 } },
    { label: "1.2", name: "文化比较 +20%", buff: { atk: 1.2, def: 1.2, max_hp: 1.2 } },
  ],
  navigation: {
    bossZones: {
      zone_3: [1, 2, 3], // 利刃所指 / 新部族 / 自然之怒（各有一个变体）
      zone_5: [4, 5], // 巍峨银凇 / 萨米之熵（各有一个变体）
      zone_6: [6], // 园丁 / 哨兵
      zone_7: [7], // 时光之沙 / 迈入永恒
    },
    bossSuffix: { zone_6: "克雷松", zone_7: "哈兰杜汗 / 路加萨尔古斯" },
    // 永恒之尘：prts.wiki「以持有【维度流质】的状态通过第 5 层后可进入该层；若获取【维度流质】时在第 6 层【远见之构】，
    // 则还需要通过【远见之构】才会进入该层」。常见路线是第六个进入的区域，默认按第六层；走后一条路线时手动改成第七层。
    // tomimi.dev 也把时光之沙、迈入永恒与园丁、哨兵并列在第 6 层。
    zoneLayer: { zone_7: "layer_6" },
    shopStages: ["ro3_ev_6", "ro3_ev_7"], // 长期试用 / 自然条款
    stageLayer: {
      ro3_t_1: "layer_1", // 半吊子之旅
      ro3_t_2: "layer_2", // 无中生钱
      ro3_t_3: "layer_3", // 豪华车队（三、四层）
      ro3_t_4: "layer_5", // “正义使者”
      ro3_ev_1: "layer_3", // 天途半道（三至五层）
      ro3_ev_2: "layer_3", // 夙愿将偿
      ro3_ev_3: "layer_3", // 惩罚
      ro3_ev_4: "layer_3", // 英雄无名
      ro3_ev_5: "layer_3", // 腹背受敌
      ro3_ev_6: "layer_1", // 长期试用（一至三层）
      ro3_ev_7: "layer_4", // 自然条款（四至六层）
      ro3_ev_8: "layer_3", // 黄沙幻境（三至六层）
      ro3_ev_9: "layer_6", // 亘古仇敌（六、七层）
    },
  },
  /**
   * 密文板：解包 `details.rogue_3.relics.node_effect_*` 的 buff 原样照抄。
   * 坍缩范式：解包 `modules.rogue_3.chaos.chaosDatas`，数值在文案里。只列了会改变敌我面板的条目。
   */
  mechanics: [
    {
      id: "rogue_3_totem",
      title: "密文板",
      hint: "对被密文板选中的作战节点生效。",
      items: [
        {
          id: "node_effect_R_E1_a",
          name: "我方攻击速度+50",
          description: "我方攻击速度+50",
          buffs: [{ key: "char_attribute_add", blackboard: [{ key: "attack_speed", value: 50, valueStr: null }] }],
        },
        {
          id: "node_effect_R_E2_a",
          name: "我方最大生命+50%",
          description: "我方最大生命+50%",
          buffs: [{ key: "char_attribute_mul", blackboard: [{ key: "max_hp", value: 0.5, valueStr: null }] }],
        },
        {
          id: "node_effect_R_E4_a",
          name: "我方再部署时间-30%",
          description: "我方再部署时间-30%",
          buffs: [
            {
              key: "char_attribute_mul",
              blackboard: [
                { key: "selector.profession", value: 0, valueStr: "warrior|sniper|tank|medic|support|caster|special|pioneer" },
                { key: "respawn_time", value: -0.3, valueStr: null },
              ],
            },
          ],
        },
      ],
    },
    {
      id: "rogue_3_chaos",
      title: "坍缩范式",
      hint: "坍缩值升高时获得，最多同时存在 4 个；每个范式有两档，加深后变为后一档。",
      max: 4,
      items: [
        {
          id: "rogue_3_chaos_3",
          name: "非线性移动",
          description: "所有【坍缩体】生命值+15%，移动速度+15%",
          buffs: [
            forCollapsal([
              { key: "max_hp", value: 1.15, valueStr: null },
              { key: "move_speed", value: 1.15, valueStr: null },
            ]),
          ],
        },
        {
          id: "rogue_3_chaos_3_a",
          name: "非线性行动",
          description: "所有【坍缩体】生命值+20%，移动速度+20%，攻击速度+20",
          buffs: [
            forCollapsal([
              { key: "max_hp", value: 1.2, valueStr: null },
              { key: "move_speed", value: 1.2, valueStr: null },
              { key: "attack_speed", value: 20, valueStr: null },
            ]),
          ],
        },
        {
          id: "rogue_3_chaos_9_a",
          name: "睁眼瞎",
          description: "目标生命和战场上敌人的生命不再可见，所有敌人生命值+10%",
          buffs: [enemyBuff([{ key: "max_hp", value: 1.1, valueStr: null }])],
        },
        {
          id: "rogue_3_chaos_4",
          name: "情绪实体",
          description: "敌人出场时有5%概率生命值+100%",
          note: "概率效果；勾选表示当前敌人触发了",
          buffs: [enemyBuff([{ key: "max_hp", value: 2, valueStr: null }])],
        },
        {
          id: "rogue_3_chaos_4_a",
          name: "恐怖实体",
          description: "敌人出场时有10%概率生命值+100%",
          note: "概率效果；勾选表示当前敌人触发了",
          buffs: [enemyBuff([{ key: "max_hp", value: 2, valueStr: null }])],
        },
        {
          id: "rogue_3_chaos_2",
          name: "实质性坍缩",
          description: "战场中出现4处【国度】，【国度】上的我方单位攻击速度-50",
          note: "勾选表示干员站在【国度】上",
          buffs: [{ key: "char_attribute_add", blackboard: [{ key: "attack_speed", value: -50, valueStr: null }] }],
        },
        {
          id: "rogue_3_chaos_2_a",
          name: "蔓延性坍缩",
          description: "战场中出现8处【国度】，【国度】上的我方单位攻击速度-75",
          note: "勾选表示干员站在【国度】上",
          buffs: [{ key: "char_attribute_add", blackboard: [{ key: "attack_speed", value: -75, valueStr: null }] }],
        },
      ],
    },
  ],
};
