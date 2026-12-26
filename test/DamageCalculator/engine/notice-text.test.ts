/**
 * 结果区「未计入」里的字（`engine-client/adapter/effects.ts` 给的理由）：不带内部键名，和伤害无关的不报。
 * `data/relic-effects.json` 是能选的藏品、通宝里每一种效果取一件的原文，由 `relic-effects.report.test.ts` 生成。
 */
import { beforeAll, describe, expect, test } from "vitest";
import type { RelicBuff } from "~/types/gameData";
import effects from "../data/relic-effects.json";
import panelEffects from "../data/panel-effects.json";
import routing from "../data/relic-routing.json";
import { createCalculator, loadSample, type Calculator } from "./harness";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any; // 夹具是外部 JSON

// 几个计算器模块互相引用，要先从入口进
await import("~/modules/Tool/DamageCalculator/calculator");
const { classifyBuff, filterRelics, filterStageRunes, UNKNOWN_EFFECT } = await import("~/modules/Tool/DamageCalculator/engine-client/adapter/effects");
const { trimReason } = await import("~/modules/Tool/DamageCalculator/OperatorSection/result-notices");
const { normalizeRelic } = await import("~/stores/damageCalculator/calcUtils/relicUtils");

interface Item { id: string; name: string; buffs: RelicBuff[] }
const EFFECTS = effects as unknown as Record<string, { id: string; name: string; usage: string; buff: RelicBuff }>;

/** 键名的样子：`rogue_3_relic_book_7`、`modify_sp[born]`、`multiplier@atk`、`scale`。藏品名里的英文（“阿猛”没有，Blaze 有）不在理由里 */
const KEY_NAME = /[A-Za-z]+[_@.[][A-Za-z[\]]+|\[[^\]]*\]|[a-z]{3,}/;

let calculator: Calculator;
let ctx: Any;
beforeAll(async () => {
  calculator = await createCalculator();
  await calculator.prepare(loadSample("银灰三技能打高普尼克"));
  const state = calculator.state() as Any;
  ctx = { ...state, charInput: { ...state.charInput, candleHolder: true, dygmnyTile: true } };
}, 60_000);

/** 去掉职业、站位、敌人、关卡的限制，好让每一条都轮得到；能填层数的填 1，勾选项勾上 */
const open = ({ id, name, buffs, ...rest }: Item & { usage?: string }): Any => ({
  usage: "", layer: 1, userActive: true, conditionOn: true, ...rest, id, name,
  buffs: buffs.map((buff) => ({ ...buff, blackboard: buff.blackboard.filter(({ key }) => !/^(selector|validator)\./.test(key)) })),
});
const filter = (scope: "relic" | "topic", item: Any) => filterRelics(scope, [item], { ...ctx, relics: [item] });
const messagesOf = (scope: "relic" | "topic", item: Any): string[] => {
  const { unsupported, assumptions } = filter(scope, item);
  // 假设里藏品名在最前面，名字里可以有英文
  return [...unsupported.map(({ message }) => message), ...assumptions.map(({ message }) => message.replace(item.name, ""))];
};
/** 夹具里这种效果现在的结论。当前是近卫、自然回复的技能；看技能、看职业的两种要换一下才轮得到 */
const verdict = (key: string) => {
  const { buff, ...relic } = EFFECTS[key];
  const item = open({ ...relic, buffs: [buff] });
  const { skill } = ctx.charInput;
  const spType = key === "modify_sp[attack_or_damage]" ? "INCREASE_WHEN_ATTACK" : skill.spData.spType;
  const charInput = { ...ctx.charInput, skill: { ...skill, spData: { ...skill.spData, spType } } };
  const charData = key === "modify_sp_recover[sniper]" ? { ...ctx.charData, profession: "SNIPER" } : ctx.charData;
  const got = classifyBuff(item.buffs[0], item, { ...ctx, charData, charInput, relics: [item] });
  return got.kind === "unsupported" ? got.reason : got.kind;
};
/** 页面上能选的主题机制。岁时里置灰的选不了；年代置灰的也能选 */
const mechanics = async (): Promise<Any[]> => {
  const { TOPIC_CONFIGS } = await import("~/modules/Tool/DamageCalculator/topics");
  const { getRogue4Disasters, getRogue4Inspirations } = await import("~/modules/Tool/DamageCalculator/TopicSpecSection/components/Rogue4Selector");
  const { getRogue5Wraths } = await import("~/modules/Tool/DamageCalculator/TopicSpecSection/components/use-rogue5-topic-spec-items");
  const { getRogue6Scraps, getRogue6Utopias, getRogue6Variations } = await import("~/modules/Tool/DamageCalculator/TopicSpecSection/components/use-rogue6-topic-spec-items");
  return [
    ...Object.values(TOPIC_CONFIGS).flatMap(({ mechanics: groups }) => (groups ?? []).flatMap(({ items }) => items)),
    ...getRogue4Inspirations(),
    ...[0, 18].flatMap((difficulty) => [...getRogue4Disasters(difficulty), ...getRogue5Wraths(difficulty).filter(({ disabled }) => !disabled), ...getRogue6Utopias(difficulty)]),
    ...getRogue6Variations(),
    ...getRogue6Scraps({} as Any),
  ];
};

