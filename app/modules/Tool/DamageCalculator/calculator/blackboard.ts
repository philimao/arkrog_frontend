import {
  getByKey,
  getByKeySafe,
  getByKeyAndValueStr,
  registerRelicBlackboard,
  type RelicBlackboardApplyInput,
  type EnemyRelicBlackboardInput,
  type RelicBlackboard,
} from "./impls";
import { NumericLiteralNode } from "./ast";
import {
  inGameRelicNames,
  isBlackboardActiveForChar,
  isBuffInBlacklist,
  isRelicInBlacklist,
  parseDefinedData,
} from "../utils";
import { debugRelic } from "./helper";
import { CHAR_ATTRIBUTE_FINAL_SCALER, TOPIC_CHAR_ATK, TOPIC_ENEMY_DAMAGE_RESISTANCE } from "../topics/shared";
import { isAssignedRelic } from "../relics/assigned-buffs";
import { isActiveAtOperatorHp } from "../relics/operator-hp";
import { supersededBy } from "../relics/same-key";
import type { CharData, RelicBuff } from "~/types/gameData";
import type { CharInput } from "~/stores/damageCalculator/calcTypes";

/** 敌人物理易伤 */
registerRelicBlackboard("enemy_damage_scale[phy]", {
  isActive: () => true,
  apply(input): void {
    const { context, buff, relic } = input;
    const damage_scale = getByKeySafe(buff.blackboard, "damage_scale");
    context.in_game_buff_final_mul.enemy_damage_scale_phy.addChild(
      new NumericLiteralNode(damage_scale.value - 1, relic.name),
    );
  },
});

/** 敌人法术易伤 */
registerRelicBlackboard("enemy_damage_scale[mag]", {
  isActive: () => true,
  apply(input): void {
    const { context, buff, relic } = input;
    const damage_scale = getByKeySafe(buff.blackboard, "damage_scale");
    context.in_game_buff_final_mul.enemy_damage_scale_mag.addChild(
      new NumericLiteralNode(damage_scale.value - 1, relic.name),
    );
  },
});

/** 敌人真实易伤 */
registerRelicBlackboard("enemy_damage_scale[pure]", {
  isActive: () => true,
  apply(input): void {
    const { context, buff, relic } = input;
    const damage_scale = getByKeySafe(buff.blackboard, "damage_scale");
    context.in_game_buff_final_mul.enemy_damage_scale_pure.addChild(
      new NumericLiteralNode(damage_scale.value - 1, relic.name),
    );
  },
});

/** 敌人元素损伤 */
registerRelicBlackboard("enemy_damage_scale[ep]", {
  isActive: () => true,
  apply(input): void {
    const { context, buff, relic } = input;
    const ep_damage_scale = getByKeySafe(buff.blackboard, "ep_damage_scale");
    context.in_game_buff_final_mul.enemy_damage_scale_ep.addChild(
      new NumericLiteralNode(ep_damage_scale.value, relic.name),
    );
  },
});

/** "阿猛"——所有敌方单位受到的元素伤害+100%（与 enemy_damage_scale[ep] 同构，写入原值倍率） */
registerRelicBlackboard("enemy_take_element_damage_up", {
  isActive: () => true,
  apply(input): void {
    const { context, buff, relic } = input;
    const damage_scale = getByKeySafe(buff.blackboard, "damage_scale");
    context.in_game_buff_final_mul.enemy_damage_scale_ep.addChild(
      new NumericLiteralNode(damage_scale.value, relic.name),
    );
  },
});

// rogue_6 的同名藏品换了一个 key，数值相同。
// 冰中火（元素损伤和元素伤害 +75%）用两条 buff 分别写这两种效果，而计算器只有一个元素倍率：
// 它的 enemy_damage_scale[ep] 已经写过一次，这一条再写就会变成 1.75 × 1.75，所以跳过。
/** "阿猛"（rogue_6）——所有敌方单位受到的元素伤害+100%，与 enemy_take_element_damage_up 同口径 */
registerRelicBlackboard("enemy_take_element_damage_up[fix]", {
  isActive: () => true,
  apply({ context, buff, relic }): void {
    const written = relic.buffs.some((b) => getByKey(b.blackboard, "key")?.valueStr === "enemy_damage_scale[ep]");
    if (written) return;
    const damage_scale = getByKeySafe(buff.blackboard, "damage_scale");
    context.in_game_buff_final_mul.enemy_damage_scale_ep.addChild(
      new NumericLiteralNode(damage_scale.value, relic.name),
    );
  },
});

/** 录武官（通宝）——敌人每次受伤法抗-2（最多 50 层）。这是敌方法抗降低，但 buff 无 enemy 标记，
 *  会落到我方通用黑板，故独立注册写入敌人乘区；按满层最佳情况计 magic_resistance × max_stack_cnt。 */
registerRelicBlackboard("rogue_5_enemy_minus_magic_resistance[take_damage]", {
  isActive: () => true,
  apply(input): void {
    const { context, buff, relic } = input;
    const magic_resistance = getByKeySafe(buff.blackboard, "magic_resistance");
    const maxStack = getByKey(buff.blackboard, "max_stack_cnt");
    const value = magic_resistance.value * (maxStack?.value ?? 1);
    context.in_game_buff_add.enemy_magic_resistance.addChild(new NumericLiteralNode(value, relic.name));
  },
});

/** 敌人减伤 */
registerRelicBlackboard("enemy_damage_resistance[inf]", {
  isActive: () => true,
  apply(input): void {
    const { context, buff, relic } = input;
    const damage_resistance = getByKeySafe(buff.blackboard, "damage_resistance");
    // 藏品提供的减伤放在局外取最大值（蛋）
    context.relic_rune_mul.enemy_damage_resistance.addChild(
      new NumericLiteralNode(damage_resistance.value, relic.name),
    );
  },
});

/** 攻击或受击回复技能回复技力 */
registerRelicBlackboard("modify_sp[attack_or_damage]", {
  isActive(input) {
    // 技能类型为攻击或受击回复技能回复技力 TODO 受击回复技力没做
    return input.charInput?.skill.spData.spType === "INCREASE_WHEN_ATTACK";
  },
  apply(input): void {
    const { context, buff, relic } = input;
    const sp = getByKeySafe(buff.blackboard, "sp");
    const interval = getByKeySafe(buff.blackboard, "interval");
    // 保留两位小数
    context.in_game_buff_add.sp_recovery_per_sec.addChild(
      new NumericLiteralNode(Math.round((sp.value / interval.value) * 100) / 100, relic.name),
    );
  },
});

/** 自然回复技力 */
registerRelicBlackboard("modify_sp_recover[normal]", {
  isActive(input) {
    return input.charInput?.skill.spData.spType === "INCREASE_WITH_TIME";
  },
  apply(input): void {
    const { context, buff, relic } = input;
    const sp_recovery_per_sec = getByKeySafe(buff.blackboard, "sp_recovery_per_sec");
    context.in_game_buff_add.sp_recovery_per_sec.addChild(
      new NumericLiteralNode(sp_recovery_per_sec.value, relic.name),
    );
  },
});

/**
 * 职业限定的自然回复技力（与 modify_sp_recover[normal] 同口径，仅多一道职业筛选）
 * 现有数据案例：断杖-凝神(术师, modify_sp_recover[caster])、医者-自医(医疗, modify_sp_recover[medic])、
 * 残弩-战场依存(狙击, modify_sp_recover[sniper])
 */
const makeSpRecoverByProfession = (profession: string): RelicBlackboard => ({
  isActive(input) {
    // 仅对自然回复(随时间)技能生效，与 modify_sp_recover[normal] 一致
    if (input.charInput?.skill.spData.spType !== "INCREASE_WITH_TIME") return false;
    // 无干员数据时不强制筛选（与其它职业类黑板默认放行一致）
    if (input.charData && input.charData.profession.toLowerCase() !== profession) return false;
    return true;
  },
  apply(input): void {
    const { context, buff, relic } = input;
    const sp_recovery_per_sec = getByKeySafe(buff.blackboard, "sp_recovery_per_sec");
    context.in_game_buff_add.sp_recovery_per_sec.addChild(
      new NumericLiteralNode(sp_recovery_per_sec.value, relic.name),
    );
  },
});
/** 断杖-凝神（术师技力恢复+0.4/秒） */
registerRelicBlackboard("modify_sp_recover[caster]", makeSpRecoverByProfession("caster"));
/** 医者-自医（医疗技力恢复+0.3/秒） */
registerRelicBlackboard("modify_sp_recover[medic]", makeSpRecoverByProfession("medic"));
/** 残弩-战场依存（狙击技力恢复+0.5/秒） */
registerRelicBlackboard("modify_sp_recover[sniper]", makeSpRecoverByProfession("sniper"));

/** 国王的新抢 */
registerRelicBlackboard("rogue_2_attack_speed_up[life_point]", {
  isActive: (input) => matchProfession(input), // 默认生效；写了职业的（界园）不给召唤物
  apply(input): void {
    const { context, relic } = input;
    context.in_game_buff_add.attack_speed.addChild(new NumericLiteralNode(50, relic.name));
  },
});

