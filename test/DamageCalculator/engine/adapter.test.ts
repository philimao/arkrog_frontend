/** 适配层：干员脚本的天赋不能混进来；认不出来的藏品、词条要报出来 */
import { beforeAll, describe, expect, test } from "vitest";
import fs from "node:fs";
import { buildEngineInput } from "~/modules/Tool/DamageCalculator/engine-client/adapter";
import { asTokenRelic, pickTokenFrame, tokenSkillId } from "~/modules/Tool/DamageCalculator/engine-client/adapter/tokens";
import { CalculatorHelper } from "~/modules/Tool/DamageCalculator/calculator";
import { getRelicsData, getRelicWrappers } from "~/stores/damageCalculator/calcUtils/relicUtils";
import routing from "../data/relic-routing.json";
import { createCalculator, loadSample, type Calculator } from "./harness";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
const svrash = loadSample("银灰三技能打高普尼克");
const withModule = (sample: typeof svrash, id: string, level = 3) => ({
  ...sample,
  operator: { ...sample.operator, module: { id, level } },
});
const relic = (name: string, buffKey: string, blackboard: Record<string, number | string>) => ({
  id: name,
  name,
  usage: "",
  layer: 1,
  userActive: true,
  buffs: [
    {
      key: buffKey,
      blackboard: Object.entries(blackboard).map(([key, v]) =>
        typeof v === "string" ? { key, value: 0, valueStr: v } : { key, value: v, valueStr: null },
      ),
    },
  ],
});
const ids = (list: { scope: string; id: string }[]) => list.map((n) => `${n.scope}:${n.id}`);
const SHADOW = "token_10035_wisdel_wward";
const wisdel = loadSample("维什戴尔三技能打高普尼克，概率全不成");

