import type { CharData, EnemyData, LevelDataRune, RelicBuff, RelicDataExt, RelicWrapper, StageData } from "~/types/gameData";
import type { CharInput } from "~/stores/damageCalculator/calcTypes";
import { cappedLayer, commonEnemyRelicBlackboard, matchesDeclaredPlace, residentLayer } from "../../calculator/blackboard";
import { getRelicBlackboard, isRelicBlackboard } from "../../calculator/impls";
import { isStageAttributeRune } from "../../calculator/stage-rune";
import {
  allowedBlackboardKeyMap,
  isBlackboardActiveForChar,
  isBuffForEnemy,
  isBuffInBlacklist,
  isRelicInBlacklist,
} from "../../utils";
import type { EngineNotice } from "../../engine-api/types";
import { isAssignedRelic } from "../../relics/assigned-buffs";
import { KING_SUIT_MARK, LORD_OF_FIENDS_SUIT_MARK } from "../../relics/availability";
import { getRelicCondition, isRelicConditionMet } from "../../relics/conditions";
import { givesInitialSp, INITIAL_SP_VALUE_STRS } from "../../relics/initial-sp";
import { OPERATOR_HP_LABEL, operatorHpInactiveNote, UNCOUNTED_EFFECTS } from "../../relics/notes";
import { offPanelReason } from "../../relics/on-panel";
import { bestOperatorHp, isActiveAtOperatorHp } from "../../relics/operator-hp";
import { supersededBy } from "../../relics/same-key";

/**
 * 给藏品、主题机制、关卡词条的每条效果分类。
 *
 * 这里只管算不算进伤害。上不上面板是另一回事，看 relics/on-panel.ts。
 *
 * 哪些收、为什么，见后端仓库的 `engine-client.md` 第 2 节。认不出来的一律算未支持，不静默跳过。
 *
 * 未支持的理由会显示在结果区的「未计入」里：只写没有算的是哪一样，用玩家看得懂的话，不带键名。
 * 想知道是哪个键，跑 `test/DamageCalculator/engine/relic-effects.report.test.ts`。
 */

type Relic = RelicDataExt & RelicWrapper;

/** 看编队里有几名符合条件的干员：老蒲扇、各「协议」。层数填的就是人数 */
const SQUAD_KEYS = ["char_squad_attribute_mul", "char_squad_attribute_mul_ex", "char_squad_attribute_add"];
/** buff.key 本身就表示常驻数值的 */
const PERMANENT_KEYS = new Set([
  "char_attribute_mul",
  "char_attribute_add",
  "layer_char_attribute_mul",
  "layer_char_attribute_add",
  "enemy_attribute_mul",
  "enemy_attribute_add",
  "layer_enemy_attribute_mul",
  "layer_enemy_attribute_add",
  ...SQUAD_KEYS,
]);
/**
 * 战斗开始时给一名干员属性的，随机一名或部署费用最高的（无惧之刃）：一律当作给了当前这名干员，和公式路径同一个算法。
 * 召唤物不吃（`tokens.ts` 的 `asTokenRelic`）
 */
export const RANDOM_TARGET_KEYS = new Set(["char_random_target_attribute", "layer_char_random_target_attribute", "char_specific_target_attribute_cost"]);
/** 这几种里不是属性的键：给几个人、挑费用最高还是最低的、放什么特效、初始技力翻倍 */
const RANDOM_TARGET_PARAMS = new Set(["cnt", "filter_operator", "effect", "dynamicability", "sp"]);
/**
 * 同样只给一名干员、同样当作给了当前这名，但写成全局 buff 的，按 `key` 条目认。
 * 艺影、商影的选择器写的是待部署区的装置，不是职业限制，`isBlackboardActiveForChar` 放行。
 * 长明灯引只给地面干员，选择器照常判断
 */
export const SINGLE_TARGET_VALUE_STRS = new Set([
  "first_deploy_char_attri_up", // 长明灯引
  "rogue_5_attri_up_count_deploy", // 四方绘料
  "rogue_5_attri_up_count_deploy[unique]", // 四时丹青毫
  "rogue_5_deck_buff_attri_up[global]", // 艺影
  "rogue_5_deck_buff_attri_up_right[global]", // 商影
  "rogue_6_relic_employ", // 同行者
]);
/** 上面这些 buff 里认识的黑板键；出现别的键说明带了额外条件或效果 */
const PERMANENT_BLACKBOARD_KEYS = new Set([
  "atk",
  "def",
  "max_hp",
  "attack_speed",
  "move_speed",
  "magic_resistance",
  "multiplier@atk",
  "multiplier@def",
  "multiplier@max_hp",
  // 主题机制「投出后生效」的标记，选中就表示已经投出
  "trig_type",
]);
/** 只见过用来改再部署时间的（垂降劫掠装置、祭日之契、子武剑）。改别的就是没见过的写法 */
const FINAL_SCALER_KEYS = new Set(["char_attribute_final_scaler", "layer_char_attribute_final_scaler"]);
/** 说明层数是怎么数出来的（多少源石锭、思绪、衡钱算一层），层数由用户填 */
const LAYER_PARAMS = new Set(["stack_by_res", "stack_by_res_cnt", "divine_type"]);
/** 常驻数值，但不影响站桩单体输出 */
const IRRELEVANT_BLACKBOARD_KEYS = new Set([
  "cost",
  "multiplier@cost",
  "addition@cost",
  "respawn_time",
  "block_cnt",
  "multiplier@block_cnt",
  "multiplier@magic_resistance",
  "hp_recovery_per_sec",
  "hp_recovery_per_sec_by_max_hp_ratio",
  "base_force_level",
  "max_deploy_count",
  "one_minus_status_resistance",
]);
/**
 * 单独出现时和输出无关的键：敌人重量、替罪领巾的 `prob`（说明只有部署费用 +2），手写的年代、思绪里的部署费用、可部署人数、
 * 构想的负荷、商店涨价。和别的属性写在一起的，说不定是那项属性的条件，照旧算不认识
 */