/** 诸王的冠冕（国王套不满 3 件与满 3 件两档，数值读黑板，各主题不同） */
registerRelicBlackboard("rogue_2_atk_up[life_point][king_suit]", {
  // 默认生效。界园的写了 8 个职业：对干员没有区别，但逐帧引擎的召唤物不该吃到
  isActive: (input) => matchProfession(input),
  apply(input): void {
    const { context, relics, relic, buff } = input;
    // 是否存在三件国王套
    const isUp =
      relics.filter((relic) => {
        return relic.buffs.find((buff) =>
          buff.blackboard.find(
            (blackboard) => blackboard.key === "key" && blackboard.valueStr === "rogue_2_relic_mark[king_suit]",
          ),
        );
      }).length > 2;
    const atk = getByKeySafe(
      buff.blackboard,
      isUp ? "rogue_2_atk_up[king_suit][bonus].atk" : "rogue_2_atk_up[king_suit].atk",
    );
    context.in_game_buff_mul.atk.addChild(new NumericLiteralNode(atk.value, relic.name));
  },
});

/** 国王的延伸 */
registerRelicBlackboard("rogue_2_block_cnt[life_point]", {
  isActive: (input) => matchProfession(input), // 默认生效；都写了 8 个职业，不给召唤物
  apply(input): void {
    const { context, buff, relic } = input;
    const sp = getByKeySafe(buff.blackboard, "sp");
    const interval = getByKeySafe(buff.blackboard, "interval");
    context.in_game_buff_add.sp_recovery_per_sec.addChild(
      new NumericLiteralNode(Math.round((sp.value / interval.value) * 100) / 100, relic.name),
    );
  },
});

/** 术师增伤，苦难巫咒 */
registerRelicBlackboard("damage_scale[caster]", {
  isActive(input) {
    return !input.charData || isBlackboardActiveForChar(input.buff, input.charData);
  },
  apply(input): void {
    const { context, buff, relic } = input;
    const damage_scale = getByKeySafe(buff.blackboard, "damage_scale");
    context.global_buff_stack.damage_scale_mag.addChild(new NumericLiteralNode(damage_scale.value, relic.name));
  },
});

// 同一个 key 在 rogue_3 里叫「断杖-和声」，溯源名要用 relic.name，写死会让它在那个主题里被当成未适配。
/** 断杖-波纹、断杖-和声（法术增伤 +12% × 层数，层数填场上术师人数） */
registerRelicBlackboard("rogue_3_relic_book_7", {
  isActive: () => true,
  apply(input): void {
    const { context, buff, relic } = input;
    const damage_scale = getByKeySafe(buff.blackboard, "damage_scale_factor");
    context.global_buff_stack.damage_scale_mag.addChild(
      new NumericLiteralNode(1 + damage_scale.value * relic.layer, relic.name),
    );
  },
});

/** 未叙魔王残片 */
registerRelicBlackboard("modify_fragment_carry_char_attribute[atk]", {
  isActive(input) {
    const { buff } = input;
    const selector_profession = getByKey(buff.blackboard, "selector.profession")?.valueStr;
    // 在没有干员数据时，默认生效 TODO
    if (selector_profession && input.charData) {
      return selector_profession.includes(input.charData.profession.toLowerCase());
    }
    return true;
  },
  apply(input): void {
    const { context, buff, relic } = input;
    const atk = getByKeySafe(buff.blackboard, "atk");
    context.in_game_buff_mul.atk.addChild(new NumericLiteralNode(atk.value * relic.layer, relic.name));
  },
});

/** 生命越高，攻击越高 （古乔治营养原浆） */
registerRelicBlackboard("rogue_2_hp_ratio_to_attr_add[atk]", {
  isActive(input) {
    const { buff } = input;
    if (!isActiveAtOperatorHp(buff, input.relics)) return false;
    const selector_profession = getByKey(buff.blackboard, "selector.profession")?.valueStr;
    if (selector_profession && input.charData) {
      return selector_profession.includes(input.charData.profession.toLowerCase());
    }
    return true;
  },
  apply(input): void {
    const { context, buff, relic } = input;
    const atk = getByKeySafe(buff.blackboard, "max_atk");
    context.in_game_buff_mul.atk.addChild(new NumericLiteralNode(atk.value, relic.name));
  },
});

/**
 * 干员职业是否在 selector.profession 的竖线列表里；没有列表或没有选干员时视为生效。
 * rogue_6 的一部分藏品把职业写成大写，这里不分大小写。
 */
function matchProfession(input: { buff: RelicBuff; charData?: CharData }): boolean {
  const list = (getByKey(input.buff.blackboard, "selector.profession")?.valueStr || "")
    .toLowerCase()
    .split("|")
    .filter((s) => s.trim());
  if (list.length > 0 && input.charData) return list.includes(input.charData.profession.toLowerCase());
  return true;
}

// 「生命越低，加成越高」：与上面的古乔治营养原浆同构，换成 30% 生命（min_hp_ratio）时的满加成。
// 干员现在是满血还是 30% 由界面上的「干员当前生命」决定，见 relics/operator-hp.ts。
/** 紧急活性剂（生命越低攻速越快，按 30% 生命的最佳情况计） */
registerRelicBlackboard("rogue_2_hp_ratio_to_attr_add[attack_speed]", {
  isActive: (input) => matchProfession(input) && isActiveAtOperatorHp(input.buff, input.relics),
  apply({ context, buff, relic }): void {
    const attack_speed = getByKeySafe(buff.blackboard, "min_attack_speed");
    context.in_game_buff_add.attack_speed.addChild(new NumericLiteralNode(attack_speed.value, relic.name));
  },
});

/** 热辣可可（生命越低攻击力越高，按 30% 生命的最佳情况计） */
registerRelicBlackboard("passive_hp_ratio_to_attr_add[atk]", {
  isActive: (input) => matchProfession(input) && isActiveAtOperatorHp(input.buff, input.relics),
  apply({ context, buff, relic }): void {
    const atk = getByKeySafe(buff.blackboard, "min_atk");
    context.in_game_buff_mul.atk.addChild(new NumericLiteralNode(atk.value, relic.name));
  },
});

/** 层数，按解包写的上限（`max_stack_cnt`）封顶；没写上限的不封 */
export function cappedLayer({ buff, relic }: { buff: RelicBuff; relic: { layer: number } }): number {
  const max = getByKey(buff.blackboard, "max_stack_cnt")?.value ?? Infinity;
  return Math.min(Math.max(Number(relic.layer) || 0, 0), max);
}

/** 岩角号 */
registerRelicBlackboard("rogue_3_rangedATKUp", {
  isActive(input) {
    const { buff } = input;
    const selector_profession = getByKey(buff.blackboard, "selector.profession")?.valueStr;
    if (selector_profession && input.charData) {
      return selector_profession.includes(input.charData.profession.toLowerCase());
    }
    return true;
  },
  apply(input): void {
    const { context, buff, relic } = input;
    const atk = getByKeySafe(buff.blackboard, "atk");
    context.in_game_buff_mul.atk.addChild(new NumericLiteralNode(atk.value * relic.layer, relic.name));
  },
});

/** 锈刃-遗世独立 */
registerRelicBlackboard("AtkUp[NoAllyInRange]", {
  isActive(input) {
    const { buff } = input;
    const selector_profession = getByKey(buff.blackboard, "selector.profession")?.valueStr;
    if (selector_profession && input.charData) {
      return selector_profession.includes(input.charData.profession.toLowerCase());
    }
    return true;
  },
  apply(input): void {
    const { context, buff, relic } = input;
    const atk = getByKeySafe(buff.blackboard, "atk");
    context.in_game_buff_mul.atk.addChild(new NumericLiteralNode(atk.value * relic.layer, relic.name));
  },
});

/** 文学的开端 */
registerRelicBlackboard("rogue_4_damage_scale[tag]", {
  isActive(input) {
    const { buff } = input;
    const tag = getByKey(buff.blackboard, "tag")?.valueStr;
    if (tag && input.enemyData) {
      return !!input.enemyData.enemyTags.m_value?.includes(tag);
    }
    return true;
  },
  apply(input): void {
    const { context, buff, relic } = input;
    const damage_scale = getByKeySafe(buff.blackboard, "damage_scale");
    context.global_buff_stack.damage_scale_phy.addChild(new NumericLiteralNode(damage_scale.value, relic.name));
    context.global_buff_stack.damage_scale_mag.addChild(new NumericLiteralNode(damage_scale.value, relic.name));
  },
});

/** 见厉 */
registerRelicBlackboard("damage_scale[filter_tag]", {
  isActive(input) {
    const { buff } = input;
    const tag = getByKey(buff.blackboard, "tag")?.valueStr;
    if (tag && input.enemyData) {
      return !!input.enemyData.enemyTags.m_value?.includes(tag);
    }
    return true;
  },
  apply(input): void {
    const { context, buff, relic } = input;
    const damage_scale = getByKeySafe(buff.blackboard, "damage_scale");
    context.global_buff_stack.damage_scale_phy.addChild(new NumericLiteralNode(damage_scale.value, relic.name));
    context.global_buff_stack.damage_scale_mag.addChild(new NumericLiteralNode(damage_scale.value, relic.name));
  },
});

// ── 条件型增伤/易伤（按"最佳情况恒生效"建模，与 rogue_4_damage_scale[tag]/见厉 同口径：
//    damage_scale 值为倍率，原样写入 global_buff_stack.damage_scale_phy/mag 真乘区）──

/** 赏善郎——我方单位触发闪避或抵挡后，下次攻击造成的伤害+100%（最佳情况：视为常驻） */
registerRelicBlackboard("rogue_5_next_atk_up[evade_or_block]", {
  isActive: () => true,
  apply(input): void {
    const { context, buff, relic } = input;
    const damage_scale = getByKeySafe(buff.blackboard, "damage_scale");
    context.global_buff_stack.damage_scale_phy.addChild(new NumericLiteralNode(damage_scale.value, relic.name));
    context.global_buff_stack.damage_scale_mag.addChild(new NumericLiteralNode(damage_scale.value, relic.name));
  },
});

