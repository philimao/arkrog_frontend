/**
 * 哪些效果上面板、哪些只算进伤害（`relics/on-panel.ts`）。
 * 夹具 `data/panel-effects.json` 是解包里会改动面板的全部效果，每一种一件原文，由 `panel-effects.report.test.ts` 生成。
 */
import { beforeAll, describe, expect, test } from "vitest";
import type { RelicBuff } from "~/types/gameData";
import fixture from "../data/panel-effects.json";
import { createCalculator, loadSample, type Calculator } from "./harness";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any; // 夹具是外部 JSON

// 几个计算器模块互相引用，要先从入口进
await import("~/modules/Tool/DamageCalculator/calculator");
const { BASE_ONLY_EFFECTS, OFF_PANEL_EFFECTS, ON_PANEL_EFFECTS, ON_PANEL_KEYS, isOnPanel, offPanelReason } = await import("~/modules/Tool/DamageCalculator/relics/on-panel");
const { buildEngineInput } = await import("~/modules/Tool/DamageCalculator/engine-client/adapter");

const EFFECTS = Object.entries(fixture as unknown as Record<string, { id: string; name: string; usage: string; hasLayer: boolean; buff: RelicBuff }>);
/** 只有这种键、没有 `key` 条目的，看 buff.key */
const plain = (buff: RelicBuff) => !buff.blackboard.some((bb) => bb.key === "key");

let calculator: Calculator;
beforeAll(async () => {
  calculator = await createCalculator();
}, 60_000);

/** 一件藏品：能填层数的填 3，勾选项按默认 */
const relic = ({ id, name, usage, hasLayer, buff }: (typeof EFFECTS)[number][1], patch: object = {}) =>
  ({ id, name, usage, buffs: [buff], userActive: true, hasLayer, layer: hasLayer ? 3 : 1, conditionOn: true, ...patch }) as Any;
/** 去掉职业、站位的限制，好让每一种都轮得到银灰 */
const open = (entry: (typeof EFFECTS)[number][1]) => ({
  ...entry,
  buff: { ...entry.buff, blackboard: entry.buff.blackboard.filter(({ key }) => !/^selector\.(profession|sub_profession|buildable|char)$/.test(key)) },
});
/** 带这些藏品时的引擎输入。默认是伺烛客、站在化境地块上 */
const build = (relics: Any[], place: object = { candleHolder: true, dygmnyTile: true }, topicItems: Any[] = []) => {
  const state = calculator.state({ extraRelics: relics, topicItems }) as Any;
  return buildEngineInput({ ...state, charInput: { ...state.charInput, ...place } });
};
/** 四项各加了多少。`shown` 是局内面板上的，`atSkill` 是技能面板上的，`used` 是算伤害用的。攻速把白值里的和局内的合起来 */
const gains = (relics: Any[], place?: object, topicItems?: Any[]) => {
  const [none, input] = [build([], place), build(relics, place, topicItems)];
  const of = (modifiers: Any, speed: number) => ({
    atk: [modifiers.outer.mul.atk, modifiers.atkMul, modifiers.outer.add.atk + modifiers.atkAdd, modifiers.atkFinalMul],
    def: [modifiers.outer.mul.def, modifiers.defMul, modifiers.outer.add.def + modifiers.defAdd],
    maxHp: [modifiers.outer.mul.maxHp, modifiers.maxHpMul],
    attackSpeed: [speed + modifiers.attackSpeedAdd],
  });
  const zero = of(none.modifiers, none.operator.base.attackSpeed) as Any;
  const minus = (now: Any) =>
    Object.fromEntries(Object.entries(now).flatMap(([key, values]) => {
      const changed = (values as number[]).map((value, i) => Math.round((value - zero[key][i]) * 1e6) / 1e6).filter((value) => value !== 0);
      return changed.length ? [[key, changed.reduce((a, b) => a + b)]] : [];
    }));
  const speed = input.operator.base.attackSpeed;
  const [shown, atSkill] = (["base", "skill"] as const).map((phase) => minus(of(input.panelModifiers?.[phase] ?? input.modifiers, speed)));
  return { shown, atSkill, used: minus(of(input.modifiers, speed)), input };
};