const IRRELEVANT_ALONE_KEYS = new Set(["mass_level", "prob", "deploy_cost", "deploy", "load", "price"]);
/** 写条件用的，不是属性。没有勾选项、又只改和输出无关的那几项的（原始痕迹：没用灵感时部署费用 -6），成不成立都不用提 */
const CONDITION_PARAMS = new Set(["condition_key", "condition_value"]);

/** 全局 buff（`global_buff_*` 等）的 `key` 条目：常驻数值，乘区写法在 `calculator/blackboard.ts` */
const PERMANENT_VALUE_STRS = new Set([
  "enemy_damage_scale[phy]",
  "enemy_damage_scale[mag]",
  "enemy_damage_scale[pure]",
  "enemy_damage_resistance[inf]",
  "damage_scale[caster]",
  "damage_scale[filter_tag]",
  "rogue_4_damage_scale[tag]",
  "modify_sp_recover[normal]",
  "modify_sp_recover[caster]",
  "modify_sp_recover[medic]",
  "enemy_max_hp_down",
  "enemy_atk_down",
  "enemy_def_down",
  "enemy_move_speed_down",
  "rune_mul_enemy_max_hp",
  "topic_enemy_damage_resistance",
  "char_attribute_final_scaler",
  "topic_char_atk",
  // 伺烛客：“岁衡”、难闻的止血剂、未知仪器；契心聆铃
  "rogue_5_character_in_candle_holder_common_buff",
  "rogue_5_character_in_candle_holder_buff[battle_god]",
  "rogue_5_relic_fight_14", // 化境地块：母鼎、嫰竹
  "rogue_6_relic_inventory_value", // 树海贵宾套餐
  "rogue_6_relic_inventory", // 悲伤的红
  "rogue6_relic_fight_63", // 仇名录
]);
/**
 * 带条件、但按条件成立算的效果 → 假设里「<藏品名>按……算」的中间那段。职业限制、层数封顶都在 `calculator/blackboard.ts` 里。
 * 页面上能勾的不写在这里，登记在 `relics/conditions.ts`，假设里写勾选框后面的字
 */
const CONDITIONAL_VALUE_STRS: Record<string, (buff: RelicBuff, relic: Relic, ctx: EffectContext) => string> = {
  rogue_6_pioneer_skill: (buff, relic) => `已经叠了 ${cappedLayer({ buff, relic })} 层`, // 钝爪-新典训
  rogue_6_caster_attack: (buff, relic) => `已经叠了 ${cappedLayer({ buff, relic })} 层`, // 断杖-新典训
  "rogue_2_atk_up_on_output_damage[stack]": (buff, relic) => `已经叠了 ${cappedLayer({ buff, relic })} 层`, // 碎靶之手、轰鸣之手
  "atk_up_on_skill_start[stacked]": (buff, relic) => `已经开过 ${cappedLayer({ buff, relic })} 次技能`, // 《拳经三问》
  rogue_5_attribute_up_when_take_damage: (buff, relic) => `已经受到 ${cappedLayer({ buff, relic })} 次伤害`, // 老磨盘
  "rogue_4_special_hand[time]": (buff, relic, { relics }) => `已经叠了 ${residentLayer({ buff, relic, relics })} 层`, // 久居之手
  // 开着技能时不涨、技能结束就清零，这里当作一直有
  rogue_5_attack_speed_up_not_in_skill: (buff, relic) => `攻速一直加着 ${cappedLayer({ buff, relic })} `, // 鸣脊兽
  // 支柱-新典训给的是当前这名辅助；支柱-枯法给所有辅助，当前干员不是辅助时靠场上别的辅助
  "defdown[support]": (_, relic) => `敌人在${isAssignedRelic(relic.id) ? "这名" : ""}辅助的攻击范围内`,
  rogue_6_atk_up_first_time: () => "首次部署期间", // “老妈的鼓励”
  // 国王套：诸王的冠冕、国王的新枪、国王的枝条和延伸（枝条那个键另有判断，见 `classifyBuff`）
  "rogue_2_atk_up[life_point][king_suit]": () => "目标生命一直是 1 ",
  "rogue_2_attack_speed_up[life_point]": () => "目标生命一直是 1 ",
  "rogue_2_block_cnt[life_point]": () => "目标生命一直是 1 ",
  // 傀影的国王的新枪，键和后来几个主题的不同
  "AttackSpeedUp[LifePoint]": () => "目标生命一直是 1 ",
  // 有几名别的干员，层数里填
  rogue_3_relic_book_4: (_, { layer }) => `场上有 ${layer} 名近卫`, // 折戟-战吼、折戟-裂岩
  rogue_3_relic_book_6: (_, { layer }) => `场上有 ${layer} 名狙击`, // 残弩-连珠
  rogue_3_rangedATKUp: (_, { layer }) => `周围 4 格有 ${layer} 名别的干员`, // 岩角号
  rogue_3_rangedATKSpeedUp: (_, { layer }) => `周围 4 格有 ${layer} 名别的干员`, // 不灭的火炬
  rogue_5_token_attri_up_aura: (buff, relic) => `场上有 ${cappedLayer({ buff, relic })} 名召唤物`, // 电弧的掌机，只给召唤物
  rogue_2_atk_up_in_range: (_, { layer }) => `在 ${layer} 名辅助的攻击范围里`, // 支柱-援护
  rogue_6_char_invisible_aura: (_, { layer }) => `在 ${layer} 名别的干员的攻击范围里`, // 犬植浆
  "rogue_5_character_in_candle_holder_common_buff[stack]": (_, { layer }) => `编队里有 ${layer} 名伺烛客`, // “岁花”、飞驮客运
  // 场上只有他自己
  rogue_3_DefIncreaseAura: () => "场上只有他自己",
  rogue_3_MaxHPIncreaseAura: () => "场上只有他自己",
  rogue_6_land_aura: () => "场上只有他自己", // 虬蜕
  "AttackSpeedUp[NoAllyInRange]": () => "周围没有别的我方单位", // 极速之手
  "rogue_2_attack_speed_up[no_ally_in_range]": () => "周围没有别的我方单位",
  "AttackSpeedUp[NoCharInRange]": () => "周围 8 格没有别的干员", // 丝契之谜
  rogue_1_encore_cost_buff: () => "部署费用低于 99 ", // 剧作家手稿：莱塔尼亚
  max_hp_up_by_build_cnt: () => "只部署过一次", // 近卫军帽
  // 0 是最右一列，1 是最左一列。花-驰道长两列都给，只算一侧
  "rogue_5_left_or_right_most_tile_col[attri_up]": (buff) =>
    `站在最${buff.blackboard.find((bb) => bb.key === "sequence_select")?.value === 1 ? "左" : "右"}边一列化境地块上`,
};
/**
 * 和伤害有关、还没有算的 → 没有算的是哪一样，后面接「没有算进结果」。同一件里别的效果可能已经算了，所以只说这一样。
 * 要等触发的不写在这里，用 `relics/on-panel.ts` 的 `OFF_PANEL_EFFECTS`
 */