/** 万星园之辉——敌人进入/解除浮空、失重时 10 秒内受到的伤害+30%（最佳情况：视为常驻；2000 点法伤属额外伤害，待模拟引擎版本再做） */
registerRelicBlackboard("enemy_weak[levitateAndMassLoss]", {
  isActive: () => true,
  apply(input): void {
    const { context, buff, relic } = input;
    const damage_scale = getByKeySafe(buff.blackboard, "damage_scale");
    context.global_buff_stack.damage_scale_phy.addChild(new NumericLiteralNode(damage_scale.value, relic.name));
    context.global_buff_stack.damage_scale_mag.addChild(new NumericLiteralNode(damage_scale.value, relic.name));
  },
});

/** 枣面——对被自身阻挡的敌人造成的伤害+50%（最佳情况：视为常驻；50% 减伤属生存，非 DPS 不计） */
registerRelicBlackboard("damage_scale_magic_physical[when_block]", {
  isActive: () => true,
  apply(input): void {
    const { context, buff, relic } = input;
    const damage_scale = getByKeySafe(buff.blackboard, "damage_scale");
    context.global_buff_stack.damage_scale_phy.addChild(new NumericLiteralNode(damage_scale.value, relic.name));
    context.global_buff_stack.damage_scale_mag.addChild(new NumericLiteralNode(damage_scale.value, relic.name));
  },
});

/** Blaze的电锯——敌人离伤害来源越近受到的伤害越高（最高+100%）。
 *  距离未建模，按最佳情况（最近，+100%）计；此处 damage_scale=1 为增量形式，故倍率=1+value。 */
registerRelicBlackboard("rogue_5_enemy_damage_scale_by_distance", {
  isActive: () => true,
  apply(input): void {
    const { context, buff, relic } = input;
    const damage_scale = getByKeySafe(buff.blackboard, "damage_scale");
    const mul = 1 + damage_scale.value;
    context.global_buff_stack.damage_scale_phy.addChild(new NumericLiteralNode(mul, relic.name));
    context.global_buff_stack.damage_scale_mag.addChild(new NumericLiteralNode(mul, relic.name));
  },
});

/** Blaze的电锯（rogue_6）——与 rogue_5 的同名藏品同构，只是距离参数不同；同样取最近（+100%） */
registerRelicBlackboard("rogue_6_damage_scale_by_distance", {
  isActive: () => true,
  apply({ context, buff, relic }): void {
    const mul = 1 + getByKeySafe(buff.blackboard, "damage_scale").value;
    context.global_buff_stack.damage_scale_phy.addChild(new NumericLiteralNode(mul, relic.name));
    context.global_buff_stack.damage_scale_mag.addChild(new NumericLiteralNode(mul, relic.name));
  },
});

/** 战术背心——我方干员拥有屏障时，造成的伤害提升至 140%（最佳情况：视为一直有屏障） */
registerRelicBlackboard("rogue_6_char_shield_damage_scale", {
  isActive: (input) => matchProfession(input),
  apply({ context, buff, relic }): void {
    const damage_scale = getByKeySafe(buff.blackboard, "damage_scale");
    context.global_buff_stack.damage_scale_phy.addChild(new NumericLiteralNode(damage_scale.value, relic.name));
    context.global_buff_stack.damage_scale_mag.addChild(new NumericLiteralNode(damage_scale.value, relic.name));
  },
});

/** 判断干员的子职业是否在 selector.sub_profession 的竖线列表里；没有列表或没有选干员时视为生效 */
function matchSubProfession(input: { buff: RelicBuff; charData?: CharData }): boolean {
  const list = (getByKey(input.buff.blackboard, "selector.sub_profession")?.valueStr || "")
    .split("|")
    .filter((s) => s.trim());
  if (list.length > 0 && input.charData) return list.includes(input.charData.subProfessionId);
  return true;
}

// 【无畏者】【决战者】【武者】每次击败敌人时，上述职业全体干员永久获得 1% 攻击力、1 攻击速度和 1% 最大生命值
// （最多可获得 99 次）。藏品的「层数」填已经获得的次数，三项都按层数算。
// 走通用黑板时攻击速度不跟层数（那里只认 layer_ 开头的 buff）。
/** 刻勋之手（攻击、生命 +1% × 层数，攻速 +1 × 层数，上限 99 层） */
registerRelicBlackboard("rogue_2_relic_fight_131", {
  isActive: (input) => matchSubProfession(input),
  apply({ context, buff, relic }): void {
    const max = getByKey(buff.blackboard, "max_stack_cnt")?.value ?? 99;
    const stacks = Math.min(Math.max(Number(relic.layer) || 0, 0), max);
    const atk = getByKey(buff.blackboard, "atk");
    const max_hp = getByKey(buff.blackboard, "max_hp");
    const attack_speed = getByKey(buff.blackboard, "attack_speed");
    if (atk) context.in_game_buff_mul.atk.addChild(new NumericLiteralNode(atk.value * stacks, relic.name));
    if (max_hp) context.in_game_buff_mul.max_hp.addChild(new NumericLiteralNode(max_hp.value * stacks, relic.name));
    if (attack_speed) {
      context.relic_rune_add.attack_speed.addChild(
        new NumericLiteralNode(attack_speed.value * stacks, relic.name, { relic, buff }),
      );
    }
  },
});

// 武者、无畏者、术战者对周围四格敌人造成的伤害提升至 200%；拥有折戟-避锋时，击倒敌人后下次再部署时间和部署费用 -50%。
// 前半句是条件型增伤，按 ADR-0007 第 1 条取最佳情况（敌人就在周围四格内）。
// 后半句要有另一件藏品并且击倒敌人才触发，不计；走通用黑板时它反而会被无条件算成再部署 -50%。
/** 诛戮之手（物理、法术增伤 ×2，条件型取最佳情况；不计再部署 -50%） */
registerRelicBlackboard("rogue_6_damage_scale_in_range", {
  isActive: (input) => matchSubProfession(input),
  apply({ context, buff, relic }): void {
    const damage_scale = getByKeySafe(buff.blackboard, "damage_scale");
    context.global_buff_stack.damage_scale_phy.addChild(new NumericLiteralNode(damage_scale.value, relic.name));
    context.global_buff_stack.damage_scale_mag.addChild(new NumericLiteralNode(damage_scale.value, relic.name));
  },
});

/**
 * 久居之手叠了几层。单独带最多 5 层；萨卡兹那件配着锈刃-久居能到 8 层，放宽的上限写在同一件的另一条效果里。
 * 那条效果自己没有数值，逐帧引擎的适配层会先滤掉，所以从全部选中的藏品（`relics`）里找原文
 */
export function residentLayer({ buff, relic, relics }: { buff: RelicBuff; relic: { id: string; layer: number }; relics: { id: string; buffs: RelicBuff[] }[] }): number {
  const pair = relics
    .find(({ id }) => id === relic.id)
    ?.buffs.find(({ blackboard }) => getByKey(blackboard, "key")?.valueStr === "rogue_4_special_hand[pair]")?.blackboard;
  const partner = pair && getByKey(pair, "reliance_relics")?.valueStr;
  const raised = partner && relics.some(({ id }) => id === partner) ? getByKey(pair, "max_stack_cnt_override")?.value : undefined;
  const max = raised ?? getByKey(buff.blackboard, "max_stack_cnt")?.value ?? Infinity;
  return Math.min(Math.max(Number(relic.layer) || 0, 0), max);
}
/** 久居之手 */
registerRelicBlackboard("rogue_4_special_hand[time]", {
  isActive(input) {
    const { buff } = input;
    const sub_profession = (getByKey(buff.blackboard, "selector.sub_profession")?.valueStr || "")
      .split("|")
      .filter((s) => s.trim());
    if (sub_profession.length > 0 && input.charData) {
      return sub_profession.includes(input.charData.subProfessionId);
    }
    return true;
  },
  apply(input): void {
    const { context, buff, relic, relics } = input;
    const atk = getByKeySafe(buff.blackboard, "atk");
    context.in_game_buff_mul.atk.addChild(new NumericLiteralNode(atk.value * residentLayer({ buff, relic, relics }), relic.name));
  },
});

// 界面上的初始层数是满层（stores/damageCalculator/calcUtils/relicUtils.ts 的 fullInitLayerValueStrs），不改层数就是最佳情况 +150%。
/** 轰鸣之手 / 碎靶之手（同键不同子职业；攻击力 +15% × 层数，上限 10 层） */
registerRelicBlackboard("rogue_2_atk_up_on_output_damage[stack]", {
  isActive(input) {
    const { buff } = input;
    const sub_profession = (getByKey(buff.blackboard, "selector.sub_profession")?.valueStr || "")
      .split("|")
      .filter((s) => s.trim());
    if (sub_profession.length > 0 && input.charData) {
      return sub_profession.includes(input.charData.subProfessionId);
    }
    return true;
  },
  apply(input): void {
    const { context, buff, relic } = input;
    const atk = getByKeySafe(buff.blackboard, "atk");
    context.in_game_buff_mul.atk.addChild(new NumericLiteralNode(atk.value * cappedLayer({ buff, relic }), relic.name));
  },
});