describe("每一种效果都归了类", () => {
  beforeAll(async () => void (await calculator.prepare(loadSample("银灰三技能打高普尼克"))));

  test("夹具里的每一种正好在一张表里；两张表里没有夹具之外的键", () => {
    const wrong = EFFECTS.filter(([key, { buff }]) => {
      const on = plain(buff) ? ON_PANEL_KEYS.has(buff.key) : ON_PANEL_EFFECTS.has(key);
      return on === Object.hasOwn(OFF_PANEL_EFFECTS, key);
    });
    expect(wrong.map(([key, { name }]) => `${name}：${key}`)).toEqual([]);
    expect([...BASE_ONLY_EFFECTS].filter((key) => !Object.hasOwn(OFF_PANEL_EFFECTS, key))).toEqual([]);
    const known = new Set(EFFECTS.map(([key]) => key));
    // 厉-画人间只在岁兽残识里生效；后两个是前端手写的主题机制
    const elsewhere = ["rogue_5_character_sp_zone_attri_up", "topic_char_atk", ""];
    expect([...ON_PANEL_EFFECTS, ...ON_PANEL_KEYS, ...Object.keys(OFF_PANEL_EFFECTS)].filter((key) => !known.has(key) && !elsewhere.includes(key))).toEqual([]);
  });

  test("上面板的，四项和算伤害用的一样；不上面板的，面板不动；刚部署完才有的只上局内面板", () => {
    /** 打起来才触发、伤害按触发着算的 */
    const onlyDamage = [
      "AtkUp[BlockJustOne]", "AtkAndDefUp[BlockTwoOrMore]", "AtkSpeedUpAndEvade[BlockThreeOrMore]", "rogue_5_get_atk_when_blocked[stack]",
      "rogue_2_attr_up[evade]", "rogue_2_attr_up_2[evade]", "rogue_5_attr_up[evade]", "rogue_3_atk_speed_boost[when_take_dmg]", "rogue_5_attribute_up_when_take_damage",
      "passive_hp_ratio_to_attr_add[atk]", "rogue_2_hp_ratio_to_attr_add[attack_speed]", "rogue_3_relic_fight_34", "rogue_6_char_ep_break_fix[anger]",
      "rogue_2_atk_up_on_output_damage[stack]", "atk_up_on_skill_start[stacked]", "rogue_6_pioneer_skill", "rogue_5_atk_up_when_skill_start[global]",
      "rogue_4_special_hand[time]", "rogue_5_attack_speed_up_not_in_skill",
    ];
    /** 触发了也只加防御、法抗、生命上限的：和伤害无关，不报没有算 */
    const onlySurvival = [
      "attr_up_on_trigger[def&mag_resist]", "rogue_3_increaseMaxHPWhenHavingShield", "rogue_3_relic_fight_35", "rogue_4_finalDefense[end_tile]", "rogue_4_def_up[life_point]",
      "rogue_4_magic_resistance_up[life_point]", "attri_up_filter_level_cost", "rogue_5_attribute_up_when_in_range", "rogue_5_max_hp_when_in_range", "rogue_5_buff_when_get_abnormal_flag",
    ];
    /** 只上面板的：引擎还算不了「不能使用技能」；刚部署完有、后来就没的 */
    const onlyPanel: Record<string, object> = {
      rogue_6_skill_forbidden: { atk: 1, attackSpeed: 50 },
      rogue_5_atk_up_when_skill_start_finish: { atk: 0.5 },
      "rogue_2_attr_up[limited]": { attackSpeed: 40 },
    };
    const [got, want]: [string[], string[]] = [[], []];
    for (const [key, entry] of EFFECTS) {
      const { shown, atSkill, used, input } = gains([relic(open(entry))]);
      const lost = input.notices.unsupported.map(({ message }: Any) => message);
      const line = (panel: object, skill: object, damage: object, notes: unknown[]) =>
        `${entry.name}：${key}　局内 ${JSON.stringify(panel)}　技能 ${JSON.stringify(skill)}　伤害 ${JSON.stringify(damage)}　${notes.join("；")}`;
      got.push(line(shown, atSkill, used, lost));
      const when = offPanelReason(entry.buff, entry);
      const [base, skill] = [isOnPanel(entry.buff, entry, "base"), isOnPanel(entry.buff, entry, "skill")];
      expect([key, base !== skill]).toEqual([key, BASE_ONLY_EFFECTS.has(key)]);
      const gain = onlyPanel[key] ?? used;
      // 没有算进伤害的，说得出什么时候才有，而且就是给用户看的那一句
      if (key in onlyPanel) want.push(line(gain, skill ? gain : {}, {}, when ? [`${when}，没有算进结果`] : lost));
      else if (base) want.push(line(gain, gain, used, []));
      else if (onlyDamage.includes(key)) want.push(line({}, {}, used, []));
      else want.push(line({}, {}, {}, onlySurvival.includes(key) ? [] : [`${when}，没有算进结果`]));
      if (onlyDamage.includes(key)) expect([key, Object.keys(used).length > 0]).toEqual([key, true]);
    }
    expect(got).toEqual(want);
    const known = new Set(EFFECTS.map(([key]) => key));
    expect([...onlyDamage, ...onlySurvival].filter((key) => !known.has(key))).toEqual([]);
  });
});

