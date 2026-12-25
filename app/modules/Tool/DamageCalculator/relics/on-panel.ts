import type { RelicBuff, RelicDataExt, RelicWrapper } from "~/types/gameData";
import { KING_SUIT_MARK, LORD_OF_FIENDS_SUIT_MARK } from "./availability";
import { bestOperatorHp } from "./operator-hp";

/**
 * 一条效果上不上面板。
 *
 * 面板是游戏里干员身上显示的数：只部署了他自己、没有敌人、满血、什么都没触发。局内面板是刚部署完，技能面板是刚开技能时。
 * 用户在页面上说明过的处境照用户说的：层数、人数、是不是伺烛客、站不站化境地块、勾了哪些主题机制。
 * 只给一名干员的（随机一名、第几名部署、待部署区最左侧……），选中就当作给了当前这名。
 * 要等触发的、页面上没有地方说明的，都不上面板，列在 `OFF_PANEL_EFFECTS`；其中刚部署完一定有、后来才没的（`BASE_ONLY_EFFECTS`）
 * 只上局内面板。
 *
 * 和算不算进伤害是两回事：荣耀绶带不上面板，算伤害时按条件成立算（`engine-client/adapter/effects.ts`）。
 * 新收一种效果，两张表里要加上一张，不加的按不上面板处理。
 */

/** 不上面板的效果 → 什么时候才有。给用户看，接在藏品名后面 */
export const OFF_PANEL_EFFECTS: Record<string, string> = {
  // 闪避、受击、阻挡、出手、开技能
  "rogue_2_attr_up[evade]": "触发闪避后的几秒里才有", // 《归来》《光耀卡西米尔》设计师量尺 “法术杀手”
  "rogue_2_attr_up_2[evade]": "触发闪避后的几秒里才有",
  "rogue_5_attr_up[evade]": "触发闪避后的几秒里才有",
  "rogue_3_atk_speed_boost[when_take_dmg]": "受到伤害后的几秒里才有", // 冰结的躯壳
  rogue_5_attribute_up_when_take_damage: "受到伤害才一层层叠", // 老磨盘
  "AtkUp[BlockJustOne]": "只阻挡着 1 名敌人时才有", // 荣耀绶带
  "AtkAndDefUp[BlockTwoOrMore]": "阻挡 2 名以上敌人后才有", // 霜牡的肩甲
  "AtkSpeedUpAndEvade[BlockThreeOrMore]": "阻挡 3 名以上敌人后才有", // 雪牝的护手
  "rogue_5_get_atk_when_blocked[stack]": "阻挡着敌人时才有", // 手镯轮
  "rogue_2_atk_up_on_output_damage[stack]": "打中敌人才一层层叠", // 碎靶之手 轰鸣之手
  "atk_up_on_skill_start[stacked]": "每开一次技能叠一层", // 《拳经三问》
  rogue_6_pioneer_skill: "每开一次技能叠一层", // 钝爪-新典训
  "rogue_5_atk_up_when_skill_start[global]": "化境地块上的干员开技能后的几十秒里才有", // 后土残片
  rogue_5_atk_up_when_skill_start_finish: "手动开过技能就没有了", // 循矩残片
  // 残血、异常状态
  "rogue_2_hp_ratio_to_attr_add[attack_speed]": "生命越低越多，满血时没有", // 紧急活性剂
  "passive_hp_ratio_to_attr_add[atk]": "生命越低越多，满血时没有", // 热辣可可
  rogue_3_relic_fight_34: "从异常状态恢复后的几秒里才有", // 探索者背包
  rogue_5_buff_when_get_abnormal_flag: "寒冷、冻结、晕眩时才有", // “万灵方”
  "rogue_6_char_ep_break_fix[anger]": "狂躁损伤爆发时才有", // 猎犬病特效药
  // 要等一阵，或者过一阵就没
  "attr_up_on_trigger[def&mag_resist]": "在场 100 秒后才有", // 古堡的子嗣
  "rogue_4_special_hand[time]": "在场越久越多，刚部署时没有", // 久居之手
  rogue_5_attack_speed_up_not_in_skill: "没开技能时慢慢涨，刚部署时没有", // 鸣脊兽
  "rogue_2_attr_up[limited]": "只在部署后的 10 秒里有", // 疗养体验卡 疗养特供卡
  rogue_5_attri_up_limit_game_time: "只在开战后的 60 秒里有", // 钝爪-百战
  rogue_6_relic_after_play_time: "只在开战后的 60 秒里有",
  // 站在特定的位置，或者旁边要有别人
  "rogue_2_attribute_up_2[random_tile]": "站在随机的那一格上才有", // 遗落之帜
  "rogue_4_finalDefense[end_tile]": "部署在蓝色目标点周围才有", // 城墙之子
  atk_up_locate_on_begin_tile: "部署在侵入点周围才有", // 封神令
  env_001_storm: "在沙尘暴里才有", // 厉-无皎之昧
  rogue_3_rangedATKSpeedUp: "周围 4 格有别的干员才有", // 不灭的火炬
  rogue_5_attribute_up_when_in_range: "周围 8 格有别的干员才有", // 虚实线团
  rogue_5_max_hp_when_in_range: "周围 8 格有别的干员才有", // 绸锁
  rogue_5_deploy_direction_buff: "看部署方向，对上了才有", // 捕风
  rogue_3_tokenEvolution: "召唤物在场时才有", // 空羽兽
  rogue_6_fly_aura: "起飞以后才有", // 翱翼
  // 平时轮不到当前这名干员
  rogue_5_last_character_get_buff: "只给最后部署的干员", // 分久必合
  rogue_5_host_in_candle_holder_common_buff: "平时的战斗里没有", // 追忆仪
  "modify_fragment_carry_char_attribute[atk]": "只影响负荷的干员", // 未叙魔王残片
  rogue_5_token_attri_up_aura: "只给召唤物", // 电弧的掌机
  // 页面上没有地方说明的状态
  rogue_3_increaseMaxHPWhenHavingShield: "战斗开始时有护盾值才有", // 湖中神盾
  rogue_3_relic_fight_35: "部署费用到上限才有", // 黑洞协议
  attri_up_filter_level_cost: "部署费用到 99 才有", // 奔兽战车
  "rogue_4_def_up[life_point]": "目标生命满的时候才有", // 魔王的床榻
  "rogue_4_magic_resistance_up[life_point]": "目标生命满的时候才有",
  "rogue_4_attack_speed_up[life_point]": "目标生命满的时候才有", // 魔王的旗帜
  rogue_6_relic_inventory: "看零件箱里有几个零件，页面上没有地方填", // 悲伤的红
  zone_into_buff: "看进过几个新区域，页面上没有地方填", // 襁褓九头蛇
};

