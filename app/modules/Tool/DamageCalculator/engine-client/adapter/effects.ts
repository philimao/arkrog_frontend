import type { CharData, EnemyData, LevelDataRune, RelicBuff, RelicDataExt, RelicWrapper, StageData } from "~/types/gameData";
import type { CharInput } from "~/stores/damageCalculator/calcTypes";
import { cappedLayer, commonEnemyRelicBlackboard } from "../../calculator/blackboard";
import { getRelicBlackboard, isRelicBlackboard } from "../../calculator/impls";
import { isStageAttributeRune } from "../../calculator/stage-rune";
import {
  isBlackboardActiveForChar,
  isBuffForEnemy,
  isBuffInBlacklist,
  isRelicInBlacklist,
} from "../../utils";
import type { EngineNotice } from "../../engine-api/types";
import { isAssignedRelic } from "../../relics/assigned-buffs";
import { KING_SUIT_MARK, LORD_OF_FIENDS_SUIT_MARK } from "../../relics/availability";
import { getRelicCondition, isRelicConditionMet } from "../../relics/conditions";
import { OPERATOR_HP_LABEL, operatorHpInactiveNote } from "../../relics/notes";
import { bestOperatorHp, isActiveAtOperatorHp } from "../../relics/operator-hp";

/**
 * 给藏品、主题机制、关卡词条的每条效果分类。
 *
 * 引擎只吃「常驻数值」：挂上就一直生效、只改面板或倍率的效果。
 * 带条件的只收四种，收的时候都带一条假设写明按什么情况算：勾选项（relics/conditions.ts）、干员当前生命（relics/operator-hp.ts）、
 * 「给了当前这名干员」的几件和支柱-枯法、国王套（下面的 `CONDITIONAL_VALUE_STRS`）。
 * 其余的（叠层、限时、触发、与生命或距离有关……）公式路径多半按「最佳情况恒生效」算，引擎不跟，
 * 一律不写进乘区，并列进「未支持」。认不出来的也算未支持，不静默跳过（ADR-0008 第 5 条）。
 */

type Relic = RelicDataExt & RelicWrapper;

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
/** 常驻数值，但不影响站桩单体输出 */
const IRRELEVANT_BLACKBOARD_KEYS = new Set([
  "cost",
  "multiplier@cost",
  "respawn_time",
  "block_cnt",
  "hp_recovery_per_sec",
  "hp_recovery_per_sec_by_max_hp_ratio",
  "base_force_level",
  "max_deploy_count",
  "one_minus_status_resistance",
]);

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
]);
/** 带条件、但按条件成立算的效果 → 假设里「<藏品名>按……算」的中间那段。职业限制、层数封顶都在 `calculator/blackboard.ts` 里 */
const CONDITIONAL_VALUE_STRS: Record<string, (buff: RelicBuff, relic: Relic) => string> = {
  rogue_6_pioneer_skill: (buff, relic) => `已经叠了 ${cappedLayer({ buff, relic })} 层`, // 钝爪-新典训
  rogue_6_caster_attack: (buff, relic) => `已经叠了 ${cappedLayer({ buff, relic })} 层`, // 断杖-新典训
  // 支柱-新典训给的是当前这名辅助；支柱-枯法给所有辅助，当前干员不是辅助时靠场上别的辅助
  "defdown[support]": (_, relic) => `敌人在${isAssignedRelic(relic.id) ? "这名" : ""}辅助的攻击范围内`,
  rogue_6_atk_up_first_time: () => "首次部署期间", // “老妈的鼓励”
  // 国王套：诸王的冠冕、国王的新枪、国王的枝条和延伸（枝条那个键另有判断，见 `classifyBuff`）
  "rogue_2_atk_up[life_point][king_suit]": () => "目标生命一直是 1 ",
  "rogue_2_attack_speed_up[life_point]": () => "目标生命一直是 1 ",
  "rogue_2_block_cnt[life_point]": () => "目标生命一直是 1 ",
};
/** 不收，而且理由要单独写清楚的 */
const UNSUPPORTED_VALUE_STRS: Record<string, string> = {
  // 指中狼
  rogue_6_skill_forbidden: "它会让干员不能使用技能，引擎还没有实现；它加的攻击力和攻速也没有算进结果",
  // 溃决之手、扼喉之手
  "rogue_2_extra_damage[pure]": "敌人生命低到一定比例就直接击败：引擎里的敌人不会死，这一条没有算",
};
/** 不算，但用户要知道是按哪种情况算的 → 假设里「<藏品名>按……」后面那段 */
const NOT_ASSUMED_VALUE_STRS: Record<string, (buff: RelicBuff) => string> = {
  // 厉-无皎之昧：同一件的攻速加成照算
  env_001_storm: (buff) =>
    `干员不在沙尘暴里算（在沙尘暴里攻击力 −${Math.round(Math.abs(buff.blackboard.find((bb) => bb.key === "atk")?.value ?? 0) * 100)}%，没有算）`,
};
/** 套装标记：本身没有效果，由同一套里数件数的那件去全部藏品里数 */
const SUIT_MARKS = new Set([KING_SUIT_MARK, LORD_OF_FIENDS_SUIT_MARK]);
/** 同上，但不影响站桩单体输出 */
const IRRELEVANT_VALUE_STRS: Record<string, string> = {
  "evade[physical]": "我方闪避",
  "evade[magical]": "我方闪避",
  "evade[non_pure]": "我方闪避",
  heal_scale: "治疗效果",
  "hp_recovery_per_sec[mul]": "生命回复",
  "hp_recovery_per_sec_by_max_hp_ratio[mul]": "生命回复",
  element_resistance: "我方元素抗性",
  "damage_block[stack]": "我方护盾",
  damage_block_once: "我方护盾",
  "damage_resistance[filter_tag]": "我方减伤",
  "rogue_3_bornShield[via_MaxHp]": "我方屏障",
  enemy_lighter: "敌人重量",
  enemy_attack_speed_down: "敌人攻速，敌人不攻击",
};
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
  "set_node_refresh_weight",
  "push_message",
]);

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
  env_system_new: "这一关有环境机制，引擎没有模拟",
  env_gbuff_new: "这一关有环境机制，引擎没有模拟",
  env_gbuff_new_with_verify: "这一关有环境机制，引擎没有模拟",
  char_skill_cd_mul: "关卡词条改了干员的技力消耗，没有算进结果",
  char_skill_cd_add: "关卡词条改了干员的技力消耗，没有算进结果",
  char_skill_blackb_mul: "关卡词条改了技能的数值，没有算进结果",
};