const UNSUPPORTED_VALUE_STRS: Record<string, string> = {
  hit_to_add_sp: "造成伤害时回技力",
  "modify_sp[attack_or_damage]": "隔几秒回技力",
  "modify_sp_recover[sniper]": "技力自然回复", // 残弩-战场依存
  "rogue_4_pioneer_hand[pair]": "技力自然回复", // 掠食之手配钝爪-掠食
  rogue_6_skill_forbidden: "禁用技能、攻击力和攻击速度", // 指中狼
  "rogue_2_extra_damage[pure]": "敌人生命低于一定比例时直接击败", // 溃决之手、扼喉之手
  "enemy_damage_scale[ep]": "元素损伤", // 灾难之源、讴歌者面纱、冰中火
  enemy_take_element_damage_up: "元素伤害", // “阿猛”
  "enemy_take_element_damage_up[fix]": "元素伤害", // “阿猛”、冰中火
  "damage_scale_magic_physical[when_block]": "对自己挡住的敌人伤害提高", // 枣面
  "enemy_get_damage[LevitateAndMassLoss]": "敌人进入、解除浮空或失重时受到的法术伤害", // 万星园之辉
  "enemy_weak[levitateAndMassLoss]": "敌人进入、解除浮空或失重后受到的伤害提高", // 万星园之辉
  rogue_1_encore_first_life_point_reduce: "首次损失关卡生命后敌人属性提高的幅度翻倍", // 剧作家手稿：高卢
  rogue_1_encore_life_point_buff: "关卡生命低于 3 时技力回复变慢", // 莱塔尼亚权杖（重铸）
  rogue_1_encore_relic_c01: "敌人的攻击力、防御力和生命上限提高", // 乌萨斯弯刀（重铸）
  "rogue_2_attr_up[limited][effect]": "刚部署后的攻击力和防御力提高", // 铁卫-临时要塞
  "rogue_2_attribute_up[random_tile]": "站在随机的那一格上的技力回复", // 遥乡之引
  rogue_2_enroll_3_difficulty_18: "精英、领袖敌人登场后 30 秒内受到的伤害降低", // 生命蓝图
  "rogue_2_frozen[limited]": "部署后的冻结", // 结晶之谜、厉-寒窗志
  rogue_2_relic_fight_155: "按术师人数降低的敌人法术抗性", // 断杖-破解
  rogue_3_lossHP: "每秒流失生命", // “永夜的窥视”
  rogue_3_relic_book_7: "按术师人数提高的法术伤害", // 断杖-和声、断杖-波纹
  "rogue_4_extra_aoe_damage[hand]": "攻击时概率发射的额外子弹", // 烟花之手
  rogue_5_enemy_damage_scale_by_distance: "离敌人越近越高的伤害", // Blaze的电锯
  rogue_6_damage_scale_by_distance: "离敌人越近越高的伤害",
  "rogue_5_enemy_minus_magic_resistance[take_damage]": "敌人每次受伤降低的法术抗性", // 录武官
  "rogue_5_next_atk_up[evade_or_block]": "闪避、抵挡后的下一击", // 赏善郎
  "take_damage_via_max_hp_blocked[magic]": "敌人受到阻挡时每秒受到的法术伤害", // 厉-两江春
  rogue_6_char_shield_damage_scale: "有屏障时伤害提高", // 战术背心
  rogue_6_random_damage_on_born: "部署时的那一下伤害", // 垂降劫掠装置
  rogue_2_relic_fight_131: "按击败敌人数提高的攻击力、攻击速度和生命上限", // 刻勋之手
  "rogue_4_pioneer_hand[skill]": "每开一次技能提高的攻击力和防御力", // 掠食之手
  rogue_6_damage_scale_in_range: "对周围四格敌人的伤害提高", // 诛戮之手
  rogue_6_enemy_layer_multi: "敌人的攻击力和生命上限提高", // 探测先锋
};
/** 同上，没有 `key` 条目的，按 `buff.key` 认 */
const UNSUPPORTED_KEYS: Record<string, string> = {
  char_skill_cost_mul: "技力消耗降低", // 开拓之手、钝爪-熟稔
};
/** 没有登记过的效果 */
export const UNKNOWN_EFFECT = "有一部分效果没有算进结果";
/**
 * 前端手写的主题机制里，按某种情况算、光看名字看不出来的：条目 id → 假设里「<名字>按……」后面那段。
 */