// 每叠一层加一次攻速、层数由用户填的藏品。通用黑板的攻速只认 layer_ 开头的 buff，填了层数不起作用。
const attackSpeedPerLayer: RelicBlackboard = {
  isActive: () => true,
  apply({ context, buff, relic }): void {
    const attack_speed = getByKeySafe(buff.blackboard, "attack_speed");
    context.relic_rune_add.attack_speed.addChild(
      new NumericLiteralNode(attack_speed.value * cappedLayer({ buff, relic }), relic.name, { relic, buff }),
    );
  },
};
/** 鸣脊兽（技能未开启时每秒攻速 +1，层数填已经过了几秒，上限 40） */
registerRelicBlackboard("rogue_5_attack_speed_up_not_in_skill", attackSpeedPerLayer);
/** 老磨盘（每次受到伤害攻速 +6，层数填受伤次数，上限 10） */
registerRelicBlackboard("rogue_5_attribute_up_when_take_damage", attackSpeedPerLayer);

// 「周围 4 格每有一名干员」：和岩角号一样，层数填周围有几名别的干员。
/** 不灭的火炬（攻速 +30 × 层数，层数填周围 4 格的干员数） */
registerRelicBlackboard("rogue_3_rangedATKSpeedUp", { ...attackSpeedPerLayer, isActive: (input) => matchProfession(input) });

// 说明里的「位于化境地块上的干员」说的是谁开技能，加成给全场，所以不看当前干员站不站化境地块。
// 走通用黑板会被 `matchesDeclaredPlace` 当成只给站在化境地块上的。
/** 后土残片（化境地块上有人开技能后，全场攻击力 +40%，30 秒） */
registerRelicBlackboard("rogue_5_atk_up_when_skill_start[global]", {
  isActive: (input) => matchProfession(input),
  apply({ context, buff, relic }): void {
    context.in_game_buff_mul.atk.addChild(new NumericLiteralNode(getByKeySafe(buff.blackboard, "atk").value, relic.name));
  },
});

// 只给召唤物。职业写的是 token，通用黑板遇到带召唤物的干员会算到他本人头上。
/** 电弧的掌机（召唤物攻击力、防御 +100 × 层数，层数填场上有几名召唤物，上限 10） */
registerRelicBlackboard("rogue_5_token_attri_up_aura", {
  isActive: ({ charData }) => !charData || (charData.profession as string) === "TOKEN",
  apply({ context, buff, relic }): void {
    const layer = cappedLayer({ buff, relic });
    context.in_game_buff_add.atk.addChild(new NumericLiteralNode(getByKeySafe(buff.blackboard, "atk").value * layer, relic.name));
    context.in_game_buff_add.def.addChild(new NumericLiteralNode(getByKeySafe(buff.blackboard, "def").value * layer, relic.name));
  },
});

// 界园的《归来》、设计师量尺、“法术杀手”是同一个键，一起触发时只有最高的一份起作用（`relics/same-key.ts`）。
/** 闪避后攻击力提高（界园的《归来》、设计师量尺、“法术杀手”，水月、萨米、萨卡兹的《光耀卡西米尔》） */
registerRelicBlackboard("rogue_2_attr_up[evade]", {
  isActive: (input) => matchProfession(input),
  apply({ context, buff, relic, relics }): void {
    if (supersededBy(buff, relic, relics)) return;
    context.in_game_buff_mul.atk.addChild(new NumericLiteralNode(getByKeySafe(buff.blackboard, "atk").value, relic.name));
  },
});

/** 钝爪-新典训（每次开启技能后攻击力 +10% × 层数，上限 6 层；给当前这名先锋） */
registerRelicBlackboard("rogue_6_pioneer_skill", {
  isActive: (input) => matchProfession(input),
  apply({ context, buff, relic }): void {
    const atk = getByKeySafe(buff.blackboard, "atk");
    context.in_game_buff_mul.atk.addChild(new NumericLiteralNode(atk.value * cappedLayer({ buff, relic }), relic.name));
  },
});

// 解包里这条减益挂在被打的目标身上（buff 模板 rogue_6_caster_attack 的 MODIFIER_TARGET），走通用黑板会减成术师自己的法抗。
/** 断杖-新典训（攻击时敌方法抗 -5 × 层数，上限 5 层；给当前这名术师） */
registerRelicBlackboard("rogue_6_caster_attack", {
  isActive: (input) => !!input.enemyData && matchProfession(input),
  apply({ context, buff, relic }): void {
    const magic_resistance = getByKeySafe(buff.blackboard, "magic_resistance");
    context.in_game_buff_add.enemy_magic_resistance.addChild(
      new NumericLiteralNode(magic_resistance.value * cappedLayer({ buff, relic }), relic.name),
    );
  },
});

/** 波纹之手 */
registerRelicBlackboard("rogue_4_caster_hand[pair]", {
  isActive(input) {
    const { buff } = input;
    const reliance_relics = getByKeySafe(buff.blackboard, "reliance_relics");
    const sub_profession = (getByKey(buff.blackboard, "selector.sub_profession")?.valueStr || "")
      .split("|")
      .filter((s) => s.trim());
    const isExist = input.relics.some((r) => r.id === reliance_relics.valueStr);
    // 不存在某藏品时不生效
    if (!isExist) {
      return false;
    }
    if (sub_profession.length > 0 && input.charData) {
      return sub_profession.includes(input.charData.subProfessionId);
    }
    return true;
  },
  apply(input): void {
    const { context, buff, relic } = input;
    const attack_speed = getByKeySafe(buff.blackboard, "attack_speed");
    context.in_game_buff_add.attack_speed.addChild(new NumericLiteralNode(attack_speed.value, relic.name));
  },
});

/** 支柱-援护 */
registerRelicBlackboard("rogue_2_atk_up_in_range", {
  isActive() {
    return true; // 对所有干员生效，忽略职业选择器
  },
  apply(input): void {
    const { context, buff, relic } = input;
    const atk = getByKeySafe(buff.blackboard, "atk");
    context.in_game_buff_mul.atk.addChild(new NumericLiteralNode(atk.value * relic.layer, relic.name));
  },
});

/** 湖中神盾 */
registerRelicBlackboard("rogue_3_increaseMaxHPWhenHavingShield", {
  isActive() {
    return true;
  },
  apply(input): void {
    const { context, buff, relic } = input;
    const max_hp = getByKeySafe(buff.blackboard, "max_hp");
    context.in_game_buff_mul.max_hp.addChild(new NumericLiteralNode(max_hp.value, relic.name));
  },
});

/** 城墙之子 */
registerRelicBlackboard("rogue_4_finalDefense[end_tile]", {
  isActive(input) {
    const { buff } = input;
    return isBlackboardActiveForChar(buff, input.charData);
  },
  apply(input): void {
    const { context, buff, relic } = input;
    const max_hp = getByKeySafe(buff.blackboard, "max_hp");
    context.in_game_buff_mul.max_hp.addChild(new NumericLiteralNode(max_hp.value, relic.name));
  },
});

/** 折戟-裂岩 */
registerRelicBlackboard("rogue_3_relic_book_4", {
  isActive() {
    return true;
  },
  apply(input): void {
    const { context, buff, relic } = input;
    const atk = getByKeySafe(buff.blackboard, "atk");
    context.in_game_buff_mul.atk.addChild(new NumericLiteralNode(atk.value * relic.layer, relic.name));
  },
});

/** 荣耀绶带 */
registerRelicBlackboard("AtkUp[BlockJustOne]", {
  isActive() {
    return true;
  },
  apply(input): void {
    const { context, buff, relic } = input;
    const atk = getByKeySafe(buff.blackboard, "atk");
    context.in_game_buff_mul.atk.addChild(new NumericLiteralNode(atk.value, relic.name));
  },
});

/** 手镯轮——阻挡敌人时攻击力 +50%（算不算由勾选项决定；按解包的层数上限计，目前是 1 层） */
registerRelicBlackboard("rogue_5_get_atk_when_blocked[stack]", {
  isActive: (input) => matchProfession(input),
  apply({ context, buff, relic }): void {
    const each_atk = getByKeySafe(buff.blackboard, "each_atk");
    const maxStack = getByKey(buff.blackboard, "max_stack_cnt")?.value ?? 1;
    context.in_game_buff_mul.atk.addChild(new NumericLiteralNode(each_atk.value * maxStack, relic.name));
  },
});

/** 丝契之谜 */
registerRelicBlackboard("AttackSpeedUp[NoCharInRange]", {
  isActive() {
    return true;
  },
  apply(input): void {
    const { context, buff, relic } = input;
    const attack_speed = getByKeySafe(buff.blackboard, "attack_speed");
    context.in_game_buff_add.attack_speed.addChild(new NumericLiteralNode(attack_speed.value, relic.name));
  },
});

/** 魔王的旗帜 */
registerRelicBlackboard("rogue_4_attack_speed_up[life_point]", {
  isActive(input) {
    const { buff } = input;
    return isBlackboardActiveForChar(buff, input.charData);
  },
  apply(input): void {
    const { context, buff, relic } = input;
    const attack_speed = getByKeySafe(buff.blackboard, "attack_speed");
    context.in_game_buff_add.attack_speed.addChild(new NumericLiteralNode(attack_speed.value, relic.name));
  },
});

/** 敌方防御、法抗按同一条 buff 里的比例降低 */
function applyEnemyDefDown({ context, buff, relic }: RelicBlackboardApplyInput): void {
  const def = getByKeySafe(buff.blackboard, "def");
  const magic_resistance = getByKeySafe(buff.blackboard, "magic_resistance");
  const defValue = Math.sign(def.value) === 1 ? def.value : 1 + def.value;
  context.in_game_buff_final_mul.enemy_def.addChild(new NumericLiteralNode(defValue, relic.name));
  const magicResistanceValue =
    Math.sign(magic_resistance.value) === 1 ? magic_resistance.value : 1 + magic_resistance.value;
  context.in_game_buff_final_mul.enemy_magic_resistance.addChild(
    new NumericLiteralNode(magicResistanceValue, relic.name),
  );
}