/** `assumption`：按某种情况算的，要告诉用户。`use` 是按条件成立收的，`skip` 是按条件不成立没有收 */
type Verdict = { kind: "use" | "skip"; assumption?: string } | { kind: "ignored" | "unsupported"; reason: string };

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
  // 白名单外的键会被这个函数当成「不生效」，只在带了选择器时才能据此判断「与该干员无关」
  const targeted = buff.blackboard.some((bb) => /^selector\.(profession|sub_profession|buildable)$/.test(bb.key));
  return !targeted || isBlackboardActiveForChar({ ...buff, blackboard: [...buff.blackboard, ATK_PROBE] }, ctx.charData);
}
/** 让 `isBlackboardActiveForChar` 只看选择器，不因为键不在白名单里而返回 false */
const ATK_PROBE = { key: "atk", value: 0, valueStr: null };

export function classifyBuff(buff: RelicBuff, relic: Relic, ctx: EffectContext): Verdict {
  if (NON_COMBAT_KEYS.has(buff.key)) return { kind: "skip" };
  if (isRelicInBlacklist(relic.name) || isBuffInBlacklist(buff))
    return { kind: "unsupported", reason: "计算器黑名单里的效果（限时、叠层或难以计入）" };
  if (!isTargeted(buff, relic, ctx)) return { kind: "skip" };

  // 国王的护戒、国王的铠甲、王命凡形
  if (buff.key === "count_a_to_b") return { kind: "ignored", reason: "把目标生命换成护盾，和伤害无关" };

  const keys = numericKeys(buff);
  const valueStr = buff.blackboard.find((bb) => bb.key === "key")?.valueStr ?? null;
  if (valueStr !== null) {
    if (SUIT_MARKS.has(valueStr)) return { kind: "skip" };
    const condition = getRelicCondition({ buffs: [buff] });
    if (condition) {
      if (!isRelicConditionMet(buff, relic)) return { kind: "ignored", reason: `条件没有勾选：${condition.label}` };
      // 公式不算的只有伤害倍率
      if (condition.notComputed) return { kind: "unsupported", reason: "它是伤害倍率，引擎还没有实现，没有算进结果" };
      return { kind: "use", assumption: `${relic.name}按『${condition.label}』一直成立算` };
    }
    const bestHp = bestOperatorHp({ buffs: [buff] });
    if (bestHp)
      return isActiveAtOperatorHp(buff, ctx.relics)
        ? { kind: "use", assumption: `${relic.name}按干员一直是${OPERATOR_HP_LABEL[bestHp]}算` }
        : { kind: "ignored", reason: operatorHpInactiveNote(bestHp) };
    if (valueStr === "rogue_2_block_cnt[life_point]") {
      // 同一个键：国王的圆饼只加阻挡数（sp 是 0），枝条和延伸只回技力
      if (!buff.blackboard.find((bb) => bb.key === "sp")?.value) return { kind: "ignored", reason: "不影响站桩输出：阻挡数" };
      // 引擎的每秒回技力只作用于自然回复的技能，收了也不起作用，不能说成算了
      if (String(ctx.charInput.skill.spData.spType) !== "INCREASE_WITH_TIME")
        return { kind: "unsupported", reason: "定时回复技力只在自然回复的技能上算，这个技能不是，没有算进结果" };
    }
    if (Object.hasOwn(CONDITIONAL_VALUE_STRS, valueStr))
      return { kind: "use", assumption: `${relic.name}按${CONDITIONAL_VALUE_STRS[valueStr](buff, relic)}算` };
    if (Object.hasOwn(NOT_ASSUMED_VALUE_STRS, valueStr))
      return { kind: "skip", assumption: `${relic.name}按${NOT_ASSUMED_VALUE_STRS[valueStr](buff)}` };
    if (Object.hasOwn(UNSUPPORTED_VALUE_STRS, valueStr)) return { kind: "unsupported", reason: UNSUPPORTED_VALUE_STRS[valueStr] };
    if (PERMANENT_VALUE_STRS.has(valueStr)) return { kind: "use" };
    if (valueStr in IRRELEVANT_VALUE_STRS) return { kind: "ignored", reason: IRRELEVANT_VALUE_STRS[valueStr] };
    return { kind: "unsupported", reason: `不是常驻数值，引擎还没有实现：${valueStr}` };
  }
  if (!PERMANENT_KEYS.has(buff.key))
    return { kind: "unsupported", reason: `引擎不认识这种效果：${buff.key}（${keys.join("、")}）` };
  const unknown = keys.filter((k) => !PERMANENT_BLACKBOARD_KEYS.has(k) && !IRRELEVANT_BLACKBOARD_KEYS.has(k));
  if (unknown.length) return { kind: "unsupported", reason: `带有引擎不认识的条件或效果：${unknown.join("、")}` };
  if (keys.every((k) => IRRELEVANT_BLACKBOARD_KEYS.has(k)))
    return { kind: "ignored", reason: `不影响站桩输出：${keys.join("、")}` };
  return { kind: "use" };
}