const MECHANIC_ASSUMPTIONS: Record<string, string> = {
  rogue_2_mutation_4: "这名干员产生了排异反应算", // 血肉畸变
  rogue_3_chaos_2: "站在【国度】上算", // 实质性坍缩
  rogue_3_chaos_2_a: "站在【国度】上算", // 蔓延性坍缩
  rogue_4_fragment_F_04: "一直在受到伤害后的 5 秒里算", // 背誓
  rogue_4_fragment_F_26: "给了这名干员算", // 死斗
  rogue_6_weather_2: "部署方向和沙尘暴不同算",
};
/** 本身没有效果的：套装标记，由同一套里数件数的那件去全部藏品里数；久居之手配锈刃-久居时放宽的层数上限，写在那条效果里（`residentLayer`） */
const HELPER_VALUE_STRS = new Set([KING_SUIT_MARK, LORD_OF_FIENDS_SUIT_MARK, "rogue_4_special_hand[pair]"]);
/** 同上，但不影响站桩单体输出 */
const IRRELEVANT_VALUE_STRS: Record<string, string> = {
  "evade[physical]": "我方闪避",
  "evade[magical]": "我方闪避",
  "evade[non_pure]": "我方闪避",
  heal_scale: "治疗效果",
  "hp_recovery_per_sec[mul]": "生命回复",
  "hp_recovery_per_sec_by_max_hp_ratio[mul]": "生命回复",
  element_resistance: "我方元素抗性",
  // 要触发的，触发了也只加防御、法抗、生命上限、阻挡数
  "attr_up_on_trigger[def&mag_resist]": "我方防御、法抗", // 古堡的子嗣
  rogue_3_increaseMaxHPWhenHavingShield: "我方生命上限", // 湖中神盾
  rogue_3_relic_fight_35: "我方生命上限", // 黑洞协议
  "rogue_4_finalDefense[end_tile]": "我方生命上限、阻挡数", // 城墙之子
  "rogue_4_def_up[life_point]": "我方防御、法抗", // 魔王的床榻
  "rogue_4_magic_resistance_up[life_point]": "我方防御、法抗",
  attri_up_filter_level_cost: "我方生命上限、阻挡数", // 奔兽战车
  rogue_5_attribute_up_when_in_range: "我方防御、法抗", // 虚实线团
  rogue_5_max_hp_when_in_range: "我方生命上限", // 绸锁
  rogue_5_buff_when_get_abnormal_flag: "我方防御、法抗", // “万灵方”
  first_deploy_char_element_damage_resistance: "我方元素抗性", // 长明灯引
  "damage_block[stack]": "我方护盾",
  damage_block_once: "我方护盾",
  "damage_resistance[filter_tag]": "我方减伤",
  "rogue_3_bornShield[via_MaxHp]": "我方屏障",
  "rogue_5_character_in_candle_holder_buff[respawn_time]": "再部署时间",
  "rogue_5_character_respawn_time_scale[in_dygmny]": "再部署时间",
  "rogue_5_character_in_candle_holder_buff[battle_cost]": "部署费用", // 契心聆铃
  "rogue_4_bleed[has_char_in_range]": "我方受到的伤害", // 丝契之谜
  rogue_6_medic_book_2: "阻挡数",
  rogue_3_relic_fight_27: "阻挡数",
  enemy_lighter: "敌人重量",
  enemy_attack_speed_down: "敌人攻速，敌人不攻击",
  "atkdown[support]": "敌人攻击力", // 支柱-破兵
  "damage_resistance_magic_physical[when_block]": "我方减伤", // 枣面
  rogue_6_relic_cargo_17: "我方减伤", // 羽蛇翁：单次受到的伤害有上限
  rogue_6_from_other_layer: "我方法术抗性", // 猎印
  enemy_lighter_while_massLoss: "敌人重量", // 移云者图腾
  "ensure_block[all]": "阻挡数", // “犹疑”
  "ensure_block[tank]": "阻挡数", // 铁卫-推进
  rogue_6_medic_book_2_mark: "阻挡数", // 医者-地缘策略
  "rogue_5_modify_cost[trap]": "部署费用", // 伥物房账簿
  rogue_1_encore_life_point_deck_buff: "部署费用", // 莱塔尼亚权杖（重铸）
  character_take_cost_back: "部署费用", // 二抬肩舆
  kill_target_to_add_cost: "部署费用", // 积攒之手
  rogue_3_decreaseDeployCost: "部署费用", // 应机之手
  "rogue_2_occupy_zero[token]": "部署位", // 散轶诗简
  rogue_5_trap_rgdysm_dead_log: "击败雕伥的奖励", // 厉-安硕鼷
  rogue_6_char_kill_add_sp: "别的干员的技力", // 开拓之手
  "rogue_4_recover_hp[life_point]": "生命回复", // 国王的延伸
  // 只管哪些单位出场。敌人的属性另有词条，照算
  normal_amiya: "出怪编组", // 终结的骨架、终结的躯体
  hard_amiya: "出怪编组", // 终结的实相
  rogue_5_dyswrd_relic_b: "敌人召唤别的敌人", // 不赦
  copper_d: "出怪编组", // 花-鸭爵金币
  copper_r: "出怪编组",
  shadvr: "探险者出不出场", // 谒日之祈、祭日之契
  shadvr2: "探险者出不出场", // 祭日之契、破碎噩兆
};
/** 没有数据、说明里写的也和伤害无关的主题机制 */
const IRRELEVANT_ITEMS = new Set([
  "rogue_4_disaster_7", // 哲学年代：去伪存真的概率
  "rogue_4_disaster_9", // 悖论：我方单位的形象不可见
]);
/** 不进战斗，或只影响费用、招募、奖励、部署位的 buff.key */
const NON_COMBAT_KEYS = new Set([
  "immediate_reward",
  "immediate_cost",
  "zone_into_reward",
  "zone_into_cost",
  "zone_clear_reward",
  "secret_into_reward",
  "secret_into_reward_once",
  "node_into_reward",
  "node_finish_reward",
  "node_finish_all_reward",
  "change_reward",
  "up_reward",
  "initial_recruit_reward",
  "recruit_reward",
  "recruit_cost",
  "recruit_cost_char",
  "upgrade_cost",
  "direct_upgrade",
  "limited_direct_upgrade",
  "battle_extra_drop",
  "battle_extra_reward",
  "battle_extra_recruit_ticket",
  "battle_extra_relic",
  "extra_gold_from_chest",
  "change_shop_slot_pool",
  "shop_discount_rarity",
  "shop_discount_item",
  "level_char_limit_add",
  "level_init_cost_add",
  "char_respawntime_mul",
  "char_cost_add",
  // 只说明层数是怎么攒起来的：层数由界面上填，效果写在同一件藏品别的 buff 里（圆石祭坛的「战斗后有概率 +1 层」之类）。
  // 清单取自 80.2.0 全部藏品和通宝里名字带 layer 的 buff.key；带数值效果的几种（layer_char_random_target_attribute 等）不在这里
  "layer_relic_owned",
  "layer_copper_owned",
  "layer_scrap_owned",
  "layer_after_battle_data",
  "layer_after_battle_node",
  "layer_after_perfect_battle",
  "layer_zone_end_battle",
  "layer_zone_in_up_elite_down",
  "layer_portal_change_layer",
  "layer_teleport_in",
  "layer_node_in",
  "layer_meet_node_types",
  "layer_pass_stage",
  "layer_pass_sky_battle",
  "layer_select_choice",
  "layer_battle_get_candle",
  "layer_copper_draw",
  "layer_item_cost",
  "copper_unlock_layer",
  "layer_vision",
  "vision_limitation_up",
  "layer_inspiration",
  "layer_battle_cost_inspiration",
  // 以下几种和伤害写在同一件藏品里，单独报「没有算」只会添乱。逐个对过 80.2.0 里带这个键的全部条目，参数里只有
  // 节点、招募、经验、奖励、关卡和区域的 id，没有战斗数值
  "node_into_cost",
  "node_extra_exp",
  "battle_event_cost",
  "recruit_cost_once",
  "recruit_cost_zone",
  "upgrade_cost_zone",
  "layer_level_char_limit_add",
  "copper_exchange",
  "copper_layer_reward",
  "change_stage",
  "map_gen_change_zone",
  "enemy_skill_attributedata_assign", // 敌人的技能，敌人不行动。终结的实相
  "set_node_refresh_weight",
  "push_message",
  "battle_event_drop_extra",
  "battle_extra_gold_per_layer",
  "battle_fail_protect",
  "gain_on_perfect",
  "immediate_reward_on_collection_complete",
  "immediate_zone_clear",
  "level_max_cost_add",
  "map_gen_delta",
  "misc_shuffle_deck_cost",
  "scrap_broken_on_use",
  "scrap_discard_reward",
  "unlock_node",
]);
/** `ban_buff` 停掉的是另一条效果。停的是这两个地图上的，才和战斗无关 */
const NON_COMBAT_BANS = new Set(["immediate_cost_on_weather_step", "map_gen_delta_enable_island"]);
/** `deck_card_buff` 改的是待部署区的卡片。只有这几项（能部署在哪、占不占部署位、部署费用）的和伤害无关，别的写法照报 */
const NON_COMBAT_CARD_KEYS = new Set(["buildable_type", "dont_occupy_deploy_cnt", "cost_scale", "card_buff_life_type"]);
const isNonCombat = (buff: RelicBuff): boolean =>
  NON_COMBAT_KEYS.has(buff.key) ||
  (buff.key === "ban_buff" && buff.blackboard.length > 0 && buff.blackboard.every(({ key, valueStr }) => key === "buff_key" && NON_COMBAT_BANS.has(valueStr ?? ""))) ||
  (buff.key === "deck_card_buff" && numericKeys(buff).length > 0 && numericKeys(buff).every((key) => NON_COMBAT_CARD_KEYS.has(key)));