describe("提示里没有内部键名", () => {
  test("六个主题的藏品、通宝：每一种效果都登记过", () => {
    const all: [string, Any][] = [
      ...Object.entries(EFFECTS).map(([key, { buff, ...relic }]): [string, Any] => [key, open({ ...relic, buffs: [buff] })]),
      ...Object.entries(panelEffects as Any).map(([key, { buff, ...relic }]: [string, Any]): [string, Any] => [key, open({ ...relic, buffs: [buff] })]),
      ...Object.entries(routing.relics as Any).map(([id, relic]): [string, Any] => [id, open(normalizeRelic(relic as Any) as Any)]),
    ];
    expect(new Set(all.map(([, { id }]) => id.slice(0, 7))).size).toBe(6);
    const wrong = all.flatMap(([key, item]) => messagesOf("relic", item).filter((message) => KEY_NAME.test(message)).map((message) => `${item.name}（${key}）：${message}`));
    expect(wrong).toEqual([]);
    // 这一条红了，跑 relic-effects.report.test.ts 看是哪个键、哪些藏品带着它
    expect(Object.keys(EFFECTS).filter((key) => verdict(key) === UNKNOWN_EFFECT)).toEqual([]);
  });

  test("主题机制：每一条都登记过", async () => {
    const items = await mechanics();
    expect(items.length).toBeGreaterThan(80);
    const messages = items.flatMap((item) => messagesOf("topic", open(item)).map((message) => `${item.name}：${message}`));
    expect(messages.filter((message) => KEY_NAME.test(message.slice(message.indexOf("：") + 1)) || message.includes(UNKNOWN_EFFECT))).toEqual([]);
  });

  test("没见过的藏品效果、关卡词条：只说有一部分，不写键名", () => {
    const board = (entries: Record<string, number | string>) => Object.entries(entries).map(([key, v]) => (typeof v === "string" ? { key, value: 0, valueStr: v } : { key, value: v, valueStr: null }));
    for (const buff of [
      { key: "global_buff_normal", blackboard: board({ key: "rogue_9_new[thing]", atk: 1 }) },
      { key: "some_new_buff", blackboard: board({ count: 1 }) },
      { key: "char_attribute_mul", blackboard: board({ atk: 1, new_condition: 1 }) },
      // 和属性写在一起的概率、重量可能是条件，不能当成无关
      { key: "char_attribute_mul", blackboard: board({ atk: 1, prob: 0.5 }) },
      { key: "enemy_attribute_mul", blackboard: board({ def: 0.5, mass_level: -1 }) },
      // 停掉别的效果、改卡片别的数值的，照报
      { key: "ban_buff", blackboard: board({ buff_key: "another_effect" }) },
      { key: "deck_card_buff", blackboard: board({ dont_occupy_deploy_cnt: 1, value: 3 }) },
    ])
      expect(messagesOf("relic", open({ id: "x", name: "新藏品", buffs: [buff] })), JSON.stringify(buff)).toEqual([UNKNOWN_EFFECT]);
    const rune = (key: string, blackboard: Any[] = []) => filterStageRunes([{ key, blackboard, difficultyMask: "ALL" } as Any], "NORMAL").unsupported.map(({ message }) => message);
    expect(rune("some_new_rune")).toEqual([UNKNOWN_EFFECT]);
    expect(rune("env_system_new")).toEqual(["环境机制没有算进结果"]);
    expect(rune("char_attribute_add", board({ atk: 100 }))).toEqual(["关卡词条对全体干员的攻击力加成没有算进结果"]);
  });
});