// 支柱-枯法给的是「所有辅助干员」，场上有别的辅助就行，所以选了哪名干员都默认敌人在范围内。
// 支柱-新典训给的是指定的一名辅助，按给了当前这名干员算，当前干员不是辅助就吃不到。
/** 支柱-枯法、支柱-新典训（敌方防御、法抗按比例降低） */
registerRelicBlackboard("defdown[support]", {
  isActive: (input) => !isAssignedRelic(input.relic.id) || matchProfession(input),
  apply: applyEnemyDefDown,
});

// 敌人进入失衡状态后 10 秒内防御、法抗 -30%。是对敌人的减益，key 不以 enemy_ 开头，未注册时会减成我方自己的。
// 算不算由界面上的勾选项决定，默认勾上（relics/conditions.ts）；勾上就当敌人一直处于失衡后的 10 秒内。
/** “见衡”（失衡的敌人防御、法抗 -30%） */
registerRelicBlackboard("rogue_5_attri_down[unbalance]", {
  isActive: ({ enemyData }) => !!enemyData && !enemyData.id.startsWith("trap_"),
  apply: applyEnemyDefDown,
});

// 前两个探索区域的战斗中，所有敌人最大生命 -50%。未注册时会被当成我方生命 +50%。
// 这里拿不到界面上选的层数，按关卡 id 判断：普通、紧急作战的 id 里写着区域（ro6_n_1_1、ro6_e_2_3）。
// 事件、灰坑、狭路相逢这类关卡在好几层都会出现，id 看不出是第几层，不计。
/** 襁褓巨龙（前两个探索区域的普通、紧急作战里敌方生命 ×0.5） */
registerRelicBlackboard("rogue_6_start_3", {
  isActive: ({ enemyData, stageData }) =>
    !!enemyData && !enemyData.id.startsWith("trap_") && /^ro6_[ne]_[12]_/.test(stageData?.id ?? ""),
  apply({ context, buff, relic }): void {
    const max_hp = getByKeySafe(buff.blackboard, "max_hp");
    context.in_game_buff_final_mul.enemy_max_hp.addChild(new NumericLiteralNode(max_hp.value, relic.name));
  },
});

// 所有【辅助】干员攻击范围内的敌方单位攻击力 -15%。是对敌人的减益（与支柱-枯法同类），默认敌人在范围内。
// 未注册时会被当成辅助干员自己的攻击力 -15%。
/** 支柱-破兵（敌方攻击力 -15%，写敌方乘区） */
registerRelicBlackboard("atkdown[support]", {
  isActive: ({ enemyData }) => !!enemyData,
  apply({ context, buff, relic }): void {
    const atk = getByKeySafe(buff.blackboard, "atk");
    const value = Math.sign(atk.value) === 1 ? atk.value : 1 + atk.value;
    context.in_game_buff_final_mul.enemy_atk.addChild(new NumericLiteralNode(value, relic.name));
  },
});

// 所有敌方单位的攻击力、防御力、生命 +35%，每进入新的一层额外 +10%，完成紧急作战时 -5%（最低 35%）。
// 解包里每层叠加是 0.05、进层 +2 层、紧急作战 -1 层、上限 6 层。藏品的「层数」填当前叠了几层（默认 0，即 +35%）。
// 未注册时会被当成我方攻防血 +135%。
/** 乌萨斯弯刀（重铸）（敌方攻防血 ×(1.35 + 0.05 × 层数)，层数 0~6） */
registerRelicBlackboard("rogue_1_encore_relic_c01", {
  isActive: ({ enemyData }) => !!enemyData && !enemyData.id.startsWith("trap_"),
  apply({ context, buff, relic }): void {
    const stacks = Math.min(Math.max(Number(relic.layer) || 0, 0), 6);
    const write = (key: "atk" | "def" | "max_hp", node: { addChild: (child: NumericLiteralNode) => unknown }) => {
      const base = getByKey(buff.blackboard, key);
      if (!base) return;
      const extra = getByKey(buff.blackboard, `${key}_extra`)?.value ?? 0;
      node.addChild(new NumericLiteralNode(base.value + extra * stacks, relic.name));
    };
    write("atk", context.in_game_buff_final_mul.enemy_atk);
    write("def", context.in_game_buff_final_mul.enemy_def);
    write("max_hp", context.in_game_buff_final_mul.enemy_max_hp);
  },
});

// 场上每有 1 名【术师】干员，所有敌人的法术抗性 -12。是对敌人的减益；场上术师数无从得知，按 1 名计。
// 未注册时会被当成术师自己的法抗 -12。
/** 断杖-破解（敌方法抗 -12，按场上 1 名术师计） */
registerRelicBlackboard("rogue_2_relic_fight_155", {
  isActive: ({ enemyData }) => !!enemyData,
  apply({ context, buff, relic }): void {
    const magic_resistance = getByKeySafe(buff.blackboard, "magic_resistance");
    context.in_game_buff_add.enemy_magic_resistance.addChild(new NumericLiteralNode(magic_resistance.value, relic.name));
  },
});

// 场上每有一名狙击干员，所有我方单位的攻击速度 +12（最多叠加 8 次）。
// selector.profession 在这里是「按谁计数」而不是「对谁生效」，所以对全体干员生效；藏品的「层数」填场上的狙击干员数。
// 未注册时只有狙击干员自己能吃到。
/** 残弩-连珠（全体攻速 +12 × 层数，层数 = 场上狙击干员数，上限 8） */
registerRelicBlackboard("rogue_3_relic_book_6", {
  isActive: () => true,
  apply({ context, buff, relic }): void {
    const attack_speed = getByKeySafe(buff.blackboard, "attack_speed");
    const max = getByKey(buff.blackboard, "max_valid_stack_cnt")?.value ?? 8;
    const stacks = Math.min(Math.max(Number(relic.layer) || 0, 0), max);
    context.relic_rune_add.attack_speed.addChild(
      new NumericLiteralNode(attack_speed.value * stacks, relic.name, { relic, buff }),
    );
  },
});

registerRelicBlackboard("attr_up_on_trigger[def&mag_resist]", {
  isActive(input) {
    return !input.charData || isBlackboardActiveForChar(input.buff, input.charData);
  },
  apply(input): void {
    const { context, buff, relic } = input;
    const def = getByKeySafe(buff.blackboard, "def");
    const magic_resistance = getByKeySafe(buff.blackboard, "magic_resistance");
    context.in_game_buff_add.def.addChild(new NumericLiteralNode(def.value, relic.name));
    context.in_game_buff_add.magic_resistance.addChild(new NumericLiteralNode(magic_resistance.value, relic.name));
  },
});

registerRelicBlackboard("rune_mul_enemy_max_hp", {
  isActive(input) {
    const { enemyData, buff } = input;
    // 判断是否有敌人选择器
    const selector_enemy = getByKey(buff.blackboard, "selector.enemy")?.valueStr;
    if (selector_enemy && enemyData && !selector_enemy.includes(enemyData.id)) {
      return false;
    }
    return true;
  },
  apply(input): void {
    const { context, buff, relic } = input;
    const max_hp = getByKeySafe(buff.blackboard, "max_hp");
    context.relic_rune_mul.enemy_max_hp.addChild(new NumericLiteralNode(max_hp.value, relic.name));
  },
});

/** 编队中每有一名【伺烛客】属性增加 (岁花,飞驮客运) */
registerRelicBlackboard("rogue_5_character_in_candle_holder_common_buff[stack]", {
  isActive(input) {
    // 只对伺烛客干员生效
    return input.charInput?.candleHolder === true;
  },
  apply(input): void {
    const { context, buff, relic } = input;
    const attack_speed = getByKey(buff.blackboard, "attack_speed");
    const atk = getByKey(buff.blackboard, "atk");
    const def = getByKey(buff.blackboard, "def");
    const max_hp = getByKey(buff.blackboard, "max_hp");

    if (attack_speed) {
      context.relic_rune_add.attack_speed.addChild(
        new NumericLiteralNode(attack_speed.value * relic.layer, relic.name),
      );
    }
    if (atk) {
      context.in_game_buff_mul.atk.addChild(new NumericLiteralNode(atk.value * relic.layer, relic.name));
    }
    if (def) {
      context.in_game_buff_mul.def.addChild(new NumericLiteralNode(def.value * relic.layer, relic.name));
    }
    if (max_hp) {
      context.in_game_buff_mul.max_hp.addChild(new NumericLiteralNode(max_hp.value * relic.layer, relic.name));
    }
  },
});

/** 【伺烛客】属性增加 (岁衡,难闻的止血剂,未知仪器) */
registerRelicBlackboard("rogue_5_character_in_candle_holder_common_buff", {
  isActive(input) {
    // 只对伺烛客干员生效
    return input.charInput?.candleHolder === true;
  },
  apply(input): void {
    const { context, buff, relic } = input;
    const attack_speed = getByKey(buff.blackboard, "attack_speed");
    const atk = getByKey(buff.blackboard, "atk");
    const def = getByKey(buff.blackboard, "def");
    const max_hp = getByKey(buff.blackboard, "max_hp");
    if (attack_speed) {
      context.in_game_buff_add.attack_speed.addChild(
        new NumericLiteralNode(attack_speed.value * relic.layer, relic.name),
      );
    }
    if (atk) {
      context.in_game_buff_mul.atk.addChild(new NumericLiteralNode(atk.value * relic.layer, relic.name));
    }
    if (def) {
      context.in_game_buff_mul.def.addChild(new NumericLiteralNode(def.value * relic.layer, relic.name));
    }
    if (max_hp) {
      context.in_game_buff_mul.max_hp.addChild(new NumericLiteralNode(max_hp.value * relic.layer, relic.name));
    }
  },
});