/** 改技力的黑板键 */
const SP_BLACKBOARD_KEYS = new Set(["sp", "sp_recovery_per_sec", "sp_recover_ratio"]);
/** 引擎还不算的技力效果 → 给人看的说法。没登记的只说「有一部分」 */
const SP_EFFECT_TEXT: Record<string, string> = {
  hit_to_add_sp: "造成伤害时回技力",
  "modify_sp[attack_or_damage]": "隔几秒回技力",
  "modify_sp[born]": "初始技力",
};
const affectsSp = (buff: RelicBuff) => buff.blackboard.some((bb) => SP_BLACKBOARD_KEYS.has(bb.key));

/**
 * 同一件里改技力的效果要么都算、要么都不算：只算一半会算反。
 * 厉-神农守把「每秒回」换成「打中就回」，只收前一半，技能就永远放不出来。
 *
 * `verdicts` 和 `relic.buffs` 一一对应。不用管的返回 undefined，否则返回报给用户的理由。
 */
function partialSpReason(relic: Relic, verdicts: Verdict[]): string | undefined {
  const kinds = (kind: Verdict["kind"]) => relic.buffs.filter((buff, i) => affectsSp(buff) && verdicts[i].kind === kind);
  const missing = kinds("unsupported");
  if (missing.length === 0 || kinds("use").length === 0) return undefined;
  const names = missing.map((buff) => SP_EFFECT_TEXT[buff.blackboard.find((bb) => bb.key === "key")?.valueStr ?? ""]).filter(Boolean);
  const what = names.length ? `（${[...new Set(names)].join("、")}）` : "";
  const othersUsed = relic.buffs.some((buff, i) => !affectsSp(buff) && verdicts[i].kind === "use");
  return `这件有一部分效果引擎还不算${what}，只算剩下的会算反，所以${othersUsed ? "和技力有关的都" : "整件"}没有算进去`;
}

export interface FilteredEffects<T> {
  used: T[];
  unsupported: EngineNotice[];
  ignored: EngineNotice[];
}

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
      result.unsupported.push({ scope, id: relic.name, message: "数据里没有可计算的效果，它的作用没有算进结果" });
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
        result.assumptions.push({ scope: "operator", id: `relicAssumption.${relic.name}`, message: verdict.assumption });
      return verdict.kind === "use";
    });
    if (buffs.length) result.used.push({ ...relic, buffs });
  }
  return result;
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
          message: `关卡词条对全体干员的 ${bb.key} 加成没有算进结果`,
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
        message: UNSUPPORTED_RUNE_MESSAGES[rune.key] ?? `关卡词条 ${rune.key}，引擎没有实现`,
      });
    }
  }
  return result;
}