describe("适配层：藏品、词条、干员", () => {
  let calculator: Calculator;
  beforeAll(async () => {
    calculator = await createCalculator();
  }, 60_000);

  test("带模组时天赋只来自解包数据，不经过干员脚本", async () => {
    const input = await calculator.prepare(withModule(svrash, "uniequip_002_svrash"));
    // 脚本的 applyTalent 会把 0.27 写进局内乘算
    expect(input.modifiers.atkMul).toBe(0);
    expect(input.operator.base.atk).toBe(859);
    expect(input.operator.talents.find((t) => t.prefabKey === "1")!.blackboard.atk).toBe(0.27);
  });

  test("潜能、模组等级决定选哪一档天赋", async () => {
    const low = { ...svrash, operator: { ...svrash.operator } };
    await calculator.prepare(withModule(low, "uniequip_002_svrash", 1));
    const talents = calculator.build().operator.talents;
    // 1 级模组不改天赋：满潜是 12%，没有隐藏天赋
    expect(talents.map((t) => t.prefabKey)).toEqual(["1", "2"]);
    expect(talents[0].blackboard.atk).toBe(0.12);
    expect(calculator.build().operator.base.atk).toBe(789 + 45);
  });

  /** 低练度的几种摆法，数对着解包手算：白值 + 信赖（攻击 50、防御 50）+ 潜能（5 潜攻击 26） */
  test("精英 0、精英 1、精英 2 的 1 级：面板、天赋、技能、模组都按那个练度取", async () => {
    const at = async (operator: Partial<(typeof svrash)["operator"]>) =>
      (await calculator.prepare({ ...svrash, operator: { ...svrash.operator, module: null, ...operator } })).operator;

    const elite0 = await at({ phase: 0, level: 50, skillId: "skchr_svrash_1", skillLevel: 1, potential: 0 });
    expect(elite0).toMatchObject({ phase: 0, level: 50, base: { atk: 444 + 50, def: 259 + 50, maxHp: 1536 }, equip: null });
    // 两个天赋都要精英 1 以上
    expect(elite0.talents).toEqual([]);
    expect(elite0.skill).toMatchObject({ id: "skchr_svrash_1", spCost: 4, initSp: 0, blackboard: { atk_scale: 1.9 } });

    // 攻击 444 + (577 − 444) × 39 / 79 = 509.66，生命 1775.9，防御 293.6
    const elite1 = await at({ phase: 1, level: 40, skillId: "skchr_svrash_2", skillLevel: 7, potential: 5 });
    expect(elite1).toMatchObject({ phase: 1, level: 40, base: { atk: 510 + 50 + 26, def: 294 + 50, maxHp: 1776 }, equip: null });
    expect(elite1.talents).toEqual([{ prefabKey: "1", blackboard: { atk: 0.07, respawn_time: -0.07 } }]);
    expect(elite1.skill).toMatchObject({ id: "skchr_svrash_2", spCost: 5, blackboard: { def: 0.65 } });

    const elite2 = await at({ phase: 2, level: 1, skillId: "skchr_svrash_3", skillLevel: 7, potential: 5 });
    expect(elite2).toMatchObject({ phase: 2, level: 1, base: { atk: 577 + 50 + 26, def: 329 + 50, maxHp: 2022 }, equip: null });
    expect(elite2.talents).toEqual([{ prefabKey: "1", blackboard: { atk: 0.12, respawn_time: -0.12 } }, { prefabKey: "2", blackboard: {} }]);
    expect(elite2.skill).toMatchObject({ id: "skchr_svrash_3", spCost: 90, initSp: 60, durationSec: 26, blackboard: { atk: 1.4 } });
  });

  test("精英化阶段、等级、技能等级有一项没到顶：「当前假设」最前面多一句；都到顶就没有，潜能和模组等级不算", async () => {
    const note = { scope: "operator", id: "training", message: "不是满练度：按游戏数据推算，可能有小出入" };
    const first = async (operator: Partial<(typeof svrash)["operator"]>) =>
      (await calculator.prepare({ ...svrash, operator: { ...svrash.operator, ...operator } })).notices.assumptions[0];
    const full = { phase: 2, level: 90, skillId: "skchr_svrash_3", skillLevel: 10 };
    expect(await first(full)).not.toEqual(note);
    expect(await first({ ...full, potential: 0, module: null })).not.toEqual(note);
    expect(await first({ ...full, level: 89 })).toEqual(note);
    expect(await first({ ...full, skillLevel: 9 })).toEqual(note);
    expect(await first({ ...full, module: null, phase: 1, level: 80, skillId: "skchr_svrash_2", skillLevel: 7 })).toEqual(note);
    expect(await first({ ...full, module: null, phase: 0, level: 50, skillId: "skchr_svrash_1", skillLevel: 4 })).toEqual(note);
  });

  test("练度不够带不了模组：选着模组也按没带算；召唤物的面板跟着干员的阶段、等级", async () => {
    const { useDamageCalculatorStore } = await import("~/stores/damageCalculatorStore");
    const { setLevel } = useDamageCalculatorStore.getState();
    await calculator.prepare(withModule(svrash, "uniequip_002_svrash"));
    expect(calculator.build().operator.equip).toEqual({ id: "uniequip_002_svrash", level: 3 });
    setLevel(59);
    const { equip, talents } = calculator.build().operator;
    expect(equip).toBeNull();
    expect(talents.map(({ prefabKey }) => prefabKey)).toEqual(["1", "2"]);

    const token = async (phase: number, level: number, skillId: string, skillLevel: number) => {
      const operator = { ...wisdel.operator, module: null, phase, level, skillId, skillLevel };
      return (await calculator.prepare({ ...wisdel, operator })).operator.tokens![SHADOW].base.atk;
    };
    expect(await token(0, 50, "skchr_wisdel_1", 4)).toBe(521);
    expect(await token(2, 45, "skchr_wisdel_3", 7)).toBe(718);
  });

  test("常驻数值进乘区，其余报未支持且不影响结果", async () => {
    await calculator.prepare(svrash);
    const plain = calculator.build();
    const input = calculator.build({
      extraRelics: [
        relic("常驻加攻", "char_attribute_mul", { atk: 0.1 }),
        relic("别的职业", "char_attribute_mul", { atk: 0.5, "selector.profession": "sniper" }),
        relic("减费", "char_attribute_add", { cost: -2 }),
        relic("奖励", "immediate_reward", { count: 1 }),
        // 公式路径按「最佳情况」写进乘区、又没有勾选项的条件型效果
        relic("疗养体验卡", "global_buff_normal", { key: "rogue_2_attr_up[limited]", attack_speed: 40, duration: 10 }),
        relic("按资源叠层", "char_attribute_mul", { atk: 0.05, stack_by_res: "gold", stack_by_res_cnt: 10 }),
        relic("没见过的", "some_new_buff", { whatever: 1 }),
        relic("黑色郁金香", "global_buff_normal", { key: "x", atk: 0.6 }),
      ] as Any[],
    });
    const { outer } = plain.modifiers;
    expect(input.modifiers).toEqual({ ...plain.modifiers, outer: { ...outer, mul: { ...outer.mul, atk: 0.1 } } });
    expect(input.notices.unsupported[0].message).toBe("只在部署后的 10 秒里有，没有算进结果");
    expect(ids(input.notices.unsupported)).toEqual([
      "relic:疗养体验卡",
      "relic:按资源叠层",
      "relic:没见过的",
      "relic:黑色郁金香",
    ]);
    expect(ids(input.notices.ignored)).toEqual(["relic:减费"]);
    expect(input.notices.assumptions).toEqual([]);
  });

  test("技力只算得了一半的藏品：和技力有关的都不算，合成一条报出来；别的效果照常算", async () => {
    await calculator.prepare(svrash);
    const plain = calculator.build();
    const combine = (name: string, ...parts: Any[]) => ({ ...parts[0], id: name, name, buffs: parts.flatMap(({ buffs }) => buffs) });
    const everyone = "warrior|sniper|tank|medic|support|caster|special|pioneer";
    const slower = relic("", "global_buff_normal", { key: "modify_sp_recover[normal]", sp_recovery_per_sec: -1, "selector.profession": everyone });
    const onHit = relic("", "global_buff_normal", { key: "hit_to_add_sp", sp: 2, "selector.profession": everyone });
    const attack = relic("", "char_attribute_mul", { atk: 0.1 });
    // 厉-神农守就是前两条
    const whole = calculator.build({ topicItems: [combine("厉-神农守", onHit, slower)] });
    expect(whole.modifiers).toEqual(plain.modifiers);
    expect(whole.notices.unsupported).toEqual([
      { scope: "topic", id: "厉-神农守", message: "整件的效果没有算进结果" },
    ]);
    const mixed = calculator.build({ extraRelics: [combine("还加攻击", slower, attack, onHit)] });
    expect(mixed.modifiers).toEqual({ ...plain.modifiers, outer: { ...plain.modifiers.outer, mul: { ...plain.modifiers.outer.mul, atk: 0.1 } } });
    expect(mixed.notices.unsupported.map(({ message }) => message)).toEqual([
      "和技力有关的效果没有算进结果",
    ]);
    // 技力都算得了的、没算的和技力无关的（猎犬咖啡另有一条敌人生命），不受影响
    expect(calculator.build({ extraRelics: [slower] }).modifiers.spRecoveryPerSecAdd).toBe(-1);
    const hound = relic("", "global_buff_normal", { key: "rogue_6_enemy_prob_max_hp", prob: 0.03, max_hp: 1 });
    const king = calculator.build({ extraRelics: [combine("别的没算", { ...slower, name: "x" }, hound)] });
    expect(king.modifiers.spRecoveryPerSecAdd).toBe(-1);
    expect(king.notices.unsupported).toHaveLength(1);
  });

  test("初始技力：藏品加的、扣的、翻倍的都算；职业不符的不算；夹在 0 和上限之间", async () => {
    await calculator.prepare(svrash); // 银灰 3：近卫，初始 75，上限 90
    const everyone = "warrior|sniper|tank|medic|support|caster|special|pioneer";
    const born = (sp: number, key = "modify_sp[born]", profession = everyone) => relic(`初始${sp}`, "global_buff_stack", { key, sp, "selector.profession": profession });
    const twice = relic("凝冰砥石", "char_random_target_attribute", { cnt: 1, "multiplier@atk": 1, sp: 1, dynamicability: "rogue_3_DoubleInitialSP" });
    const twiceOwn = relic("厉-朝闻道", "char_random_target_attribute", { cnt: 1, "multiplier@atk": 1, sp: 1, dynamicability: "double_Initial_sp_dynamic_ability" });
    const withAll = (...relics: Any[]) => calculator.build({ extraRelics: relics }).operator.skill.initSp;
    const start = (relics: Any[], topicItems: Any[] = []) => {
      const { operator, notices, modifiers } = calculator.build({ extraRelics: relics, topicItems });
      expect([notices.unsupported, modifiers]).toEqual([[], calculator.build().modifiers]);
      return operator.skill.initSp;
    };
    expect(start([])).toBe(75);
    expect(start([born(12)])).toBe(87);
    expect(start([born(18)])).toBe(90);
    expect(start([born(-20)])).toBe(55);
    expect(start([born(-15), born(-80)])).toBe(0);
    expect(start([born(15, "modify_sp[pioneer]", "pioneer")])).toBe(75);
    // 同一种先求和：不会先加到 90 再减
    expect([start([born(18), born(-20)]), start([born(-20), born(18)])]).toEqual([73, 73]);
    // 不同种的一种一种来，每次都夹，所以看先后
    const [more, less] = [born(30, "passive_modify_sp[born]"), born(-20)];
    expect([start([more, less]), start([less, more])]).toEqual([70, 85]);
    // 凝冰砥石翻加完以后的总数，厉-朝闻道翻自己的那份
    expect([withAll(born(-50), twice), withAll(twice, born(-50))]).toEqual([50, 50]);
    expect(withAll(twiceOwn, born(-50))).toBe(40);
    const { TOPIC_CONFIGS } = await import("~/modules/Tool/DamageCalculator/topics");
    const mutation = Object.values(TOPIC_CONFIGS as Record<string, Any>).flatMap((c) => (c.mechanics ?? []).flatMap((group: Any) => group.items)).find(({ id }: Any) => id === "rogue_2_mutation_8");
    const mutated = calculator.build({ topicItems: [{ ...mutation, userActive: true, layer: 1 }] });
    expect([mutated.operator.skill.initSp, mutated.modifiers.atkFinalMul, mutated.notices.unsupported]).toEqual([90, 0.25, []]);
  });

  test("扣初始技力的藏品：扣到 0 为止，扣过头几点另外写明；够扣的不写", async () => {
    await calculator.prepare(svrash);
    const own = calculator.build().operator.skill.initSp;
    const minus = (sp: number) => relic("", "global_buff_stack", { key: "modify_sp[born]", sp, "selector.profession": "warrior|sniper|tank|medic|support|caster|special|pioneer" });
    const skillWith = (sp: number) => calculator.build({ extraRelics: [{ ...minus(sp), id: "扣", name: "扣" }] }).operator.skill;
    expect([skillWith(-20).initSp, "initSpShort" in skillWith(-20)]).toEqual([own - 20, false]);
    expect(skillWith(-own - 15)).toMatchObject({ initSp: 0, initSpShort: 15 });
  });

  test("初始技力和定时回技力在同一件里：初始技力照算，算不了的那一样单独报", async () => {
    await calculator.prepare(svrash);
    const own = calculator.build().operator.skill.initSp;
    const everyone = "warrior|sniper|tank|medic|support|caster|special|pioneer";
    const parts = [
      relic("", "global_buff_normal", { key: "hit_to_add_sp", sp: 2, "selector.profession": everyone }),
      relic("", "global_buff_stack", { key: "modify_sp[born]", sp: 5, "selector.profession": everyone }),
    ];
    const { operator, notices } = calculator.build({ extraRelics: [{ ...parts[0], id: "两样", name: "两样", buffs: parts.flatMap(({ buffs }) => buffs) }] });
    expect([operator.skill.initSp, notices.unsupported.map(({ message }) => message)]).toEqual([own + 5, ["造成伤害时回技力没有算进结果"]]);
    // 烙印之谜：回复变慢算不了，只算初始技力会算高
    const brand = [
      relic("", "global_buff_stack", { key: "modify_sp[born]", sp: 30, "selector.profession": everyone }),
      relic("", "global_buff_normal", { key: "rogue_4_modify_sp_recover[final_scale]", sp_recovery_per_sec: -0.5, "selector.profession": everyone }),
    ];
    const half = calculator.build({ extraRelics: [{ ...brand[0], id: "烙印之谜", name: "烙印之谜", buffs: brand.flatMap(({ buffs }) => buffs) }] });
    expect([half.operator.skill.initSp, half.notices.unsupported.map(({ message }) => message)]).toEqual([own, ["整件的效果没有算进结果"]]);
  });

  test("厉-无皎之昧：攻速照算；沙尘暴里的减攻击默认不勾、不提，勾上才算", async () => {
    await calculator.prepare(svrash);
    const plain = calculator.build();
    const speed = relic("", "char_attribute_add", { trig_type: "TAKE_OUT", attack_speed: 80 });
    const storm = relic("", "misc_add_env_system", { trig_type: "TAKE_OUT", key: "env_001_storm", atk: -0.6, level: 1 });
    const copper = { ...speed, id: "x", name: "厉-无皎之昧", buffs: [...speed.buffs, ...storm.buffs] };
    const input = calculator.build({ topicItems: [copper] });
    expect(input.operator.base.attackSpeed).toBe(plain.operator.base.attackSpeed + 80);
    expect(input.modifiers).toEqual({ ...plain.modifiers, relicAttackSpeedAdd: 80 });
    expect([input.notices.unsupported, input.notices.assumptions]).toEqual([[], []]);
    const inside = calculator.build({ topicItems: [{ ...copper, conditionOn: true }] });
    // 和天赋、藏品的局内百分比相加，不是最后另乘
    expect(inside.modifiers).toEqual({ ...plain.modifiers, relicAttackSpeedAdd: 80, atkMul: plain.modifiers.atkMul - 0.6 });
    expect(inside.notices.assumptions.map(({ message }) => message)).toEqual(["厉-无皎之昧按『在沙尘暴里』一直成立算"]);
    // 部署完就在里面的，面板上也看得到
    expect(inside).not.toHaveProperty("panelModifiers");
  });

  test("经济、流程、层数怎么攒的说明：不报没有算；认不出来的键仍然报", async () => {
    await calculator.prepare(svrash);
    const quiet = [
      relic("进节点扣钱", "node_into_cost", { id: "rogue_1_gold", count: 1, node: "NOBAT" }),
      relic("换结局", "change_stage", { from: "a", to: "b" }),
      relic("投完变样", "copper_exchange", { trig_type: "PUT_BACK", id: "x" }),
      relic("层数怎么攒", "layer_inspiration", { src: "x", max: 10, init: 0 }),
    ];
    const { notices, modifiers } = calculator.build({ extraRelics: [...quiet, relic("没见过的", "some_new_cost", { count: 1 })] });
    expect(ids(notices.unsupported)).toEqual(["relic:没见过的"]);
    expect(modifiers).toEqual(calculator.build().modifiers);
  });

  test("技力只算得了一半的藏品：召唤物也不算", async () => {
    await calculator.prepare(wisdel);
    const parts = [
      relic("", "global_buff_normal", { key: "modify_sp_recover[normal]", sp_recovery_per_sec: -1 }),
      relic("", "global_buff_normal", { key: "hit_to_add_sp", sp: 2, "selector.profession": "sniper" }),
    ];
    const item = { ...parts[0], id: "半件", name: "半件", buffs: parts.flatMap(({ buffs }) => buffs) };
    const spOf = (options: Any) => calculator.build(options).operator.tokens![SHADOW].modifiers.spRecoveryPerSecAdd;
    // 只有减速那一条时召唤物是吃得到的，不然下面两条没有意义
    expect(spOf({ extraRelics: [parts[0]] })).toBe(-1);
    expect(spOf({ extraRelics: [item] })).toBe(0);
    expect(spOf({ topicItems: [item] })).toBe(0);
  });

  test("关卡词条：属性类进乘区，别的列出来，本关难度不生效的不管", async () => {
    await calculator.prepare(svrash);
    const rune = (key: string, difficultyMask: string, bb: Record<string, number>) => ({
      key,
      difficultyMask,
      blackboard: Object.entries(bb).map(([k, value]) => ({ key: k, value, valueStr: null })),
    });
    const input = calculator.build({
      levelRunes: [
        rune("char_attribute_mul", "NORMAL", { atk: 0.5, attack_speed: 0.8 }),
        rune("enemy_attribute_mul", "ALL", { def: 1.2 }),
        rune("enemy_attribute_mul", "FOUR_STAR", { def: 9 }),
        rune("env_system_new", "ALL", { x: 1 }),
        rune("char_respawntime_mul", "ALL", { scale: 2 }),
        // 出怪编组与输出无关；全体干员的技力消耗有关；点名给场地装置的与这名干员无关
        rune("level_hidden_group_enable", "ALL", {}),
        rune("char_skill_cd_mul", "ALL", { scale: 1.3 }),
        { key: "char_skill_cd_add", difficultyMask: "ALL", blackboard: [{ key: "char", value: 0, valueStr: "trap_008_farm" }, { key: "value", value: -20, valueStr: null }] },
      ],
    });
    expect(input.modifiers.outer.runeMul.atk).toEqual([0.5]);
    expect(input.enemy.def).toBe(540);
    expect(ids(input.notices.unsupported)).toEqual([
      "stageRune:char_attribute_mul.attack_speed",
      "stageRune:env_system_new",
      "stageRune:char_skill_cd_mul",
    ]);
    expect(ids(input.notices.ignored)).toEqual(["stageRune:char_respawntime_mul", "stageRune:level_hidden_group_enable"]);
  });

  test("主题机制：用主题配置里的真实条目", async () => {
    await calculator.prepare(svrash);
    const { TOPIC_CONFIGS } = await import("~/modules/Tool/DamageCalculator/topics");
    const items = Object.values(TOPIC_CONFIGS as Record<string, Any>).flatMap((c) =>
      (c.mechanics ?? []).flatMap((group: Any) => group.items),
    );
    const pick = (id: string) => ({ ...items.find((i: Any) => i.id === id), userActive: true, layer: 1 });
    const input = calculator.build({
      topicItems: [
        pick("rogue_1_variation_7"), // 臆想：敌人攻防血 ×1.1
        pick("rogue_1_variation_8"), // 生存：我方攻击 +50%、攻速 +50
        pick("rogue_1_variation_12"), // 颓废：配置里没有 buff
        pick("rogue_2_mutation_4"), // 血肉畸变：攻击最终 ×0.5
      ],
    });
    expect(input.enemy.def).toBe(495);
    expect(input.modifiers.outer.mul.atk).toBe(0.5);
    expect(input.modifiers.atkFinalMul).toBe(0.5);
    expect(input.operator.base.attackSpeed).toBe(150);
    expect(ids(input.notices.unsupported)).toEqual(["topic:颓废"]);
  });

  test("六种写法的藏品混带：常驻的、看编队的、只给一名干员的都算", async () => {
    const input = await calculator.prepare(loadSample("银灰三技能打高普尼克，混带六件写法不同的藏品"));
    // 全体 +8%，叠到 4 层的每层 +5%，编队里 1 名先锋近卫 +8%、1 种职业 +10%，再加费用最高那名的 +50%、随机一名干员的 +100%
    expect(input.modifiers.outer.mul.atk).toBeCloseTo(0.08 + 0.05 * 4 + 0.08 + 0.1 + 0.5 + 1, 12);
    expect(input.notices.unsupported).toEqual([]);
    expect(input.notices.assumptions.map(({ message }) => message)).toEqual([
      "突击协议-利刃按编队里有 1 名符合条件的干员算",
      "老蒲扇按编队里有 1 种职业算",
      "无惧之刃按给了这名干员算",
      "几丁质刺刃按给了这名干员算",
    ]);
    expect(input).not.toHaveProperty("panelModifiers");
  });

  test("看干员旁边有谁的，不算给召唤物；所有我方单位都有的照给", async () => {
    await calculator.prepare(loadSample("电弧二技能打高普尼克"));
    const speedOf = (input: Any) => Object.values<Any>(input.operator.tokens)[0].base.attackSpeed + Object.values<Any>(input.operator.tokens)[0].modifiers.attackSpeedAdd;
    const atkOf = (input: Any) => Object.values<Any>(input.operator.tokens)[0].modifiers.atkMul;
    const plain = calculator.build();
    const aura = relic("支柱-援护", "char_ability_new", { key: "rogue_2_atk_up_in_range", "selector.profession": "support", atk: 0.2 });
    const alone = relic("丝契之谜", "char_ability_new", { key: "AttackSpeedUp[NoCharInRange]", attack_speed: 50 });
    const gold = relic("金酒之杯", "layer_char_attribute_add", { attack_speed: 7, stack_by_res_cnt: 5 });
    const input = calculator.build({ extraRelics: [aura, alone, { ...gold, layer: 2 }] as Any[] });
    expect([atkOf(input) - atkOf(plain), speedOf(input) - speedOf(plain)]).toEqual([0, 14]);
    expect(input.modifiers.atkMul - plain.modifiers.atkMul).toBeCloseTo(0.2, 12);
    expect(input.modifiers.relicAttackSpeedAdd).toBe(64);
  });

  test("局外加成：固定加值不并进白值，多件藏品的百分比相加", async () => {
    await calculator.prepare(svrash);
    const input = calculator.build({
      extraRelics: [
        relic("固定加攻", "char_attribute_add", { atk: 200 }),
        relic("加攻一", "char_attribute_mul", { atk: 0.08 }),
        relic("加攻二", "char_attribute_mul", { atk: 0.35 }),
      ] as Any[],
    });
    expect(input.operator.base.atk).toBe(789);
    expect(input.modifiers.outer.add.atk).toBe(200);
    expect(input.modifiers.outer.mul.atk).toBeCloseTo(0.43, 12);
  });

  test("叠层藏品：层数乘进去，「层数怎么攒」那条 buff 不报未支持", async () => {
    await calculator.prepare(svrash);
    const stacked = {
      ...relic("圆石祭坛", "layer_char_attribute_mul", { atk: 0.05, def: 0.05 }),
      hasLayer: true,
      layer: 4,
    };
    stacked.buffs.unshift(relic("", "layer_after_battle_data", { src: "x", max: 10, scale: 1, prob: 0.3 }).buffs[0]);
    const input = calculator.build({ extraRelics: [stacked] as Any[] });
    expect(input.modifiers.outer.mul.atk).toBeCloseTo(0.2, 12);
    expect(input.modifiers.outer.mul.def).toBeCloseTo(0.2, 12);
    expect(ids(input.notices.unsupported)).toEqual([]);
  });

  test("藏品、词条一共加了多少攻速单独写一项；干员自己加的攻速不算", async () => {
    const speedOf = async (sample: typeof svrash, ...extraRelics: Any[]) => {
      await calculator.prepare(sample);
      const { operator, modifiers, notices } = calculator.build({ extraRelics });
      // 要不要给提示由引擎判断，适配层不提
      expect(notices.assumptions).toEqual([]);
      return { base: operator.base.attackSpeed, relics: modifiers.relicAttackSpeedAdd };
    };
    const speed = (add: number) => relic("攻速藏品", "char_attribute_add", { attack_speed: add });
    expect(await speedOf(svrash)).toEqual({ base: 100, relics: 0 });
    expect(await speedOf(svrash, speed(37))).toEqual({ base: 137, relics: 37 });
    expect(await speedOf(svrash, speed(25), speed(-45))).toEqual({ base: 80, relics: -20 });
    // 麒麟R夜刀 1 自己加 100 攻速，不算在内
    expect((await speedOf(loadSample("麒麟R夜刀一技能打高普尼克"), speed(8))).relics).toBe(8);
  });

  test("干员特殊配置只有旧公式看：选了什么都不发给引擎，也不提", async () => {
    await calculator.prepare(svrash);
    const { useDamageCalculatorStore } = await import("~/stores/damageCalculatorStore");
    const before = calculator.build();
    useDamageCalculatorStore.setState((s) => ({ ...s, charInput: { ...s.charInput, charSpec: [{ label: "攻击主目标", key: "否", active: true, value: 1, blackboard: [] }] } }));
    expect(before.operator.charSpecs).toEqual([]);
    expect(calculator.build()).toEqual(before);
  });
});