// 与“居民”作战时，敌人生命 -40%。key 不以 enemy_ 开头，未注册时会被当成我方生命 +60%。
// 黑板里没有写关卡条件；同一件藏品的 layer_pass_stage 列出了哪些关卡算「与“居民”作战」，按它判断。
/** 厄运火杆（“居民”据点关卡里敌方生命 ×0.6） */
registerRelicBlackboard("rogue_6_enemy_hp_savage", {
  isActive({ relic, enemyData, stageData }) {
    if (!enemyData || enemyData.id.startsWith("trap_") || !stageData) return false;
    const passStage = relic.buffs.find((b) => b.key === "layer_pass_stage");
    const stageIds = passStage && getByKey(passStage.blackboard, "stage_ids")?.valueStr;
    return !!stageIds?.split(",").includes(stageData.id);
  },
  apply({ context, buff, relic }): void {
    const max_hp = getByKeySafe(buff.blackboard, "max_hp");
    context.in_game_buff_final_mul.enemy_max_hp.addChild(new NumericLiteralNode(max_hp.value, relic.name));
  },
});

// 医疗干员攻击范围内的地面干员阻挡数 +1，可叠加。selector.profession 写的是「谁的范围」，不是「对谁生效」；
// 走通用黑板会加到医疗干员自己身上。
/** 医者-地缘策略（地面干员阻挡数 +1 × 层数，层数填罩住该干员的医疗人数） */
registerRelicBlackboard("rogue_6_medic_book_2", {
  isActive: ({ charData }) => !charData || charData.position === "MELEE",
  apply({ context, buff, relic }): void {
    const block_cnt = getByKeySafe(buff.blackboard, "block_cnt");
    context.in_game_buff_add.block_cnt.addChild(new NumericLiteralNode(block_cnt.value * relic.layer, relic.name));
  },
});

/** 契心聆铃 - 再部署时间减少 */
registerRelicBlackboard("rogue_5_character_in_candle_holder_buff[respawn_time]", {
  isActive(input) {
    // 只对伺烛客干员生效
    return input.charInput?.candleHolder === true;
  },
  apply(input): void {
    const { context, buff, relic } = input;
    const respawn_time_addition = getByKey(buff.blackboard, "respawn_time_addition");
    if (respawn_time_addition) {
      context.relic_rune_mul.respawn_time.addChild(
        new NumericLiteralNode(respawn_time_addition.value * relic.layer, relic.name),
      );
    }
  },
});

/** 画人间 - 岁兽残识 */
registerRelicBlackboard("rogue_5_character_sp_zone_attri_up", {
  isActive(input) {
    return !!input.stageData?.id.includes("ro5_sv");
  },
  apply(input): void {
    const { context, buff, relic } = input;
    const attack_speed = getByKeySafe(buff.blackboard, "attack_speed");
    context.relic_rune_add.attack_speed.addChild(new NumericLiteralNode(attack_speed.value, relic.name));
  },
});

// 和“倾斜沙丘”一样，减的攻击力和天赋、藏品的局内百分比相加，不是最后另乘。
/** 厉-无皎之昧 - 投出时，战斗中刮起随机方向的沙尘暴，位于沙尘暴中的我方单位攻击力降低60％。所有我方单位攻击速度 */
registerRelicBlackboard("env_001_storm", {
  isActive() {
    return true;
  },
  apply(input): void {
    const { context, buff, relic } = input;
    const atk = getByKeySafe(buff.blackboard, "atk");
    context.in_game_buff_mul.atk.addChild(new NumericLiteralNode(atk.value, relic.name));
  },
});

// sequence_select：0 是最右一列，1 是最左一列。苦寒、匪风等 8 件「衡」只给一侧，用户勾了「在化境地块上」就当站对了列。
// 花-驰道长两侧都给，解包里左右各写一份、数值相同；一名干员只站得了一列，所以只取右侧那份，两份都算会变成 +60%、+60。界园 179 个关卡文件里只有 8 个的化境地块只有一列（两侧是同一列），那时叠不叠没有查到，照说明按一份算。
// 站位（是否在化境地块上）、乘区、层数都和通用黑板一样，所以转给它处理。
/** 最左、最右一列化境地块上的干员加成（苦寒、匪风、霖雨、霹雳、旱热、虹霓、雾凇、霜雪、花-驰道长；左右都给的只算一侧） */
registerRelicBlackboard("rogue_5_left_or_right_most_tile_col[attri_up]", {
  isActive(input) {
    const side = (buff: RelicBuff) => getByKey(buff.blackboard, "sequence_select")?.value;
    const duplicated = side(input.buff) === 1 && input.relic.buffs.some((buff) => side(buff) === 0);
    return !duplicated && commonCharRelicBlackboard.isActive(input);
  },
  apply: (input) => commonCharRelicBlackboard.apply(input),
});

/** 奔兽战车 - 部署费用上限+30，部署费用达到99以及以上时，所有干员局内生命+50%，阻挡数+1 */
registerRelicBlackboard("attri_up_filter_level_cost", {
  isActive(input) {
    const { buff, relics } = input;
    const costThreshold = getByKey(buff.blackboard, "cost");

    // 计算费用条件
    if (costThreshold) {
      let maxCostBonus = 99;
      for (const relic of relics) {
        for (const relicBuff of relic.buffs) {
          if (relicBuff.key === "level_max_cost_add") {
            const maxCost = getByKey(relicBuff.blackboard, "max_cost");
            if (maxCost) {
              maxCostBonus += maxCost.value;
            }
          }
        }
      }

      return maxCostBonus >= costThreshold.value;
    }

    return true;
  },
  apply(input): void {
    const { context, buff, relic } = input;
    const max_hp = getByKey(buff.blackboard, "max_hp");
    const block_cnt = getByKey(buff.blackboard, "block_cnt");

    // 生命值 - 局内乘算
    if (max_hp) {
      context.in_game_buff_mul.max_hp.addChild(new NumericLiteralNode(max_hp.value, relic.name));
    }
    // 阻挡数 - 局内加算
    if (block_cnt) {
      context.in_game_buff_add.block_cnt.addChild(new NumericLiteralNode(block_cnt.value, relic.name));
    }
  },
});

// 主题机制给敌人的局内减伤（rogue_1 N14 / rogue_2 N18「登场后 20 秒内受到的物理、法术伤害 -50%」）。
// 与年代印痕同一个乘区（局内减伤，多个来源按 1 - Π(1 - x) 合并）；可用 selector.enemy_level_type 限定级别。
// key 与 topics/shared.ts 的 TOPIC_ENEMY_DAMAGE_RESISTANCE 是同一个字符串（文件末尾有断言）；这里写字面量是为了让
// docs:gen 能把它收进清单。
/** 主题机制：敌人局内减伤（可按敌人级别限定） */
registerRelicBlackboard("topic_enemy_damage_resistance", {
  isActive({ buff, enemyData }) {
    if (!enemyData || enemyData.id.startsWith("trap_")) return false;
    const levelType = getByKey(buff.blackboard, "selector.enemy_level_type")?.valueStr;
    return !levelType || parseDefinedData(enemyData.levelType) === levelType;
  },
  apply({ context, buff, relic }) {
    const damage_resistance = getByKeySafe(buff.blackboard, "damage_resistance");
    context.in_game_buff_final_mul.enemy_damage_resistance.addChild(
      new NumericLiteralNode(damage_resistance.value, relic.name),
    );
  },
});

// 主题机制在战斗里给干员加减的攻击力（黑流树海“倾斜沙丘”的 -20%～-50%）。value 是增量，和天赋、技能的百分比在同一个括号里相加，
// 不是局外藏品那一个括号。没有 key 的手写条目走通用黑板，会落进局外，所以单独登记。
/** 主题机制：干员局内攻击力（“倾斜沙丘”） */
registerRelicBlackboard("topic_char_atk", {
  isActive: () => true,
  apply({ context, buff, relic }) {
    context.in_game_buff_mul.atk.addChild(new NumericLiteralNode(getByKeySafe(buff.blackboard, "atk").value, relic.name));
  },
});

// 对干员攻击力的最终乘算（解包键 char_attribute_final_scaler，如水月排异反应「血肉畸变」的攻击力 -50%）。
// value 是倍率（0.5 = ×0.5），写入最终乘算区。同一条 buff 里的生命、防御、费用、再部署没有对应的乘区，不处理。
/** 主题机制：干员攻击力最终乘算（血肉畸变等） */
registerRelicBlackboard("char_attribute_final_scaler", {
  isActive: () => true,
  apply({ context, buff, relic }) {
    const atk = getByKey(buff.blackboard, "atk");
    if (atk) context.in_game_buff_final_mul.atk.addChild(new NumericLiteralNode(atk.value - 1, relic.name));
  },
});