/** 刚部署完一定有、到开技能时已经没有的：上局内面板，不上技能面板。「什么时候才有」也写在上面那张表里 */
export const BASE_ONLY_EFFECTS = new Set([
  "rogue_5_atk_up_when_skill_start_finish", // 循矩残片
  "rogue_2_attr_up[limited]", // 疗养体验卡 疗养特供卡
]);

/** 上面板的效果键。没有 `key` 条目的看 buff.key，在下面 `ON_PANEL_KEYS` */
export const ON_PANEL_EFFECTS = new Set([
  // 一直有
  "evade[physical]",
  "evade[magical]",
  "evade[non_pure]",
  "char_attribute_final_scaler", // 血肉畸变
  "topic_char_atk", // “倾斜沙丘”
  "rogue_3_relic_fight_27", // 掌上楼阁：在场 60 秒后多出来的那 1 阻挡公式没有算
  "rogue6_relic_fight_63", // 仇名录
  "rogue_6_relic_inventory_value", // 树海贵宾套餐
  "rogue_5_character_sp_zone_attri_up", // 厉-画人间，看是不是岁兽残识
  // 是不是伺烛客、站不站化境地块，页面上有开关
  "rogue_5_character_in_candle_holder_common_buff",
  "rogue_5_character_in_candle_holder_common_buff[stack]",
  "rogue_5_character_in_candle_holder_buff[battle_god]",
  "rogue_5_character_in_candle_holder_buff[respawn_time]",
  "rogue_5_relic_fight_14",
  "rogue_5_left_or_right_most_tile_col[attri_up]",
  "rogue_5_character_respawn_time_scale[in_dygmny]",
  // 有几名别的干员，填在层数里
  "rogue_3_relic_book_4", // 折戟-战吼 折戟-裂岩
  "rogue_3_relic_book_6", // 残弩-连珠
  "rogue_3_rangedATKUp", // 岩角号
  "rogue_2_atk_up_in_range", // 支柱-援护
  "rogue_6_char_invisible_aura", // 犬植浆
  "rogue_6_medic_book_2", // 医者-地缘策略
  // 场上只有他自己的时候就是这样
  "AtkUp[NoAllyInRange]", // 锈刃-遗世独立
  "AttackSpeedUp[NoAllyInRange]", // 极速之手
  "rogue_2_attack_speed_up[no_ally_in_range]",
  "AttackSpeedUp[NoCharInRange]", // 丝契之谜
  "rogue_3_DefIncreaseAura", // 地形图-γ 林间夜话-γ
  "rogue_3_MaxHPIncreaseAura", // 神音海螺-γ 教堂救济餐券-γ
  "rogue_6_land_aura", // 虬蜕
  // 部署时就定下来的状态：目标生命是 1、满血、第一次部署、部署费用没有攒到 99
  "AttackSpeedUp[LifePoint]",
  "rogue_2_attack_speed_up[life_point]",
  "rogue_2_atk_up[life_point][king_suit]",
  "rogue_2_hp_ratio_to_attr_add[atk]", // 古乔治营养原浆
  "rogue_6_atk_up_first_time", // “老妈的鼓励”
  "rogue_1_encore_cost_buff", // 剧作家手稿：莱塔尼亚
  "max_hp_up_by_build_cnt", // 近卫军帽
  // 给了当前这名干员的
  "rogue_6_skill_forbidden", // 指中狼
  "first_deploy_char_attri_up", // 长明灯引：第一名部署的地面干员
  "rogue_5_attri_up_count_deploy", // 四方绘料：第 5 名部署的
  "rogue_5_attri_up_count_deploy[unique]", // 四时丹青毫：第 5 名部署的
  "rogue_5_deck_buff_attri_up[global]", // 艺影：待部署区最左侧的
  "rogue_5_deck_buff_attri_up_right[global]", // 商影：待部署区最右侧的
  "rogue_6_relic_employ", // 同行者：应急干员
]);