describe("适配层：带条件的藏品（勾选项、干员当前生命、给了当前干员的、国王套）", () => {
  let calculator: Calculator;
  beforeAll(async () => {
    calculator = await createCalculator();
  }, 60_000);

  /** 解包原文，经页面同一套处理（默认的勾选、层数都在里面） */
  const real = (id: string, patch: Any = {}): Any => {
    const topic = id.slice(0, 7);
    const own = { [topic]: { [id]: { ...(routing.relics as Any)[id], type: "RELIC", pinyin: "x", rarity: "RARE" } } } as Any;
    const data = getRelicsData(own, own, topic as Any);
    return { ...data[id], ...getRelicWrappers(data)[id], ...patch };
  };
  /** 银灰换个职业，带上这几件藏品：适配层的输入，和公式路径对同一批藏品的分析结果 */
  const run = (relics: Any[], profession = "WARRIOR") => {
    const state = calculator.state({ extraRelics: relics });
    const charData = { ...state.charData, profession } as Any;
    const { modifiers, enemy, notices } = buildEngineInput({ ...state, charData });
    const formula = CalculatorHelper.analyzeRelics({ ...state, charData });
    const list = (kind: "unsupported" | "ignored") => notices[kind].map((n) => `${n.id}：${n.message}`);
    return {
      atkMul: modifiers.atkMul,
      formulaAtkMul: formula.in_game_buff_mul.atk.calculate() - 1,
      outerMul: modifiers.outer.mul,
      formulaOuterMul: { atk: formula.relic_rune_mul.atk.calculate() - 1, def: formula.relic_rune_mul.def.calculate() - 1, maxHp: formula.relic_rune_mul.max_hp.calculate() - 1 },
      speed: modifiers.relicAttackSpeedAdd,
      formulaSpeed: formula.in_game_buff_add.attack_speed.calculate() + formula.relic_rune_add.attack_speed.calculate(),
      enemy: [enemy.def, enemy.magicResistance],
      assumptions: notices.assumptions.map((n) => n.message),
      assumptionIds: ids(notices.assumptions),
      unsupported: list("unsupported"),
      ignored: list("ignored"),
    };
  };
  const NOTHING = { atkMul: 0, speed: 0, assumptions: [], unsupported: [], ignored: [] };
  beforeAll(() => calculator.prepare(svrash));

  test("勾选项：没勾的列进忽略，勾了的进乘区并带一条假设", () => {
    expect(run([real("rogue_1_relic_q33")])).toMatchObject({
      ...NOTHING,
      atkMul: 1,
      formulaAtkMul: 1,
      assumptions: ["荣耀绶带按『只阻挡着 1 名敌人』一直成立算"],
      // 界面给 relic 的条目再补一遍名字，所以归在 operator 下
      assumptionIds: ["operator:relicAssumption.荣耀绶带"],
    });
    expect(run([real("rogue_1_relic_q33", { conditionOn: false })])).toMatchObject({
      ...NOTHING,
      formulaAtkMul: 0,
      ignored: ["荣耀绶带：条件没有勾选：只阻挡着 1 名敌人"],
    });
    const blade = run([real("rogue_4_relic_book_5")], "SPECIAL");
    expect(blade.atkMul).toBeCloseTo(0.7, 12);
    expect(blade.assumptions).toEqual(["锈刃-遗世独立按『周围 4 格没有友方』一直成立算"]);
    // 别的职业与它无关，勾没勾都不提
    for (const conditionOn of [true, false]) expect(run([real("rogue_4_relic_book_5", { conditionOn })])).toMatchObject(NOTHING);
  });

  test("“见衡”默认勾上，减敌人的防御、法抗；取消就不减", () => {
    const [def, res] = run([]).enemy;
    expect(run([real("rogue_5_relic_custog_7", { conditionOn: false })])).toMatchObject({
      ...NOTHING,
      enemy: [def, res],
      ignored: ["“见衡”：条件没有勾选：失衡后 10 秒内"],
    });
    const on = run([real("rogue_5_relic_custog_7")]);
    expect(on.enemy[0]).toBe(Math.round(def * 0.7));
    expect(on.enemy[1]).toBeCloseTo(res * 0.7, 9);
    expect(on.assumptions).toEqual(["“见衡”按『失衡后 10 秒内』一直成立算"]);
  });

  test("溃决之手：勾了报未支持，没勾列进忽略", () => {
    // 只留带勾选项的那条；「生命 20% 以下强制击败」是另一条，一直报未支持
    const hand = (conditionOn?: boolean) => {
      const relic = real("rogue_3_relic_hand_3", conditionOn === undefined ? {} : { conditionOn });
      const buffs = relic.buffs
        .filter((b: Any) => b.blackboard.some((bb: Any) => bb.valueStr === "rogue_3_dmgScaleViaTargetHpRatio"))
        .map((b: Any) => ({ ...b, blackboard: b.blackboard.filter((bb: Any) => bb.key !== "selector.sub_profession") }));
      return run([{ ...relic, buffs }]);
    };
    expect(hand(false)).toMatchObject({ ...NOTHING, ignored: ["溃决之手：条件没有勾选：目标只剩约 20% 生命"] });
    // 默认就是勾上的
    expect(hand()).toMatchObject({ ...NOTHING, unsupported: ["溃决之手：伤害倍率没有算进结果"] });
  });

  test("干员当前生命：拿全部选中的藏品来定，吃不到的列进忽略，和公式一致", () => {
    const [tonic, stim, cocoa] = ["rogue_2_relic_fight_140", "rogue_2_relic_fight_141", "rogue_6_relic_fight_14"];
    const check = (relics: Any[], expected: { atkMul: number; speed: number; assumptions: string[]; ignored: string[] }) => {
      const got = run(relics);
      expect(got).toMatchObject({ ...expected, atkMul: expect.closeTo(expected.atkMul, 9), unsupported: [] });
      expect(got.atkMul).toBeCloseTo(got.formulaAtkMul, 9);
      expect(got.speed).toBe(got.formulaSpeed);
    };
    check([real(tonic)], { atkMul: 0.3, speed: 0, assumptions: ["古乔治营养原浆按干员一直是满血算"], ignored: [] });
    check([real(stim)], { atkMul: 0, speed: 60, assumptions: ["紧急活性剂按干员一直是 30% 生命算"], ignored: [] });
    check([real(cocoa)], { atkMul: 1.5, speed: 0, assumptions: ["热辣可可按干员一直是 30% 生命算"], ignored: [] });
    // 两类同带，默认按满血
    check([real(tonic), real(stim)], {
      atkMul: 0.3,
      speed: 0,
      assumptions: ["古乔治营养原浆按干员一直是满血算"],
      ignored: ["紧急活性剂：干员现在按满血算，这件没有加成"],
    });
    const low = { hpState: "low" };
    check([real(tonic, low), real(stim, low)], {
      atkMul: 0,
      speed: 60,
      assumptions: ["紧急活性剂按干员一直是 30% 生命算"],
      ignored: ["古乔治营养原浆：干员现在按 30% 生命算，这件没有加成"],
    });
    // 只对别的职业生效的满血类：它自己与这名干员无关，被过滤掉，但仍然参与「没选过时按哪一头」的判断
    const sniperTonic = real(tonic);
    sniperTonic.buffs = structuredClone(sniperTonic.buffs);
    sniperTonic.buffs[0].blackboard.find((bb: Any) => bb.key === "selector.profession").valueStr = "sniper";
    check([sniperTonic, real(stim)], { atkMul: 0, speed: 0, assumptions: [], ignored: ["紧急活性剂：干员现在按满血算，这件没有加成"] });
  });

  test("给了当前这名干员的 7 件：按什么情况算写进假设；职业不对的不算也不报", () => {
    const claw = (layer: number) => real("rogue_6_relic_assign_1", { layer });
    const claw3 = run([claw(3)], "PIONEER");
    expect(claw3).toMatchObject({ unsupported: [], ignored: [], assumptions: ["钝爪-新典训按已经叠了 3 层算"] });
    expect(claw3.atkMul).toBeCloseTo(0.3, 12);
    // 填多了按上限算，假设里写的也是实际算的层数
    expect(run([claw(9)], "PIONEER").assumptions).toEqual(["钝爪-新典训按已经叠了 6 层算"]);
    expect(run([claw(9)], "PIONEER").atkMul).toBeCloseTo(0.6, 12);
    for (const id of ["rogue_6_relic_assign_1", "rogue_6_relic_assign_2", "rogue_6_relic_assign_8"])
      expect(run([real(id)]), id).toMatchObject({ ...NOTHING, enemy: run([]).enemy });

    const [def, res] = run([]).enemy;
    const cane = run([real("rogue_6_relic_assign_2")], "CASTER");
    expect([cane.enemy, cane.assumptions]).toEqual([[def, Math.max(res - 25, 0)], ["断杖-新典训按已经叠了 5 层算"]]);
    const pillar = run([real("rogue_6_relic_assign_8")], "SUPPORT");
    expect(pillar.enemy[0]).toBe(Math.round(def * 0.6));
    expect(pillar.assumptions).toEqual(["支柱-新典训按敌人在这名辅助的攻击范围内算"]);
    // 支柱-枯法是同一个键，场上有别的辅助就行，当前干员不是辅助也算
    const wither = run([real("rogue_1_relic_p30")]);
    expect(wither.enemy[0]).toBe(Math.round(def * 0.8));
    expect(wither.assumptions).toEqual(["支柱-枯法按敌人在辅助的攻击范围内算"]);

    expect(run([real("rogue_6_relic_assign_11")])).toMatchObject({ ...NOTHING, atkMul: 0.5, assumptions: ["“老妈的鼓励”按首次部署期间算"] });
    expect(run([real("rogue_6_relic_assign_10")])).toMatchObject({
      ...NOTHING,
      unsupported: ["指中狼：禁用技能、攻击力和攻击速度没有算进结果"],
    });
    // 疗养礼品卡、发泡胶是普通的属性键，本来就收
    expect(run([real("rogue_6_relic_assign_9")])).toMatchObject({ ...NOTHING, speed: 50 });
    expect(run([real("rogue_6_relic_assign_12")])).toMatchObject({ ...NOTHING, speed: -50 });
  });

  test("随机给一名干员的：按给了这名干员算，层数照填的，和公式一致；召唤物不吃", () => {
    const cases: [relic: Any, mul: { atk: number; def: number; maxHp: number }, assumption: string][] = [
      [real("rogue_1_relic_m10"), { atk: 1, def: 0, maxHp: 1 }, "“刀舞”按给了这名干员算"],
      [real("rogue_4_relic_fight_4", { layer: 10 }), { atk: 0.5, def: 0.5, maxHp: 0.5 }, "佣兵的饰物按给了这名干员算"],
      // 这两件没有写职业，不能因此也算给召唤物
      [real("rogue_5_relic_return_7", { layer: 3 }), { atk: 0.6, def: 0.6, maxHp: 0 }, "生还者合约按给了这名干员算"],
      [real("rogue_3_relic_fight_8"), { atk: 1, def: 1, maxHp: 1 }, "凝冰砥石按给了这名干员算"],
    ];
    for (const [relic, mul, assumption] of cases) {
      const got = run([relic]);
      expect(got).toMatchObject({ ...NOTHING, assumptions: [assumption] });
      for (const key of ["atk", "def", "maxHp"] as const) {
        expect(got.outerMul[key], relic.name).toBeCloseTo(mul[key], 9);
        expect(got.formulaOuterMul[key], relic.name).toBeCloseTo(mul[key], 9);
      }
      expect(asTokenRelic(relic).buffs.filter((buff) => /random_target/.test(buff.key)), relic.name).toEqual([]);
    }
    // 只改部署费用的，和输出无关
    expect(run([real("rogue_5_relic_final_4")])).toMatchObject({ outerMul: { atk: 0, def: 0, maxHp: 0 }, assumptions: [], ignored: ["墨化残碑：不影响站桩输出：addition@cost"] });
  });

  /** [藏品 id, 名字, 引擎输入里比不带时多了什么]。没写的就是没有变 */
  const SINGLE: [id: string, name: string, gain: Record<string, number>][] = [
    ["rogue_4_relic_fight_20", "无惧之刃", { "outer.atk": 0.5, "outer.def": 0.5 }],
    ["rogue_5_relic_return_9", "无惧之刃", { "outer.atk": 0.5, "outer.def": 0.5 }],
    ["rogue_5_relic_fight_7", "长明灯引", { atkMul: 0.5 }],
    ["rogue_5_relic_cardg_1", "四方绘料", { defMul: 0.5, maxHpMul: 0.5 }],
    ["rogue_5_relic_cardg_2", "四时丹青毫", { atkMul: 0.5 }],
    ["rogue_5_relic_cardg_5", "艺影", { atkMul: 0.3, baseSpeed: 30, relicAttackSpeedAdd: 30, initSp: 10 }],
    ["rogue_5_relic_cardg_6", "商影", { defMul: 0.5, maxHpMul: 0.5 }],
    ["rogue_6_relic_cargo_10", "同行者", { atkMul: 0.4, defMul: 0.4, maxHpMul: 0.4 }],
  ];
  /** 带上一件藏品，干员本人和各个召唤物的加成、技力各变了多少 */
  const gainsOf = (id: string) => {
    const flat = ({ outer, ...rest }: Any) => ({ ...rest, ...Object.fromEntries(Object.entries(outer.mul).map(([k, v]) => [`outer.${k}`, v])), damageScale: 0 });
    const unit = ({ base, skill }: Any, modifiers: Any): Record<string, number> => ({ ...flat(modifiers), baseSpeed: base.attackSpeed, initSp: skill?.initSp ?? 0 });
    const [none, input] = [calculator.build(), calculator.build({ extraRelics: [real(id)] })];
    const minus = (now: Record<string, number>, was: Record<string, number>) =>
      Object.fromEntries(Object.keys(now).flatMap((k) => (now[k] === was[k] ? [] : [[k, Math.round((now[k] - was[k]) * 1e6) / 1e6]])));
    const tokens = Object.entries(input.operator.tokens ?? {}).map(([token, t]) => minus(unit(t, t.modifiers), unit(none.operator.tokens![token], none.operator.tokens![token].modifiers)));
    return { own: minus(unit(input.operator, input.modifiers), unit(none.operator, none.modifiers)), tokens, input };
  };

  test("只给某一名干员的 7 种：当作给了当前这名，局内、局外各进各的，面板和伤害一样，不报没有算", async () => {
    await calculator.prepare(svrash);
    for (const [id, name, gain] of SINGLE) {
      const { own, input } = gainsOf(id);
      expect([id, own]).toEqual([id, gain]);
      expect(input, id).not.toHaveProperty("panelModifiers");
      expect(input.notices.unsupported, id).toEqual([]);
      expect(input.notices.assumptions.map(({ message }) => message)).toEqual([`${name}按给了这名干员算`]);
    }
  });

  test("黑流树海手写的主题机制没有效果键：属性照收；不认识的键照样报未支持", async () => {
    const { getRogue6Scraps, getRogue6Utopias, getRogue6Variations } = await import("~/modules/Tool/DamageCalculator/TopicSpecSection/components/use-rogue6-topic-spec-items");
    const items = [...getRogue6Utopias(15), ...getRogue6Variations(), ...getRogue6Scraps({} as Any)];
    const pick = (...names: string[]) => names.map((name) => ({ ...items.find((item) => item.name === name)!, userActive: true }));
    const build = (topicItems: Any[]) => buildEngineInput(calculator.state({ topicItems }));
    const zero = build([]).modifiers;
    const { modifiers, notices } = build(pick("“希望的沃土”", "白模鸟", "涂装黎博利", "“孤立石林”（攻速+30）"));
    const formula = CalculatorHelper.analyzeTopicSpec({ ...calculator.state(), topicSpecItems: pick("“希望的沃土”") }, CalculatorHelper.createAdditionContext());
    expect(modifiers.outer.mul.atk - zero.outer.mul.atk).toBeCloseTo(formula.relic_rune_mul.atk.calculate() - 1, 9);
    expect(modifiers.outer.mul.atk).toBeGreaterThan(zero.outer.mul.atk);
    expect(modifiers.relicAttackSpeedAdd - zero.relicAttackSpeedAdd).toBe(50 + 35 + 30);
    expect([notices.unsupported, notices.assumptions]).toEqual([[], []]);
    // 用户勾上就是「方向不同」，写进假设。减的攻击力在局内，和天赋、技能的百分比相加
    const dune = build(pick("“倾斜沙丘”"));
    expect([dune.modifiers.outer.mul.atk - zero.outer.mul.atk, dune.modifiers.atkMul - zero.atkMul]).toEqual([0, -0.5]);
    expect(dune.notices.assumptions.map(({ id, message }) => [id, message])).toEqual([
      ["relicAssumption.“倾斜沙丘”", "“倾斜沙丘”按部署方向和沙尘暴不同算"],
    ]);
    const odd = { ...pick("白模鸟")[0], buffs: [{ key: "", blackboard: [{ key: "没见过的", value: 1, valueStr: null }] }] };
    expect(build([odd]).notices.unsupported.map(({ message }) => message)).toEqual(["有一部分效果没有算进结果"]);
  });

  test("傀影的国王的新枪：键和别的主题不同，同样按目标生命是 1 算", () => {
    expect(run([real("rogue_1_relic_sp01")])).toMatchObject({ ...NOTHING, speed: 50, formulaSpeed: 50, assumptions: ["国王的新枪按目标生命一直是 1 算"] });
  });

  test("国王套：标记不报未支持，冠冕按全部选中的藏品数件数，和公式一致", () => {
    for (const [crown, ring, crystal] of [
      ["rogue_2_relic_fight_146", "rogue_2_relic_grace_77", "rogue_2_relic_grace_78"],
      ["rogue_3_relic_legacy_170", "rogue_3_relic_legacy_163", "rogue_3_relic_legacy_173"],
    ]) {
      const three = run([real(crown), real(ring), real(crystal)]);
      expect([three.atkMul, three.formulaAtkMul]).toEqual([1.5, 1.5]);
      expect(three.assumptions).toEqual(["诸王的冠冕按目标生命一直是 1 算"]);
      expect(three.unsupported).toEqual([]);
      expect(three.ignored).toEqual(["“国王的护戒”：把目标生命换成护盾，和伤害无关"]);
      const two = run([real(crown), real(crystal)]);
      expect([two.atkMul, two.formulaAtkMul, two.unsupported]).toEqual([0.5, 0.5, []]);
    }
  });

  test("国王的新枪、枝条、延伸：和冠冕同一个前提，收下并带假设；圆饼只加阻挡数，不提假设", () => {
    const gains = (id: string) => {
      const state = calculator.state({ extraRelics: [real(id)] });
      const formula = CalculatorHelper.analyzeRelics(state).in_game_buff_add;
      const { modifiers, notices } = buildEngineInput(state);
      expect([modifiers.attackSpeedAdd, modifiers.spRecoveryPerSecAdd], id).toEqual([formula.attack_speed.calculate(), formula.sp_recovery_per_sec.calculate()]);
      const text = (kind: keyof typeof notices) => notices[kind].map((n) => n.message);
      return [modifiers.attackSpeedAdd, modifiers.spRecoveryPerSecAdd, text("assumptions"), text("unsupported"), text("ignored")];
    };
    expect(gains("rogue_2_relic_fight_122")).toEqual([50, 0, ["国王的新枪按目标生命一直是 1 算"], [], []]);
    expect(gains("rogue_2_relic_fight_145")).toEqual([0, 0.5, ["国王的枝条按目标生命一直是 1 算"], [], []]);
    // 延伸的回血被 `disallowedValueStrs` 停掉，照旧不算；和伤害无关，不报
    expect(gains("rogue_5_relic_return_25")).toEqual([0, 0.5, ["国王的延伸按目标生命一直是 1 算"], [], ["生命回复"]]);
    expect(gains("rogue_3_relic_legacy_168")).toEqual([0, 0, [], [], ["不影响站桩输出：阻挡数"]]);
  });

  test("国王的枝条：攻回技能上引擎不会用每秒回技力，照实报没有算", () => {
    const state = calculator.state({ extraRelics: [real("rogue_2_relic_fight_145")] });
    const { skill } = state.charInput;
    const charInput = { ...state.charInput, skill: { ...skill, spData: { ...skill.spData, spType: "INCREASE_WHEN_ATTACK" } } } as Any;
    const { modifiers, notices } = buildEngineInput({ ...state, charInput });
    expect([modifiers.spRecoveryPerSecAdd, notices.assumptions]).toEqual([0, []]);
    expect(notices.unsupported.map((n) => n.message)).toEqual(["定时回复技力只在自然回复的技能上算，这个技能不是，没有算进结果"]);
  });

  test("魔王套的标记不报；低血直接击败、目标生命换护盾的理由里没有内部键名", () => {
    const mark = relic("王命凡形", "global_buff_normal", { key: "rogue_4_relic_mark[LordOfFiends_suit]" });
    expect(run([mark])).toMatchObject(NOTHING);
    const kill = relic("扼喉之手", "global_buff_normal", { key: "rogue_2_extra_damage[pure]", hp_ratio: 0.2, damage: 999999 });
    expect(run([kill])).toMatchObject({ ...NOTHING, unsupported: ["扼喉之手：敌人生命低于一定比例时直接击败没有算进结果"] });
  });

  test("召唤物：勾选项说的是干员本人，不给它；冠冕写着所有我方单位的给，写明职业的（界园）不给", async () => {
    await calculator.prepare(wisdel);
    const shadow = (relics: Any[]) => {
      const { operator, modifiers, notices } = calculator.build({ extraRelics: relics });
      return { own: modifiers.atkMul, token: operator.tokens![SHADOW].modifiers.atkMul, note: notices.assumptions.find((n) => n.id === "tokenRelics")!.message };
    };
    const ribbon = shadow([real("rogue_1_relic_q33")]);
    expect([ribbon.own, ribbon.token]).toEqual([1, 0]);
    expect(ribbon.note).toBe(
      "藏品给魂灵之影的加成：不限职业的算，写明职业、部署位的不算，写明给召唤物的算。没有逐件核对，个别藏品可能有出入。要勾选条件的加成只给干员本人",
    );
    const suit = shadow([real("rogue_2_relic_fight_146"), real("rogue_2_relic_grace_77"), real("rogue_2_relic_grace_78")]);
    expect([suit.own, suit.token]).toEqual([1.5, 1.5]);
    expect(suit.note).not.toContain("勾选");
    const sui = shadow([real("rogue_5_relic_return_26")]);
    expect([sui.own, sui.token]).toEqual([0.4, 0]);
    // 新枪、枝条同样按数据里的职业限制判断：水月的新枪写「所有我方单位」，界园的新枪和各主题的枝条、延伸写了职业
    const gun = (id: string) => {
      const { operator, modifiers } = calculator.build({ extraRelics: [real(id)] });
      const token = operator.tokens![SHADOW].modifiers;
      return [modifiers.attackSpeedAdd, token.attackSpeedAdd, token.spRecoveryPerSecAdd];
    };
    expect(gun("rogue_2_relic_fight_122")).toEqual([50, 50, 0]);
    expect(gun("rogue_5_relic_return_23")).toEqual([50, 0, 0]);
    expect(gun("rogue_2_relic_fight_145")).toEqual([0, 0, 0]);
  });

  test("只给某一名干员的 7 种：召唤物没有吃到；长明灯引只给地面干员，远程位的不算，也不提示", async () => {
    await calculator.prepare(wisdel);
    for (const [id, name, gain] of SINGLE) {
      const { own, tokens, input } = gainsOf(id);
      expect([id, tokens]).toEqual([id, [{}]]);
      const melee = name === "长明灯引";
      expect([id, own]).toEqual([id, melee ? {} : gain]);
      const { unsupported, ignored, assumptions } = input.notices;
      if (melee) expect([unsupported, ignored, assumptions.filter(({ message }) => message.includes(name))]).toEqual([[], calculator.build().notices.ignored, []]);
    }
  });
});