/** 通用敌人藏品黑板 */
export const commonEnemyRelicBlackboard = {
  isActive({ buff, enemyData, relic, stageData }: EnemyRelicBlackboardInput) {
    if (debugRelic) console.groupCollapsed("buff", buff.key, buff.blackboard);
    /** 同时对敌我生效的藏品不应该在此处理，敌人不存在时默认不生效 */
    if (debugRelic) console.log("敌人数据", enemyData);
    if (!enemyData) return false;
    /** 黑名单藏品不生效 */
    if (debugRelic) console.log("是否位于黑名单中", isRelicInBlacklist(relic.name), isBuffInBlacklist(buff));
    if (isRelicInBlacklist(relic.name) || isBuffInBlacklist(buff)) return false;
    /** buff.key为enemy开头，且敌人为trap类时，不生效 */
    if (buff.key.startsWith("enemy") && enemyData.id.startsWith("trap_")) return false;
    /** 敌人ID选择器 */
    const selector_enemy = getByKey(buff.blackboard, "selector.enemy")?.valueStr;
    if (debugRelic)
      console.log("敌人ID选择器", selector_enemy, selector_enemy && !selector_enemy.includes(enemyData.id));
    if (selector_enemy && !selector_enemy.includes(enemyData.id)) return false;
    /** trap类敌人ID选择器 */
    const selector_char =
      getByKey(buff.blackboard, "selector.char")?.valueStr || getByKey(buff.blackboard, "char")?.valueStr;
    if (debugRelic) console.log("陷阱ID选择器", selector_char, selector_char && !selector_char.includes(enemyData.id));
    if (selector_char && !selector_char.includes(enemyData.id)) return false;
    /** 敌人等级选择器 */
    const selector_enemy_level_type = getByKey(buff.blackboard, "selector.enemy_level_type")?.valueStr;
    if (debugRelic)
      console.log(
        "敌人等级选择器",
        selector_enemy_level_type,
        parseDefinedData(enemyData?.levelType),
      );
    // 可以用竖线列出多个级别（南武盛景的 NORMAL|ELITE|BOSS）
    if (
      selector_enemy_level_type &&
      !selector_enemy_level_type.split("|").includes(parseDefinedData(enemyData?.levelType) ?? "")
    ) {
      return false;
    }
    /** 领袖选择器（维多利亚王冠：领袖单位额外的加成） */
    const selector_boss_option = getByKey(buff.blackboard, "selector.boss_option")?.valueStr;
    if (selector_boss_option === "boss" && parseDefinedData(enemyData?.levelType) !== "BOSS") {
      return false;
    }
    /**
     * 带条件的全局 buff（维多利亚王冠（重铸）：编队职业未满 8 种 / 满 8 种各一组数值，二选一）。
     * 计算器不知道编队，按「未满 8 种」计，只取 compare = LT 的那一组，否则两组会同时乘上去。
     */
    if (
      buff.key === "global_buff_with_condition" &&
      getByKey(buff.blackboard, "profession") &&
      getByKey(buff.blackboard, "compare")?.valueStr === "GE"
    ) {
      return false;
    }
    /** 敌人TAG选择器 */
    const tag = getByKey(buff.blackboard, "tag")?.valueStr;
    if (debugRelic)
      console.log(
        "敌人TAG选择器",
        tag,
        parseDefinedData(enemyData.enemyTags),
        tag && !parseDefinedData(enemyData.enemyTags)?.includes(tag),
      );
    if (tag && !parseDefinedData(enemyData.enemyTags)?.includes(tag)) {
      return false;
    }
    /** 关卡类型选择器 */
    const validator_roguelike_event_type = getByKey(buff.blackboard, "validator.roguelike_event_type")?.valueStr as
      | "BATTLE_BOSS"
      | "DUEL";
    if (debugRelic) console.log("关卡类型选择器", validator_roguelike_event_type);
    if (
      (validator_roguelike_event_type === "BATTLE_BOSS" && !stageData?.isBoss) ||
      (validator_roguelike_event_type === "DUEL" && !stageData?.id.includes("duel"))
    ) {
      return false;
    }
    /** 界园肉鸽中，检测是否为岁兽残识作战 */
    const validator_roguelike_sky_zone_event_type = getByKey(buff.blackboard, "validator.roguelike_sky_zone_event_type")
      ?.valueStr as "BATTLE" | "BATTLE_HARD";
    if (debugRelic)
      console.log("岁兽残识选择器", validator_roguelike_sky_zone_event_type, stageData?.id.includes("ro5_sv"));
    if (
      validator_roguelike_sky_zone_event_type &&
      (validator_roguelike_sky_zone_event_type === "BATTLE_HARD" || !stageData || !stageData.id.includes("ro5_sv"))
    ) {
      return false;
    }
    if (debugRelic) console.log("*** buff生效 ***");
    if (debugRelic) console.groupEnd();
    return true;
  },
  apply({ relic, context, buff }: RelicBlackboardApplyInput): void {
    let is_invalid = true;
    /** 敌人攻击力改变 */
    const atk = getByKey(buff.blackboard, "atk");
    if (atk) {
      const value = Math.sign(atk.value) === 1 ? atk.value : 1 + atk.value;
      context.in_game_buff_final_mul.enemy_atk.addChild(new NumericLiteralNode(value, relic.name));
      is_invalid = false;
    }
    /** 敌人最大生命值改变 */
    const max_hp = getByKey(buff.blackboard, "max_hp");
    if (max_hp) {
      const maxHpValue = Math.sign(max_hp.value) === 1 ? max_hp.value : 1 + max_hp.value;
      context.in_game_buff_final_mul.enemy_max_hp.addChild(new NumericLiteralNode(maxHpValue, relic.name));
      is_invalid = false;
    }
    const moveSpeed = getByKey(buff.blackboard, "move_speed");
    if (moveSpeed) {
      const value = moveSpeed.value > 0 ? moveSpeed.value : 1 + moveSpeed.value;
      context.in_game_buff_final_mul.enemy_move_speed.addChild(new NumericLiteralNode(value, relic.name));
      is_invalid = false;
    }
    // 雕刀不确定是什么乘区
    /** 敌人防御力改变 */
    const def = getByKey(buff.blackboard, "def");
    if (def) {
      const defValue = Math.sign(def.value) === 1 ? def.value : 1 + def.value;
      context.in_game_buff_final_mul.enemy_def.addChild(new NumericLiteralNode(defValue, relic.name));
      is_invalid = false;
    }
    /** 敌人法术抗性改变 */
    const magic_resistance = getByKey(buff.blackboard, "magic_resistance");
    if (magic_resistance) {
      const value = magic_resistance.value;
      context.in_game_buff_add.enemy_magic_resistance.addChild(new NumericLiteralNode(value, relic.name));
      is_invalid = false;
    }
    /** 敌人攻击速度改变 */
    const attack_speed = getByKey(buff.blackboard, "attack_speed");
    if (attack_speed) {
      const value = attack_speed.value;
      context.in_game_buff_add.enemy_attack_speed.addChild(new NumericLiteralNode(value, relic.name));
      is_invalid = false;
    }
    if (is_invalid) {
      context.invalidRelics.push(relic);
    }
  },
};

/** 只给伺烛客的、只给站在化境地块上的干员的，对不对得上页面上的两个开关。和这两样无关的恒为 true */
export function matchesDeclaredPlace(buff: RelicBuff, relic: { usage?: string }, charInput?: CharInput): boolean {
  const forCandleHolder = buff.blackboard.some((item) => item.valueStr?.includes("rogue_5_character_in_candle_holder"));
  if (forCandleHolder && !charInput?.candleHolder) return false;
  return !relic.usage?.includes("化境地块") || !!charInput?.dygmnyTile;
}