test("和伤害无关的不报", async () => {
  const quiet = [
    // 地图、奖励、源石锭、部署费用上限
    ...Object.keys(EFFECTS).filter((key) => /^(battle_event_drop_extra|battle_extra_gold_per_layer|battle_fail_protect|gain_on_perfect|immediate_reward_on_collection_complete|immediate_zone_clear|level_max_cost_add|map_gen_delta|misc_shuffle_deck_cost|scrap_broken_on_use|scrap_discard_reward|unlock_node|ban_buff|deck_card_buff)（/.test(key)),
    "atkdown[support]", "damage_resistance_magic_physical[when_block]", "rogue_6_relic_cargo_17", "rogue_6_from_other_layer", "enemy_lighter_while_massLoss",
    "ensure_block[all]", "ensure_block[tank]", "rogue_6_medic_book_2_mark",
    "rogue_5_modify_cost[trap]", "rogue_1_encore_life_point_deck_buff", "character_take_cost_back", "kill_target_to_add_cost", "rogue_3_decreaseDeployCost", "rogue_2_occupy_zero[token]",
    "normal_amiya", "hard_amiya", "rogue_5_dyswrd_relic_b", "copper_d", "copper_r", "shadvr", "shadvr2", "rogue_5_trap_rgdysm_dead_log",
    "rogue_6_char_kill_add_sp", "rogue_4_recover_hp[life_point]", "sp", "enemy_attribute_add（mass_level）", "char_attribute_add（cost、prob）",
  ];
  expect(quiet.length).toBeGreaterThan(38);
  expect(quiet.filter((key) => !["skip", "ignored"].includes(verdict(key)))).toEqual([]);
  const items = await mechanics();
  for (const name of ["拥挤年代", "奇观年代", "金融年代", "佣兵", "哲学年代", "悖论"]) {
    const own = items.filter((item) => item.name === name);
    expect(own.length, name).toBeGreaterThan(0);
    for (const item of own) expect(filter("topic", item).unsupported, name).toEqual([]);
  }
  expect(filter("topic", items.find((item) => item.name === "苦难年代")).unsupported.map(({ message }) => message)).toEqual(["部署时损失的生命没有算进结果"]);
});

test("和伤害有关、还没有算的：说清楚是哪一样；页面上去掉后半截", () => {
  const lost: Record<string, string> = {
    "enemy_damage_scale[ep]": "元素损伤",
    enemy_take_element_damage_up: "元素伤害",
    "enemy_take_element_damage_up[fix]": "元素伤害",
    "modify_sp[born]": "初始技力",
    "modify_sp[pioneer]": "初始技力",
    "modify_sp[attack_or_damage]": "隔几秒回技力",
    hit_to_add_sp: "造成伤害时回技力",
    "modify_sp_recover[sniper]": "技力自然回复",
    "rogue_4_pioneer_hand[pair]": "技力自然回复",
    "damage_scale_magic_physical[when_block]": "对自己挡住的敌人伤害提高",
    "enemy_get_damage[LevitateAndMassLoss]": "敌人进入、解除浮空或失重时受到的法术伤害",
    "enemy_weak[levitateAndMassLoss]": "敌人进入、解除浮空或失重后受到的伤害提高",
    rogue_1_encore_first_life_point_reduce: "首次损失关卡生命后敌人属性提高的幅度翻倍",
    rogue_1_encore_life_point_buff: "关卡生命低于 3 时技力回复变慢",
    rogue_1_encore_relic_c01: "敌人的攻击力、防御力和生命上限提高",
    "rogue_2_attr_up[limited][effect]": "刚部署后的攻击力和防御力提高",
    "rogue_2_attribute_up[random_tile]": "站在随机的那一格上的技力回复",
    rogue_2_enroll_3_difficulty_18: "精英、领袖敌人登场后 30 秒内受到的伤害降低",
    "rogue_2_frozen[limited]": "部署后的冻结",
    rogue_2_relic_fight_155: "按术师人数降低的敌人法术抗性",
    rogue_2_relic_fight_131: "按击败敌人数提高的攻击力、攻击速度和生命上限",
    rogue_3_lossHP: "每秒流失生命",
    rogue_3_relic_book_7: "按术师人数提高的法术伤害",
    "rogue_4_extra_aoe_damage[hand]": "攻击时概率发射的额外子弹",
    "rogue_4_pioneer_hand[skill]": "每开一次技能提高的攻击力和防御力",
    rogue_5_enemy_damage_scale_by_distance: "离敌人越近越高的伤害",
    rogue_6_damage_scale_by_distance: "离敌人越近越高的伤害",
    "rogue_5_enemy_minus_magic_resistance[take_damage]": "敌人每次受伤降低的法术抗性",
    "rogue_5_next_atk_up[evade_or_block]": "闪避、抵挡后的下一击",
    "take_damage_via_max_hp_blocked[magic]": "敌人受到阻挡时每秒受到的法术伤害",
    rogue_6_char_shield_damage_scale: "有屏障时伤害提高",
    rogue_6_random_damage_on_born: "部署时的那一下伤害",
    rogue_6_damage_scale_in_range: "对周围四格敌人的伤害提高",
    rogue_6_enemy_layer_multi: "敌人的攻击力和生命上限提高",
    rogue_6_enemy_prob_max_hp: "敌人生命",
    "char_skill_cost_mul（scale）": "技力消耗降低",
  };
  for (const [key, what] of Object.entries(lost)) {
    expect([key, verdict(key)]).toEqual([key, `${what}没有算进结果`]);
    expect(trimReason(`${what}没有算进结果`)).toBe(what);
  }
  // 久居之手配锈刃-久居放宽的层数上限，由层数框管，不另报
  expect(verdict("rogue_4_special_hand[pair]")).toBe("skip");
});