describe("适配层：召唤物的数据", () => {
  let calculator: Calculator;
  beforeAll(async () => {
    calculator = await createCalculator();
  }, 60_000);

  test("面板、技能取自 token_table，和干员用同一个精英阶段、等级", async () => {
    const { operator } = await calculator.prepare(wisdel);
    expect(operator.tokens).toEqual({
      [SHADOW]: {
        name: "魂灵之影",
        base: { atk: 777, baseAttackTime: 1, attackSpeed: 100, spRecoveryPerSec: 1, maxHp: expect.any(Number) },
        maxDeployCount: 3,
        modifiers: expect.objectContaining({ atkMul: 0, spRecoveryPerSecAdd: 0 }),
        skill: { id: "sktok_wisdel_wward", spCost: 5, initSp: 0, blackboard: { sluggish: 1, sp_min: 0, sp_max: 3 } },
      },
    });
    const { token_table } = JSON.parse(fs.readFileSync("test/DamageCalculator/data/engine-validation/backend-bundle.json", "utf8")).ext;
    const atk = (phase: number, level: number) => pickTokenFrame(token_table[SHADOW], phase, level)!.atk;
    expect([atk(0, 1), atk(0, 50), atk(1, 80), atk(2, 1), atk(2, 90)]).toEqual([385, 521, 660, 660, 777]);
    // 中间的等级和干员一样插值；超出召唤物自己的范围夹住
    expect([atk(2, 45), atk(2, 120), atk(5, 90)]).toEqual([718, 777, 777]);
    // 清单里没有点名召唤物的干员不带这一项
    expect((await calculator.prepare(loadSample("维娜·维多利亚三技能打高普尼克"))).operator).not.toHaveProperty("tokens");
  });

  test("召唤物的技能跟着干员的技能走", () => {
    const own = { skills: [1, 2, 3].map((n) => ({ skillId: `skchr_x_${n}` })) } as Any;
    const tokenOf = (...ids: (string | null)[]) => ({ skills: ids.map((skillId) => ({ skillId })) }) as Any;
    expect([1, 2, 3].map((n) => tokenSkillId(own, tokenOf("a", "b", "c"), `skchr_x_${n}`))).toEqual(["a", "b", "c"]);
    // 只有二技能的时候有技能
    expect([1, 2, 3].map((n) => tokenSkillId(own, tokenOf(null, "b", null), `skchr_x_${n}`))).toEqual([undefined, "b", undefined]);
    // 比干员少的取第一个；一个都没有
    expect(tokenSkillId(own, tokenOf("a"), "skchr_x_3")).toBe("a");
    expect(tokenSkillId(own, {} as Any, "skchr_x_3")).toBeUndefined();
  });

  test("敌人的攻击间隔把攻速算进去；免疫沉睡的才发那一项", async () => {
    await calculator.prepare(wisdel);
    const state = calculator.state();
    const enemyOf = (attributes: Any) => buildEngineInput({ ...state, enemyBase: { ...state.enemyBase, attributes: { ...state.enemyBase.attributes, ...attributes } } }).enemy;
    expect(enemyOf({ baseAttackTime: 3.5, attackSpeed: 100, sleepImmune: false })).toMatchObject({ attackIntervalSec: 3.5 });
    expect(enemyOf({ sleepImmune: false })).not.toHaveProperty("sleepImmune");
    expect(enemyOf({ baseAttackTime: 3, attackSpeed: 150, sleepImmune: true })).toMatchObject({ attackIntervalSec: 2, sleepImmune: true });
    expect(enemyOf({ baseAttackTime: 0 })).not.toHaveProperty("attackIntervalSec");
  });

  test("木桩统一按 2 秒打一下，不看它带着的攻击间隔", async () => {
    await calculator.prepare(wisdel);
    const state = calculator.state();
    const dummyWith = (baseAttackTime: number) =>
      buildEngineInput({ ...state, enemyBase: { ...state.enemyBase, id: "enemy_000_dummy", name: "木桩", attributes: { ...state.enemyBase.attributes, baseAttackTime } } }).enemy;
    // 自带的是 1，复制高普尼克得来的是 3.5
    for (const own of [1, 3.5, 0]) expect(dummyWith(own)).toMatchObject({ id: "enemy_000_dummy", attackIntervalSec: 2 });
  });

  test("敌人的重量只给天赋看重量的干员发", async () => {
    expect((await calculator.prepare(wisdel)).enemy).not.toHaveProperty("weight");
    const angelina = { ...wisdel, operator: { ...wisdel.operator, id: "char_1015_aglna2", name: "予愿安洁莉娜", skillId: "skchr_aglna2_2" } };
    // 高普尼克重量 4
    expect((await calculator.prepare(angelina)).enemy).toMatchObject({ weight: 4 });
    // 精零还没有那个天赋
    expect((await calculator.prepare({ ...angelina, operator: { ...angelina.operator, phase: 0, level: 1, skillId: "skchr_aglna2_1", skillLevel: 1, potential: 0 } })).enemy).not.toHaveProperty("weight");
  });

  test("防御的初始值和加成的倍率：藏品、难度不算进初始值，直接改基础属性的算进去；没有加成就不发", async () => {
    await calculator.prepare(wisdel);
    const state = calculator.state();
    const enemyOf = (buffs: [string, Any][], enemy: Any = {}) => {
      const extra = buffs.map(([key, bb], i) => ({ ...relic(`改防御的${i}`, key, bb), layer: 1 }));
      return buildEngineInput({ ...state, relics: [...state.relics, ...extra] as Any, enemyBase: { ...state.enemyBase, ...enemy, attributes: { ...state.enemyBase.attributes, def: 450 } } }).enemy;
    };
    const down = ["global_buff_normal", { key: "enemy_def_down", def: -0.21 }] as [string, Any];
    const plain = enemyOf([]);
    expect(plain.def).toBe(450);
    expect(plain).not.toHaveProperty("baseDef");
    expect(plain).not.toHaveProperty("defMul");
    const fish = enemyOf([down]);
    expect(fish).toMatchObject({ def: 356, baseDef: 450 });
    expect(fish.defMul).toBeCloseTo(0.79, 10);
    // 木桩的防御是手填的，什么加成都不吃
    const dummy = enemyOf([down], { name: "木桩" });
    expect(dummy.def).toBe(450);
    expect(dummy).not.toHaveProperty("baseDef");
    expect(dummy).not.toHaveProperty("defMul");
  });


  test("带哪几种召唤物由调用方给：没点名的不带，表里没有的跳过", async () => {
    await calculator.prepare(wisdel);
    const state = calculator.state();
    expect(state.tokenIds).toEqual([SHADOW]);
    expect(buildEngineInput({ ...state, tokenIds: [] }).operator).not.toHaveProperty("tokens");
    expect(Object.keys(buildEngineInput({ ...state, tokenIds: ["token_none", SHADOW] }).operator.tokens!)).toEqual([SHADOW]);
  });
});

describe("适配层：电弧的召唤物", () => {
  let calculator: Calculator;
  beforeAll(async () => {
    calculator = await createCalculator();
  }, 60_000);

  test("三种召唤物的面板都取自 token_table；攻速藏品也加给它们，场景选项原样进输入", async () => {
    const { operator, scenario } = await calculator.prepare(loadSample("电弧二技能打高普尼克"), { scenario: { summonsInReach: 0 } });
    expect(scenario.summonsInReach).toBe(0);
    const panel = Object.values(operator.tokens!).map(({ name, base, maxDeployCount }) => [name, base.atk, base.baseAttackTime, base.attackSpeed, maxDeployCount]);
    expect(panel).toEqual([["戴乌", 471, 1.2, 100, 3], ["赛柯", 773, 1.8, 100, 3], ["桑特拉", 741, 1.3, 100, 3]]);
    const speed = calculator.build({ extraRelics: [relic("攻速", "char_attribute_add", { attack_speed: 25 })] });
    expect(speed.operator.base.attackSpeed).toBe(125);
    expect(Object.values(speed.operator.tokens!).map((token) => token.base.attackSpeed)).toEqual([125, 125, 125]);
  });
});