/** 通用干员藏品黑板 */
export const commonCharRelicBlackboard: RelicBlackboard = {
  isActive({ buff, stageData, charData, charInput, relic }) {
    try {
      if (debugRelic) console.groupCollapsed("buff", buff.key, buff.blackboard);
      // 判断藏品是否可以生效
      const isActive =
        !isRelicInBlacklist(relic.name) && !isBuffInBlacklist(buff) && isBlackboardActiveForChar(buff, charData);
      if (debugRelic)
        console.log(
          "对该干员生效状态",
          !isRelicInBlacklist(relic.name),
          !isBuffInBlacklist(buff),
          isBlackboardActiveForChar(buff, charData),
        );
      if (!isActive) throw new Error();

      /** 关卡类型选择器 */
      const validator_roguelike_event_type = getByKey(buff.blackboard, "validator.roguelike_event_type")?.valueStr as
        | "BATTLE_BOSS"
        | "DUEL";
      if (debugRelic)
        console.log(
          "关卡类型",
          validator_roguelike_event_type,
          (validator_roguelike_event_type === "BATTLE_BOSS" && !stageData?.isBoss) ||
            (validator_roguelike_event_type === "DUEL" && !stageData?.id.includes("duel")),
        );
      if (
        (validator_roguelike_event_type === "BATTLE_BOSS" && !stageData?.isBoss) ||
        (validator_roguelike_event_type === "DUEL" && !stageData?.id.includes("duel"))
      ) {
        throw new Error();
      }

      /** 伺烛客、化境地块选择器 */
      if (debugRelic) console.log("伺烛客、化境地块选择器", charInput?.candleHolder, charInput?.dygmnyTile);
      if (!matchesDeclaredPlace(buff, relic, charInput)) {
        throw new Error();
      }
      if (debugRelic) console.log("*** buff生效 ***");
    } catch {
      console.log("*** buff不生效 ***");
      return false;
    } finally {
      if (debugRelic) console.groupEnd();
    }
    return true;
  },
  apply({ relic, context, buff }) {
    let is_invalid = true;
    const max_hp = getByKey(buff.blackboard, "max_hp");
    const atk = getByKey(buff.blackboard, "atk");
    const def = getByKey(buff.blackboard, "def");
    const attack_speed = getByKey(buff.blackboard, "attack_speed");
    const respawn_time = getByKey(buff.blackboard, "respawn_time");
    const multiplier_atk = getByKey(buff.blackboard, "multiplier@atk");
    const multiplier_max_hp = getByKey(buff.blackboard, "multiplier@max_hp");
    const multiplier_def = getByKey(buff.blackboard, "multiplier@def");
    const multiplier_cost = getByKey(buff.blackboard, "multiplier@cost");
    const multiplier_magic_resistance = getByKey(buff.blackboard, "multiplier@magic_resistance");
    const multiplier_block_cnt = getByKey(buff.blackboard, "multiplier@block_cnt");
    const cost = getByKey(buff.blackboard, "cost");
    const magic_resistance = getByKey(buff.blackboard, "magic_resistance");
    const block_cnt = getByKey(buff.blackboard, "block_cnt");
    const evade_physical =
      getByKeyAndValueStr(buff.blackboard, "prob", "evade[physical]") ||
      getByKeyAndValueStr(buff.blackboard, "prob", "evade[non_pure]");
    const evade_magical =
      getByKeyAndValueStr(buff.blackboard, "prob", "evade[magical]") ||
      getByKeyAndValueStr(buff.blackboard, "prob", "evade[non_pure]");

    // if (relic.name === "关卡加成") console.log(buff.key, buff.blackboard);

    // 是否加算
    const is_add = buff.key.includes("_attribute_add");
    // 是否平值加（而非百分比）：char_attribute_add 明示，或自定义键（global_buff_normal/char_ability_new_at_root
    // 等）携带的大数值——atk/def/max_hp 的百分比量级 ≤ ~2，平值量级 ≥ 100，用 |v|≥10 兜底区分。
    // 否则平值（如电弧的掌机 atk/def=100）会被当百分比写进乘算区 ≈ ×100 (+10000%)。
    const isFlat = (v: number) => is_add || Math.abs(v) >= 10;

    // /** 如果buff不含层数效果，忽视用户填写的层数 */
    // const layer = relicHasLayer(relic) ? relic.layer : 1;

    /**
     * layer_ 开头的 buff 受层数影响；char_squad 开头的（老蒲扇、各「协议」）按编队里符合条件的人数加，层数填的就是人数。
     * 其余固定 1 层：同一件藏品可以既有不随层数的基础值、又有每层的加成（家常小炒是 20% + 10% × 层数）。
     */
    const layer = ["layer_", "char_squad"].some((prefix) => buff.key.startsWith(prefix)) ? relic.layer : 1;

    // 是否局内
    const inGame = inGameRelicNames.includes(relic.name) || ["buff", "ability"].some((kw) => buff.key.includes(kw));

    /** 最大生命值 */
    if (max_hp) {
      if (inGame) {
        context.in_game_buff_mul.max_hp.addChild(new NumericLiteralNode(max_hp.value * relic.layer, relic.name));
      } else {
        context.relic_rune_mul.max_hp.addChild(
          new NumericLiteralNode(max_hp.value * layer, relic.name, { relic, buff }),
        );
      }
      is_invalid = false;
    }
    /** 攻击力（平值加写加算区，百分比写乘算区；局内/局外各自分流） */
    if (atk) {
      if (inGame) {
        if (isFlat(atk.value)) {
          context.in_game_buff_add.atk.addChild(new NumericLiteralNode(atk.value * relic.layer, relic.name));
        } else {
          context.in_game_buff_mul.atk.addChild(new NumericLiteralNode(atk.value * relic.layer, relic.name));
        }
      } else if (isFlat(atk.value)) {
        context.relic_rune_add.atk.addChild(new NumericLiteralNode(atk.value * layer, relic.name, { relic, buff }));
      } else {
        context.relic_rune_mul.atk.addChild(new NumericLiteralNode(atk.value * layer, relic.name, { relic, buff }));
      }
      is_invalid = false;
    }
    /** 防御力 */
    // if (def) {
    //   const node = new NumericLiteralNode(def.value * layer, relic.name, { relic, buff });
    //   if (is_add) {
    //     context.relic_rune_add.def.addChild(node);
    //   } else {
    //     context.relic_rune_mul.def.addChild(node);
    //   }
    //   is_invalid = false;
    // }
    if (def) {
      if (inGame) {
        if (isFlat(def.value)) {
          context.in_game_buff_add.def.addChild(new NumericLiteralNode(def.value * relic.layer, relic.name));
        } else {
          context.in_game_buff_mul.def.addChild(new NumericLiteralNode(def.value * relic.layer, relic.name));
        }
      } else {
        const node = new NumericLiteralNode(def.value * layer, relic.name, { relic, buff });
        if (isFlat(def.value)) {
          context.relic_rune_add.def.addChild(node);
        } else {
          context.relic_rune_mul.def.addChild(node);
        }
      }
      is_invalid = false;
    }
    /** 攻击速度 */
    if (attack_speed) {
      context.relic_rune_add.attack_speed.addChild(
        new NumericLiteralNode(attack_speed.value * layer, relic.name, { relic, buff }),
      );
      is_invalid = false;
    }
    /** 攻击力 multiplier@atk 来源(几丁质刺刃/佣兵的饰物/生还者合约) */
    if (multiplier_atk) {
      context.relic_rune_mul.atk.addChild(
        new NumericLiteralNode(multiplier_atk.value * layer, relic.name, { relic, buff }),
      );
      is_invalid = false;
    }
    /** 最大生命值 multiplier@max_hp 来源(几丁质刺刃/佣兵的饰物/生还者合约) */
    if (multiplier_max_hp) {
      context.relic_rune_mul.max_hp.addChild(
        new NumericLiteralNode(multiplier_max_hp.value * relic.layer, relic.name, { relic, buff }),
      );
      is_invalid = false;
    }
    /** 防御力 multiplier@def 来源(几丁质刺刃/佣兵的饰物/生还者合约) */
    if (multiplier_def) {
      context.relic_rune_mul.def.addChild(
        new NumericLiteralNode(multiplier_def.value * relic.layer, relic.name, { relic, buff }),
      );
      is_invalid = false;
    }
    if (magic_resistance) {
      context.relic_rune_add.magic_resistance.addChild(
        new NumericLiteralNode(magic_resistance.value * relic.layer, relic.name, { relic, buff }),
      );
      is_invalid = false;
    }
    /** 再部署时间 */
    if (respawn_time) {
      // char_attribute_final_scaler 的正数是倍率（祭日之契 1.5 = +50%），负数是增量（垂降劫掠装置 -0.5）；乘区按增量相加
      const isScaler = buff.key === "char_attribute_final_scaler" && respawn_time.value > 0;
      const value = isScaler ? respawn_time.value - 1 : respawn_time.value;
      context.relic_rune_mul.respawn_time.addChild(
        new NumericLiteralNode(value, relic.name, { relic, buff }),
      );
      is_invalid = false;
    }
    /** 费用，需要与关卡整体费用效果区分 */
    if (cost && buff.key === "char_attribute_add") {
      context.relic_rune_add.cost.addChild(new NumericLiteralNode(cost.value, relic.name, { relic, buff }));
      is_invalid = false;
    }
    /** 费用（局外百分比） */
    if (multiplier_cost) {
      context.relic_rune_mul.cost.addChild(new NumericLiteralNode(multiplier_cost.value, relic.name, { relic, buff }));
      is_invalid = false;
    }
    /** 法术抗性、阻挡数（局外百分比），只有凝冰砥石 */
    if (multiplier_magic_resistance) {
      context.relic_rune_mul.magic_resistance.addChild(
        new NumericLiteralNode(multiplier_magic_resistance.value, relic.name, { relic, buff }),
      );
      is_invalid = false;
    }
    if (multiplier_block_cnt) {
      context.relic_rune_mul.block_cnt.addChild(
        new NumericLiteralNode(multiplier_block_cnt.value, relic.name, { relic, buff }),
      );
      is_invalid = false;
    }
    /** 阻挡数 */
    if (block_cnt) {
      context.in_game_buff_add.block_cnt.addChild(new NumericLiteralNode(block_cnt.value, relic.name, { relic, buff }));
      is_invalid = false;
    }
    /** 物理闪避率 */
    if (evade_physical) {
      context.in_game_buff_final_mul.evade_physical.addChild(
        new NumericLiteralNode(evade_physical.value, relic.name, { relic, buff }),
      );
      is_invalid = false;
    }
    /** 法术闪避率 */
    if (evade_magical) {
      context.in_game_buff_final_mul.evade_magical.addChild(
        new NumericLiteralNode(evade_magical.value, relic.name, { relic, buff }),
      );
      is_invalid = false;
    }
    if (is_invalid) {
      context.invalidRelics.push(relic);
    }
  },
};

// 主题机制的三个黑板 key 在 topics/shared.ts 里有常量（主题配置用它们写 buff），这里注册时用的是字面量。
// 两边不一致会让主题机制静默失效，所以加载时直接比对。
if (
  TOPIC_ENEMY_DAMAGE_RESISTANCE !== "topic_enemy_damage_resistance" ||
  TOPIC_CHAR_ATK !== "topic_char_atk" ||
  CHAR_ATTRIBUTE_FINAL_SCALER !== "char_attribute_final_scaler"
) {
  throw new Error("主题机制黑板 key 与 topics/shared.ts 的常量不一致");
}