/**
 * 关卡词条里不影响「一名干员打一个站桩敌人」的种类 → 理由。
 * 清单来自全部 638 个肉鸽关卡文件（80.2.0）里出现过的 34 种词条；不在这里、也不是属性类的，一律报未支持。
 */
const IRRELEVANT_RUNE_KEYS: Record<string, string> = {
  level_hidden_group_enable: "出怪编组",
  level_hidden_group_disable: "出怪编组",
  level_enemy_replace: "敌人替换，按界面上选中的敌人算",
  level_predefine_tokens_random_spawn_on_tile: "场地装置",
  level_predefines_enable: "场地装置",
  level_predefines_skill_replace: "场地装置",
  map_tile_blackb_mul: "地块效果",
  enemy_dynamic_ability_new: "敌人的额外能力（隐匿等），引擎一律打得到",
  enemy_talent_blackb_mul: "敌人的天赋，敌人不行动",
  enemy_talent_blackb_add: "敌人的天赋，敌人不行动",
  enemy_skill_cd_mul: "敌人的技能，敌人不行动",
  enemy_skill_init_cd_mul: "敌人的技能，敌人不行动",
  enemy_skill_blackb_mul: "敌人的技能，敌人不行动",
  enemy_skill_blackb_add: "敌人的技能，敌人不行动",
  enemy_attackradius_mul: "敌人的攻击范围，敌人不行动",
  enemy_weight_add: "敌人重量",
  global_forbid_location: "禁用的部署位",
  global_lifepoint: "目标生命",
  global_cost_recovery_mul: "部署费用",
  cbuff_max_cost: "部署费用",
  char_respawntime_mul: "再部署时间",
  char_cost_add: "部署费用",
  default_key: "占位词条",
};
/** 没有模拟、可能影响输出的关卡词条 → 给人看的说法 */
const UNSUPPORTED_RUNE_MESSAGES: Record<string, string> = {
  env_system_new: "环境机制没有算进结果",
  env_gbuff_new: "环境机制没有算进结果",
  env_gbuff_new_with_verify: "环境机制没有算进结果",
  char_skill_cd_mul: "关卡词条改了干员的技力消耗，没有算进结果",
  char_skill_cd_add: "关卡词条改了干员的技力消耗，没有算进结果",
  char_skill_blackb_mul: "关卡词条改了技能的数值，没有算进结果",
};

/** `assumption`：按某种情况算的，要告诉用户。`skip` 带着它的，是同一种加成已经算了更高的一件 */
type Verdict = { kind: "use" | "skip"; assumption?: string } | { kind: "ignored" | "unsupported"; reason: string };