/** 没有 `key` 条目、写的就是属性的那几种 buff.key。空字符串是前端手写的主题机制 */
export const ON_PANEL_KEYS = new Set([
  "",
  "char_attribute_mul",
  "char_attribute_add",
  "char_attribute_final_scaler",
  "layer_char_attribute_mul",
  "layer_char_attribute_add",
  "layer_char_attribute_final_scaler",
  "char_squad_attribute_mul",
  "char_squad_attribute_mul_ex",
  "char_squad_attribute_add",
  "char_random_target_attribute",
  "layer_char_random_target_attribute",
  "char_specific_target_attribute_cost", // 无惧之刃：部署费用最高的，当作就是当前这名
]);

/** 手写的主题机制写的是属性，看不出带条件：条目 id → 什么时候才有 */
export const OFF_PANEL_MECHANICS: Record<string, string> = {
  rogue_4_fragment_F_04: "受到伤害后的 5 秒里才有", // 背誓
};

type Relic = RelicDataExt & RelicWrapper;
/** `base` 是局内面板（刚部署完），`skill` 是技能面板（刚开技能时） */
export type PanelPhase = "base" | "skill";

const effectKeyOf = (buff: RelicBuff): string | null => buff.blackboard.find((bb) => bb.key === "key")?.valueStr ?? null;

/** 不是一直有的，说明什么时候才有。一直有的、和面板无关的返回 undefined */
export function offPanelReason(buff: RelicBuff, relic: { id: string }): string | undefined {
  if (Object.hasOwn(OFF_PANEL_MECHANICS, relic.id)) return OFF_PANEL_MECHANICS[relic.id];
  const key = effectKeyOf(buff) ?? buff.key;
  if (Object.hasOwn(OFF_PANEL_EFFECTS, key)) return OFF_PANEL_EFFECTS[key];
  // 私人巫术终端：同样是加属性，另外写了一个条件
  if (buff.blackboard.some((bb) => bb.key === "condition_key")) return "进战斗时用没用灵感决定有没有";
  return undefined;
}

export function isOnPanel(buff: RelicBuff, relic: { id: string }, phase: PanelPhase): boolean {
  const key = effectKeyOf(buff);
  if (offPanelReason(buff, relic)) return phase === "base" && key !== null && BASE_ONLY_EFFECTS.has(key);
  return key === null ? ON_PANEL_KEYS.has(buff.key) : ON_PANEL_EFFECTS.has(key);
}

/** 套装标记本身没有效果，数带了几件时要用 */
const isSuitMark = (buff: RelicBuff) => [KING_SUIT_MARK, LORD_OF_FIENDS_SUIT_MARK].includes(effectKeyOf(buff) ?? "");

/** 只留下上面板的效果，用来算面板。藏品和主题机制都能用。干员当前生命一律按满血 */
export const panelRelics = (relics: Relic[], phase: PanelPhase): Relic[] =>
  relics.map((relic) => ({
    ...relic,
    buffs: relic.buffs.filter((buff) => isSuitMark(buff) || isOnPanel(buff, relic, phase)),
    ...(bestOperatorHp(relic) ? { hpState: "full" as const } : {}),
  }));