describe("面板和伤害分开算", () => {
  const of = (key: string, patch: object = {}) => relic(EFFECTS.find(([k]) => k === key)![1], patch);
  beforeAll(async () => void (await calculator.prepare(loadSample("银灰三技能打高普尼克"))));

  test("两边一样时不另发；荣耀绶带只进伤害，没有勾就两边都没有", () => {
    expect(build([])).not.toHaveProperty("panelModifiers");
    expect(build([of("char_attribute_mul")])).not.toHaveProperty("panelModifiers");
    const on = gains([of("AtkUp[BlockJustOne]")]);
    expect([on.shown, on.used]).toEqual([{}, { atk: 1 }]);
    expect(build([of("AtkUp[BlockJustOne]", { conditionOn: false })])).not.toHaveProperty("panelModifiers");
  });

  test("干员当前生命只管伤害：面板一律按满血", () => {
    const high = "rogue_2_hp_ratio_to_attr_add[atk]"; // 古乔治营养原浆
    const low = "rogue_2_hp_ratio_to_attr_add[attack_speed]"; // 紧急活性剂
    const at = (hpState: string) => {
      const { shown, used } = gains([of(high, { hpState }), of(low, { hpState })]);
      return [shown, used];
    };
    expect(at("full")).toEqual([{ atk: 0.3 }, { atk: 0.3 }]);
    expect(at("low")).toEqual([{ atk: 0.3 }, { attackSpeed: 60 }]);
  });

  test("局外的攻速并进白值，只有面板上有的才并；算伤害用的总数不变", () => {
    const { input, shown, used } = gains([], undefined, [
      { id: "rogue_4_fragment_F_04", name: "背誓", userActive: true, buffs: [{ key: "char_attribute_add", blackboard: [{ key: "attack_speed", value: 50, valueStr: null }] }] },
    ]);
    expect([input.operator.base.attackSpeed, input.modifiers.attackSpeedAdd, input.modifiers.relicAttackSpeedAdd]).toEqual([100, 50, 50]);
    expect([shown, used]).toEqual([{}, { attackSpeed: 50 }]);
    expect(input.notices.assumptions.map(({ message }: Any) => message)).toEqual(["背誓按一直在受到伤害后的 5 秒里算"]);
    // 指中狼：面板上有，伤害没有算
    const wolf = gains([of("rogue_6_skill_forbidden")]);
    expect([wolf.shown, wolf.used, wolf.input.modifiers.relicAttackSpeedAdd]).toEqual([{ atk: 1, attackSpeed: 50 }, {}, 0]);
  });

  test("伺烛客、化境地块照页面上的开关；没有勾的两边都没有，也不说没有算", () => {
    for (const [key, place, gain] of [
      ["rogue_5_character_in_candle_holder_common_buff", { candleHolder: true }, { atk: 0.5, def: 0.5 }],
      ["rogue_5_relic_fight_14", { dygmnyTile: true }, { atk: 0.3 }],
      ["rogue_5_left_or_right_most_tile_col[attri_up]", { dygmnyTile: true }, { atk: 0.6 }],
    ] as const) {
      const on = gains([of(key)], place);
      expect([key, on.shown, on.used]).toEqual([key, gain, gain]);
      const off = gains([of(key)], {});
      expect([key, off.shown, off.used, off.input.notices.unsupported]).toEqual([key, {}, {}, []]);
    }
  });

  test("凝冰砥石写着翻倍的：法抗、阻挡数、费用公式也算；引擎不看这三项，不报没有算", async () => {
    const { CalculatorHelper } = await import("~/modules/Tool/DamageCalculator/calculator");
    const { ExpressionUtil } = await import("~/modules/Tool/DamageCalculator/calculator/expression-util");
    const names = ["max_hp", "atk", "def", "magic_resistance", "block_cnt", "cost"];
    const stone = relic({
      id: "stone", name: "凝冰砥石", usage: "", hasLayer: false,
      buff: { key: "char_random_target_attribute", blackboard: names.map((name) => ({ key: `multiplier@${name}`, value: 1, valueStr: null })) } as RelicBuff,
    });
    const at = (relics: Any[]) => {
      const { charData, charInput, enemyData, stageData } = calculator.state() as Any;
      const context = CalculatorHelper.analyzeRelics({ charData, charInput, enemyData, stageData, relics } as Any);
      return [ExpressionUtil.operator_in_game_magic_resistance, ExpressionUtil.operator_in_game_block_cnt, ExpressionUtil.operator_out_game_cost].map((of) => of({ charInput, context }).calculate());
    };
    const plain = at([]);
    expect(plain.every((value) => value > 0)).toBe(true);
    expect(at([stone])).toEqual(plain.map((value) => value * 2));
    const { shown, used, input } = gains([stone]);
    expect([shown, used]).toEqual([{ atk: 1, def: 1, maxHp: 1 }, { atk: 1, def: 1, maxHp: 1 }]);
    expect(input.notices.unsupported).toEqual([]);
  });

  test("只给某一名干员的：两页面板都有；阻挡数是加上去的，不是翻倍", async () => {
    const { ExpressionUtil } = await import("~/modules/Tool/DamageCalculator/calculator/expression-util");
    const { CalculatorHelper } = await import("~/modules/Tool/DamageCalculator/calculator");
    const { panelRelics } = await import("~/modules/Tool/DamageCalculator/relics/on-panel");
    /** 公式的面板：生命、攻击力、防御、攻速、阻挡数。算式和界面是同一套 */
    const panel = (relics: Any[], phase: "base" | "skill") => {
      const { charData, charInput, enemyData, stageData } = calculator.state() as Any;
      const context = CalculatorHelper.analyzeRelics({ charData, charInput, enemyData, stageData, relics: panelRelics(relics, phase) } as Any);
      const { operator_in_game_max_hp, operator_in_game_atk, operator_in_game_def, operator_in_game_attack_speed, operator_in_game_block_cnt } = ExpressionUtil;
      return [operator_in_game_max_hp, operator_in_game_atk, operator_in_game_def, operator_in_game_attack_speed, operator_in_game_block_cnt].map((item) =>
        Math.round(item({ charInput, context }).calculate() * 100) / 100,
      );
    };
    /** 生命、攻击力、防御、攻速、阻挡数：银灰（近战位）、维什戴尔（远程位） */
    const cases: [key: string | null, svrash: number[], wisdel: number[]][] = [
      [null, [2560, 713, 397, 100, 2], [1888, 687, 256, 100, 1]],
      ["char_specific_target_attribute_cost", [2560, 1069.5, 595.5, 100, 2], [1888, 1030.5, 384, 100, 1]], // 无惧之刃
      ["first_deploy_char_attri_up", [2560, 1069.5, 397, 100, 2], [1888, 687, 256, 100, 1]], // 长明灯引，不给远程位
      ["rogue_5_attri_up_count_deploy", [3840, 713, 595.5, 100, 7], [2832, 687, 384, 100, 6]], // 四方绘料
      ["rogue_5_attri_up_count_deploy[unique]", [2560, 1069.5, 397, 100, 2], [1888, 1030.5, 256, 100, 1]], // 四时丹青毫
      ["rogue_5_deck_buff_attri_up[global]", [2560, 926.9, 397, 130, 2], [1888, 893.1, 256, 130, 1]], // 艺影
      ["rogue_5_deck_buff_attri_up_right[global]", [3840, 713, 595.5, 100, 4], [2832, 687, 384, 100, 3]], // 商影
      ["rogue_6_relic_employ", [3584, 998.2, 555.8, 100, 2], [2643.2, 961.8, 358.4, 100, 1]], // 同行者
    ];
    const check = (column: 1 | 2) => {
      for (const row of cases)
        for (const phase of ["base", "skill"] as const) {
          const relics = row[0] === null ? [] : [of(row[0])];
          expect([row[0], phase, panel(relics, phase)]).toEqual([row[0], phase, row[column]]);
        }
    };
    check(1);
    await calculator.prepare(loadSample("维什戴尔三技能打高普尼克，概率全不成"));
    check(2);
    await calculator.prepare(loadSample("银灰三技能打高普尼克"));
  });

  test("看编队、看旁边有谁的，层数就是人数，假设里写明按几名算", () => {
    const message = (key: string) => build([of(key)]).notices.assumptions.map(({ message: text }: Any) => text);
    expect(message("char_squad_attribute_mul_ex")).toEqual(["老蒲扇按编队里有 3 种职业算"]);
    expect(message("rogue_3_relic_book_4")).toEqual(["折戟-战吼按场上有 3 名近卫算"]);
    expect(message("rogue_3_rangedATKUp")).toEqual(["岩角号按周围 4 格有 3 名别的干员算"]);
    expect(message("AttackSpeedUp[NoCharInRange]")).toEqual(["丝契之谜按周围 8 格没有别的干员算"]);
  });
});