/** 不收的：没有算的是哪一样 */
const lost = (what: string): Verdict => ({ kind: "unsupported", reason: `${what}没有算进结果` });
/** 不收的：知道什么时候才有就说清楚 */
const notCounted = (when: string | undefined): Verdict => ({ kind: "unsupported", reason: when ? `${when}，没有算进结果` : UNKNOWN_EFFECT });
/** 收下。手写的主题机制里按某种情况算的，带上假设 */
const counted = (relic: Relic): Verdict => ({
  kind: "use",
  ...(Object.hasOwn(MECHANIC_ASSUMPTIONS, relic.id) ? { assumption: `${relic.name}按${MECHANIC_ASSUMPTIONS[relic.id]}` } : {}),
});

const numericKeys = (buff: RelicBuff) =>
  buff.blackboard.filter((bb) => bb.key !== "key" && !/^(selector|validator)\./.test(bb.key)).map((bb) => bb.key);

export interface EffectContext {
  charData: CharData;
  charInput: CharInput;
  enemyData: EnemyData;
  stageData: StageData;
  /** 全部选中并且生效的藏品，不是过滤之后的：干员当前生命要拿全部藏品来定 */
  relics: Relic[];
}

/** 选择器不匹配（别的职业、别的敌人、别的关卡类型）的效果与这次计算无关，不必报 */
function isTargeted(buff: RelicBuff, relic: Relic, ctx: EffectContext): boolean {
  if (isRelicBlackboard(buff)) {
    // 干员当前生命对不上不算「无关」，要列出来，所以这里先按对得上来判断，由 `classifyBuff` 另外处理
    const hpState = bestOperatorHp({ buffs: [buff] });
    const relics = hpState ? [{ ...relic, hpState }] : ctx.relics;
    return getRelicBlackboard(buff).isActive({ buff, relic, ...ctx, relics });
  }
  if (isBuffForEnemy(buff))
    return commonEnemyRelicBlackboard.isActive({ buff, relic, enemyData: ctx.enemyData, stageData: ctx.stageData });
  if (!matchesDeclaredPlace(buff, relic, ctx.charInput)) return false;
  // 白名单外的键会被这个函数当成「不生效」，只在带了选择器时才能据此判断「与该干员无关」
  const targeted = buff.blackboard.some((bb) => /^selector\.(profession|sub_profession|buildable)$/.test(bb.key));
  return !targeted || isBlackboardActiveForChar({ ...buff, blackboard: [...buff.blackboard, ATK_PROBE] }, ctx.charData);
}
/** 让 `isBlackboardActiveForChar` 只看选择器，不因为键不在白名单里而返回 false */
const ATK_PROBE = { key: "atk", value: 0, valueStr: null };

export function classifyBuff(buff: RelicBuff, relic: Relic, ctx: EffectContext): Verdict {
  if (isNonCombat(buff)) return { kind: "skip" };
  const valueStr = buff.blackboard.find((bb) => bb.key === "key")?.valueStr ?? null;
  if (isRelicInBlacklist(relic.name)) return lost("整件的效果");
  if (isBuffInBlacklist(buff)) {
    if (valueStr !== null && Object.hasOwn(IRRELEVANT_VALUE_STRS, valueStr)) return { kind: "ignored", reason: IRRELEVANT_VALUE_STRS[valueStr] };
    return valueStr !== null && Object.hasOwn(UNCOUNTED_EFFECTS, valueStr) ? lost(UNCOUNTED_EFFECTS[valueStr]) : { kind: "unsupported", reason: UNKNOWN_EFFECT };
  }
  if (!isTargeted(buff, relic, ctx)) return { kind: "skip" };

  // 国王的护戒、国王的铠甲、王命凡形
  if (buff.key === "count_a_to_b") return { kind: "ignored", reason: "把目标生命换成护盾，和伤害无关" };

  const condition = getRelicCondition({ buffs: [buff] });
  if (condition) {
    if (!isRelicConditionMet(buff, relic)) return { kind: "ignored", reason: `条件没有勾选：${condition.label}` };
    // 公式不算的只有伤害倍率
    if (condition.notComputed) return lost("伤害倍率");
    const winner = supersededBy(buff, relic, ctx.relics);
    if (winner) return { kind: "skip", assumption: `${relic.name}按不和${winner.name}叠加算` };
    return { kind: "use", assumption: `${relic.name}按『${condition.label}』一直成立算${condition.note ? `，${condition.note}` : ""}` };
  }

  const keys = numericKeys(buff);
  if (valueStr !== null) {
    if (HELPER_VALUE_STRS.has(valueStr)) return { kind: "skip" };
    const bestHp = bestOperatorHp({ buffs: [buff] });
    if (bestHp)
      return isActiveAtOperatorHp(buff, ctx.relics)
        ? { kind: "use", assumption: `${relic.name}按干员一直是${OPERATOR_HP_LABEL[bestHp]}算` }
        : { kind: "ignored", reason: operatorHpInactiveNote(bestHp) };
    if (valueStr === "rogue_2_block_cnt[life_point]") {
      // 同一个键：国王的圆饼只加阻挡数（sp 是 0），枝条和延伸只回技力
      if (!buff.blackboard.find((bb) => bb.key === "sp")?.value) return { kind: "ignored", reason: "不影响站桩输出：阻挡数" };
      // 只有自然回复的技能算得进去
      if (String(ctx.charInput.skill.spData.spType) !== "INCREASE_WITH_TIME")
        return { kind: "unsupported", reason: "定时回复技力只在自然回复的技能上算，这个技能不是，没有算进结果" };
    }
    if (valueStr !== "rogue_5_deck_buff_attri_up[global]" && INITIAL_SP_VALUE_STRS.has(valueStr)) return counted(relic);
    if (SINGLE_TARGET_VALUE_STRS.has(valueStr)) return { kind: "use", assumption: `${relic.name}按给了这名干员算` };
    if (Object.hasOwn(CONDITIONAL_VALUE_STRS, valueStr))
      return { kind: "use", assumption: `${relic.name}按${CONDITIONAL_VALUE_STRS[valueStr](buff, relic, ctx)}算` };
    if (Object.hasOwn(UNSUPPORTED_VALUE_STRS, valueStr)) return lost(UNSUPPORTED_VALUE_STRS[valueStr]);
    if (PERMANENT_VALUE_STRS.has(valueStr)) return counted(relic);
    if (valueStr in IRRELEVANT_VALUE_STRS) return { kind: "ignored", reason: IRRELEVANT_VALUE_STRS[valueStr] };
    return notCounted(offPanelReason(buff, relic));
  }
  const random = RANDOM_TARGET_KEYS.has(buff.key);
  // 前端手写的主题机制条目（黑流树海的实托邦、零件等）没有效果键，条件由用户选中时自己判断，只看黑板里的属性
  // 子武剑另写了层数先乘还是后乘
  if (FINAL_SCALER_KEYS.has(buff.key) && keys.every((k) => IRRELEVANT_BLACKBOARD_KEYS.has(k) || k === "roguelike_final_scale_layer_first"))
    return { kind: "ignored", reason: "不影响站桩输出：再部署时间" };
  const changed = keys.filter((k) => !CONDITION_PARAMS.has(k));
  if ((PERMANENT_KEYS.has(buff.key) || buff.key === "global_buff_normal") && changed.length > 0 && changed.every((k) => IRRELEVANT_BLACKBOARD_KEYS.has(k) || IRRELEVANT_ALONE_KEYS.has(k)))
    return { kind: "ignored", reason: `不影响站桩输出：${changed.join("、")}` };
  if (Object.hasOwn(UNSUPPORTED_KEYS, buff.key)) return lost(UNSUPPORTED_KEYS[buff.key]);
  // 苦难年代
  if (buff.key === "char_attribute_mul" && keys.length === 1 && keys[0] === "max_hp_loss") return lost("部署时损失的生命");
  if (!random && buff.key !== "" && !PERMANENT_KEYS.has(buff.key)) return notCounted(offPanelReason(buff, relic));
  const params = random ? RANDOM_TARGET_PARAMS : buff.key.startsWith("layer_") ? LAYER_PARAMS : undefined;
  const stats = params ? keys.filter((k) => !params.has(k)) : keys;
  const unknown = stats.filter((k) => !PERMANENT_BLACKBOARD_KEYS.has(k) && !IRRELEVANT_BLACKBOARD_KEYS.has(k));
  if (unknown.length) return notCounted(offPanelReason(buff, relic));
  if (stats.every((k) => IRRELEVANT_BLACKBOARD_KEYS.has(k)))
    return { kind: "ignored", reason: `不影响站桩输出：${stats.join("、")}` };
  if (SQUAD_KEYS.includes(buff.key))
    return { kind: "use", assumption: `${relic.name}按编队里有 ${relic.layer} ${buff.key.endsWith("_ex") ? "种职业" : "名符合条件的干员"}算` };
  if (!random) return counted(relic);
  return { kind: "use", assumption: `${relic.name}按给了这名干员算` };
}

/** 改技力的黑板键 */
const SP_BLACKBOARD_KEYS = new Set(["sp", "sp_recovery_per_sec", "sp_recover_ratio"]);
const affectsSp = (buff: RelicBuff) => buff.blackboard.some((bb) => SP_BLACKBOARD_KEYS.has(bb.key));
const takesSp = (buff: RelicBuff) => buff.blackboard.some((bb) => SP_BLACKBOARD_KEYS.has(bb.key) && bb.value < 0);

/**
 * 同一件里改技力的效果要么都算、要么都不算：只算一半会算反。
 * 例外：算得了的只有初始技力、算不了的又都是白给的（皇家利口酒），初始技力照算，算不了的单独报。
 *
 * `verdicts` 和 `relic.buffs` 一一对应。不用管的返回 undefined，否则返回报给用户的理由。
 */
function partialSpReason(relic: Relic, verdicts: Verdict[]): string | undefined {
  const kinds = (kind: Verdict["kind"]) => relic.buffs.filter((buff, i) => affectsSp(buff) && verdicts[i].kind === kind);
  const missing = kinds("unsupported");
  const used = kinds("use");
  if (missing.length === 0 || used.length === 0 || (used.every(givesInitialSp) && !missing.some(takesSp))) return undefined;
  const othersUsed = relic.buffs.some((buff, i) => !affectsSp(buff) && verdicts[i].kind === "use");
  return `${othersUsed ? "和技力有关的" : "整件的"}效果没有算进结果`;
}

export interface FilteredEffects<T> {
  used: T[];
  unsupported: EngineNotice[];
  ignored: EngineNotice[];
}

/** 「<藏品名>按……算」那类假设的编号开头。面板表据此说明要看「当前假设」 */
export const RELIC_ASSUMPTION_PREFIX = "relicAssumption.";

/** 每件藏品（或主题机制条目）只留下引擎能算的 buff */
export function filterRelics(
  scope: "relic" | "topic",
  relics: Relic[],
  ctx: EffectContext,
): FilteredEffects<Relic> & { assumptions: EngineNotice[]; withoutSp: Set<string> } {
  const result = {
    /** 技力只算得了一半、所以都没有算的那几件的 id */
    withoutSp: new Set<string>(),
    used: [] as Relic[],
    unsupported: [] as EngineNotice[],
    ignored: [] as EngineNotice[],
    assumptions: [] as EngineNotice[],
  };
  for (const relic of relics) {
    if (relic.buffs.length === 0) {
      if (IRRELEVANT_ITEMS.has(relic.id)) result.ignored.push({ scope, id: relic.name, message: "和伤害无关" });
      else result.unsupported.push({ scope, id: relic.name, message: "整件的效果没有算进结果" });
      continue;
    }
    const verdicts = relic.buffs.map((buff) => classifyBuff(buff, relic, ctx));
    const spReason = partialSpReason(relic, verdicts);
    if (spReason) {
      result.withoutSp.add(relic.id);
      result.unsupported.push({ scope, id: relic.name, message: spReason });
    }
    const buffs = relic.buffs.filter((buff, i) => {
      const verdict = verdicts[i];
      // 上面已经合成一条报过了
      if (spReason && affectsSp(buff)) return false;
      if (verdict.kind === "unsupported" || verdict.kind === "ignored")
        result[verdict.kind].push({ scope, id: relic.name, message: verdict.reason });
      // 句子里已经有藏品名。界面会给 relic、topic 的条目再补一遍名字，所以和召唤物藏品那条假设一样归在 operator 下
      if ((verdict.kind === "use" || verdict.kind === "skip") && verdict.assumption)
        result.assumptions.push({ scope: "operator", id: `${RELIC_ASSUMPTION_PREFIX}${relic.name}`, message: verdict.assumption });
      return verdict.kind === "use";
    });
    if (buffs.length) result.used.push({ ...relic, buffs });
  }
  return result;
}

/**
 * 带着这些藏品时，技能从几点技力开始。`relics` 是筛过的，`cap` 是技力上限。
 *
 * - 同一种效果的几件先求和再加；不同种的按带的先后一种一种加。每加一次都夹在 0 和上限之间。
 * - 写着翻倍的：厉-朝闻道、衡-天下先翻技能自己的那份；凝冰砥石最后算，翻加完以后的总数。
 */
export function initialSpOf(own: number, cap: number, relics: Relic[]): number {
  const { doubling, ofOwn, kinds, spOf } = initialSpParts(relics);
  const clamp = (sp: number) => Math.min(cap, Math.max(0, sp));
  let sp = clamp(own + ofOwn.reduce((total, buff) => total + own * spOf(buff), 0));
  for (const add of kinds.values()) sp = clamp(sp + add);
  for (const buff of doubling) if (!ofOwn.includes(buff)) sp = clamp(sp * (1 + spOf(buff)));
  return sp;
}

/** 扣初始技力的藏品把技能自己的那份扣光了还不够：还差几点。够扣的是 0 */
export function initialSpShort(own: number, relics: Relic[]): number {
  const { ofOwn, kinds, spOf } = initialSpParts(relics);
  const total = ofOwn.reduce((sum, buff) => sum + own * spOf(buff), own) + [...kinds.values()].reduce((sum, add) => sum + add, 0);
  return Math.max(0, -total);
}

function initialSpParts(relics: Relic[]) {
  const buffs = relics.flatMap((relic) => relic.buffs);
  const spOf = ({ blackboard }: RelicBuff) => blackboard.find((bb) => bb.key === "sp")?.value ?? 0;
  const doubling = buffs.filter(({ key }) => RANDOM_TARGET_KEYS.has(key));
  const ofOwn = doubling.filter(({ blackboard }) => blackboard.some((bb) => bb.valueStr === "double_Initial_sp_dynamic_ability"));
  /** 同一种效果的几件加在一起 */
  const kinds = new Map<string, number>();
  for (const buff of buffs.filter(givesInitialSp)) {
    const kind = buff.blackboard.find((bb) => bb.key === "key")!.valueStr!;
    kinds.set(kind, (kinds.get(kind) ?? 0) + spOf(buff));
  }
  return { doubling, ofOwn, kinds, spOf };
}

/** 给召唤物用：干员那一侧整个不算技力的几件，召唤物也不算。召唤物的选择器和干员不同，自己判断不出来 */
export const dropSpEffects = (relics: Relic[], withoutSp: Set<string>): Relic[] =>
  relics.map((relic) => (withoutSp.has(relic.id) ? { ...relic, buffs: relic.buffs.filter((buff) => !affectsSp(buff)) } : relic));

/** 关卡词条：只留属性类。其余的列出来。`charId` 用来跳过点名给别的单位（场地装置）的词条 */
export function filterStageRunes(
  runes: LevelDataRune[],
  stageDifficulty: string,
  charId?: string,
): FilteredEffects<LevelDataRune> {
  const result: FilteredEffects<LevelDataRune> = { used: [], unsupported: [], ignored: [] };
  for (const rune of runes) {
    // 本关难度下不生效的词条，和 `CalculatorHelper.analyzeEnemySpec` 同一个判断
    if (rune.difficultyMask !== "ALL" && rune.difficultyMask !== stageDifficulty) continue;
    const forOperators = rune.key.startsWith("char_attribute") && !rune.blackboard.some((bb) => bb.key === "char");
    if (isStageAttributeRune(rune)) {
      result.used.push(rune);
      // 对全体干员的加算、以及攻防血以外的乘算，`applyStageAttributeRune` 不写乘区
      const lost = forOperators
        ? rune.blackboard.filter((bb) => rune.key === "char_attribute_add" || !["atk", "def", "max_hp"].includes(bb.key))
        : [];
      for (const bb of lost)
        result.unsupported.push({
          scope: "stageRune",
          id: `${rune.key}.${bb.key}`,
          message: `关卡词条对全体干员的${allowedBlackboardKeyMap[bb.key] ?? "这项"}加成没有算进结果`,
        });
    } else if (rune.key in IRRELEVANT_RUNE_KEYS || NON_COMBAT_KEYS.has(rune.key)) {
      result.ignored.push({ scope: "stageRune", id: rune.key, message: IRRELEVANT_RUNE_KEYS[rune.key] ?? "不影响站桩输出" });
    } else {
      // 点名给别的单位的（场地装置的技能冷却之类）与这名干员无关
      const named = rune.blackboard.find((bb) => bb.key === "char")?.valueStr;
      if (rune.key.startsWith("char_") && named && charId && !named.split("|").includes(charId)) continue;
      result.unsupported.push({
        scope: "stageRune",
        id: rune.key,
        message: UNSUPPORTED_RUNE_MESSAGES[rune.key] ?? UNKNOWN_EFFECT,
      });
    }
  }
  return result;
}
