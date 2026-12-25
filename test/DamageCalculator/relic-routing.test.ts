/**
 * 回归测试：傀影 / 水月 / 萨米里「算得出但算错」的藏品。
 *
 * 这些藏品原先都能在面板上显示出加成，所以看起来是「已适配」，但效果打错了对象或用错了数值：
 * 敌方增益算成我方增益、只对领袖的加成打到全体敌人、二选一的两组数值同时生效、
 * 对敌人的减益减到了干员自己身上、召唤物的加成加到了干员本体上。
 *
 * 末尾两组来自全主题分诊（data/relic-triage.json）：「该算而没算」补上的藏品，以及覆盖探针看不出、但确实生效的藏品。
 *
 * 夹具 data/relic-routing.json 是这些藏品在解包里的 buff 原文。
 */
import { beforeAll, describe, expect, test } from "vitest";
import { CalculatorHelper } from "~/modules/Tool/DamageCalculator/calculator";
import type { BuffContext } from "~/modules/Tool/DamageCalculator/calculator/buff-context";
import { ExpressionGroupNode } from "~/modules/Tool/DamageCalculator/calculator/ast";
import { getCalculatorImpl } from "~/modules/Tool/DamageCalculator/calculator/impls";
import type { CharInput } from "~/stores/damageCalculator/calcTypes";
import { wrapRelicData } from "~/stores/damageCalculator/calcUtils/relicUtils";
import type { CalculatorInput, CharData, EnemyData, RelicDataExt, RelicWrapper, StageData } from "~/types/gameData";
import fixture from "./data/relic-routing.json";

beforeAll(() => {
  const noop = () => {};
  console.log = noop;
  console.group = noop;
  console.groupCollapsed = noop;
  console.groupEnd = noop;
});

const relics = fixture.relics as unknown as Record<string, RelicDataExt>;

function enemy(levelType: "NORMAL" | "ELITE" | "BOSS"): EnemyData {
  return {
    id: "enemy_generic",
    level: 0,
    name: { m_defined: true, m_value: "enemy_generic" },
    levelType: { m_defined: true, m_value: levelType },
    enemyTags: { m_defined: true, m_value: [] },
  } as unknown as EnemyData;
}

function char(profession: string, subProfessionId = "x", position = "MELEE"): CharData {
  return { name: "测试干员", profession, subProfessionId, position } as unknown as CharData;
}

/** 应用一件藏品，返回所有偏离初始值的槽位 */
function apply(
  id: string,
  input: { enemyData?: EnemyData; charData?: CharData; charInput?: CharInput; stage?: string; layer?: number; conditionOn?: boolean; withRelics?: string[] },
) {
  const context: BuffContext = CalculatorHelper.createAdditionContext();
  const wrap = (relicId: string) =>
    ({ ...relics[relicId], layer: input.layer ?? 1, conditionOn: input.conditionOn, userActive: true }) as unknown as RelicDataExt & RelicWrapper;
  const relic = wrap(id);
  CalculatorHelper.applyRelic(
    {
      relic,
      relics: [relic, ...(input.withRelics ?? []).map(wrap)],
      enemyData: input.enemyData,
      charData: input.charData,
      charInput: input.charInput,
      stageData: input.stage ? ({ id: input.stage, isBoss: false } as unknown as StageData) : undefined,
    },
    context,
  );
  const base = CalculatorHelper.createAdditionContext() as unknown as Record<string, Record<string, unknown>>;
  const out: Record<string, number> = {};
  for (const [zone, slots] of Object.entries(context)) {
    if (!slots || typeof slots !== "object" || Array.isArray(slots)) continue;
    for (const [key, node] of Object.entries(slots as Record<string, unknown>)) {
      if (!(node instanceof ExpressionGroupNode)) continue;
      const value = node.calculate();
      if (value !== (base[zone][key] as ExpressionGroupNode).calculate()) out[`${zone}.${key}`] = Math.round(value * 1e6) / 1e6;
    }
  }
  return out;
}

const ENEMY_ATK = "in_game_buff_final_mul.enemy_atk";
const ENEMY_DEF = "in_game_buff_final_mul.enemy_def";
const ENEMY_HP = "in_game_buff_final_mul.enemy_max_hp";

describe("rogue_1", () => {
  test("乌萨斯弯刀（重铸）：加的是敌人，不是我方；每叠一层再 +5%，上限 6 层", () => {
    const id = "rogue_1_relic_c07";
    expect(apply(id, { enemyData: enemy("NORMAL"), charData: char("WARRIOR"), layer: 0 })).toEqual({
      [ENEMY_ATK]: 1.35,
      [ENEMY_DEF]: 1.35,
      [ENEMY_HP]: 1.35,
    });
    // 进一层 +2 层：+45%
    expect(apply(id, { enemyData: enemy("BOSS"), layer: 2 })[ENEMY_HP]).toBe(1.45);
    expect(apply(id, { enemyData: enemy("BOSS"), layer: 99 })[ENEMY_HP]).toBe(1.65);
  });

  test("维多利亚王冠：领袖的额外加成只给领袖", () => {
    const id = "rogue_1_relic_c02";
    expect(apply(id, { enemyData: enemy("NORMAL") })).toEqual({ [ENEMY_ATK]: 1.3, [ENEMY_DEF]: 1.3, [ENEMY_HP]: 1.3 });
    expect(apply(id, { enemyData: enemy("ELITE") })).toEqual({ [ENEMY_ATK]: 1.3, [ENEMY_DEF]: 1.3, [ENEMY_HP]: 1.3 });
    expect(apply(id, { enemyData: enemy("BOSS") })).toEqual({
      [ENEMY_ATK]: 1.495, // 1.3 × 1.15
      [ENEMY_DEF]: 1.495,
      [ENEMY_HP]: 1.69, // 1.3 × 1.3
    });
  });

  test("维多利亚王冠（重铸）：两组领袖加成二选一，按未编满 8 种职业计", () => {
    const id = "rogue_1_relic_c08";
    expect(apply(id, { enemyData: enemy("NORMAL") })).toEqual({ [ENEMY_ATK]: 1.35, [ENEMY_DEF]: 1.35, [ENEMY_HP]: 1.35 });
    expect(apply(id, { enemyData: enemy("BOSS") })).toEqual({
      [ENEMY_ATK]: 1.62, // 1.35 × 1.2
      [ENEMY_DEF]: 1.62,
      [ENEMY_HP]: 2.025, // 1.35 × 1.5
    });
  });

  test("支柱-破兵：减的是敌人的攻击力，辅助干员自己的攻击力不变", () => {
    expect(apply("rogue_1_relic_p29", { enemyData: enemy("NORMAL"), charData: char("SUPPORT") })).toEqual({
      [ENEMY_ATK]: 0.85,
    });
  });

  test("支柱-次要战场（召唤物攻击力）、“噤声”（攒层类）不计入", () => {
    expect(apply("rogue_1_relic_p27", { enemyData: enemy("NORMAL"), charData: char("SUPPORT") })).toEqual({});
    expect(apply("rogue_1_relic_n15", { enemyData: enemy("NORMAL"), charData: char("WARRIOR") })).toEqual({});
  });
});

describe("rogue_2", () => {
  test("断杖-破解：减的是敌人的法抗，术师自己的法抗不变", () => {
    expect(apply("rogue_2_relic_fight_155", { enemyData: enemy("ELITE"), charData: char("CASTER") })).toEqual({
      "in_game_buff_add.enemy_magic_resistance": -12,
    });
  });
});

describe("rogue_3", () => {
  test("残弩-连珠：按狙击人数给全体加攻速（最多 8 层），不是只给狙击", () => {
    const id = "rogue_3_relic_book_6";
    expect(apply(id, { charData: char("WARRIOR"), layer: 1 })).toEqual({ "relic_rune_add.attack_speed": 12 });
    expect(apply(id, { charData: char("SNIPER"), layer: 3 })).toEqual({ "relic_rune_add.attack_speed": 36 });
    expect(apply(id, { charData: char("CASTER"), layer: 20 })).toEqual({ "relic_rune_add.attack_speed": 96 });
  });

  test("范式中和仪：是敌人在【国度】里的攻速惩罚，不减我方攻速", () => {
    expect(apply("rogue_3_relic_fight_33", { enemyData: enemy("NORMAL"), charData: char("WARRIOR") })).toEqual({});
  });
});

/**
 * selector.sub_profession 是竖线分隔的列表。按列表判断之后，一批「…之手」第一次对干员生效，
 * 这里逐件锁定它们落在哪个乘区（清单来自改动前后的逐 buff 探针对比）。
 */
describe("子职业列表生效后的「…之手」", () => {
  const ASPD = "relic_rune_add.attack_speed";
  const COST = "relic_rune_add.cost";

  test("极速之手：列表里的子职业攻速 +100（条件型，按最佳情况），其它子职业不生效", () => {
    const id = "rogue_1_relic_p46";
    expect(apply(id, { charData: char("SPECIAL", "executor") })).toEqual({ [ASPD]: 100 });
    expect(apply(id, { charData: char("SPECIAL", "dollkeeper") })).toEqual({ [ASPD]: 100 });
    expect(apply(id, { charData: char("SPECIAL", "hookmaster") })).toEqual({});
  });

  test("积攒之手、开拓之手：只减部署费用", () => {
    expect(apply("rogue_1_relic_p47", { charData: char("PIONEER", "charger") })).toEqual({ [COST]: -12 });
    expect(apply("rogue_1_relic_p47", { charData: char("PIONEER", "bearer") })).toEqual({});
    expect(apply("rogue_6_relic_hand_1", { charData: char("PIONEER", "pioneer") })).toEqual({ [COST]: -6 });
  });

  test("刻勋之手：攻击、生命、攻速都按层数算，上限 99 层", () => {
    const id = "rogue_2_relic_fight_131";
    expect(apply(id, { charData: char("WARRIOR", "musha"), layer: 10 })).toEqual({
      "in_game_buff_mul.atk": 1.1,
      "in_game_buff_mul.max_hp": 1.1,
      [ASPD]: 10,
    });
    expect(apply(id, { charData: char("TANK", "duelist"), layer: 500 })).toEqual({
      "in_game_buff_mul.atk": 1.99,
      "in_game_buff_mul.max_hp": 1.99,
      [ASPD]: 99,
    });
    expect(apply(id, { charData: char("WARRIOR", "lord"), layer: 10 })).toEqual({});
  });

  test("掠食之手：每层攻击、防御 +10%（层数由用户填）", () => {
    expect(apply("rogue_4_relic_hand_1", { charData: char("PIONEER", "tactician"), layer: 3 })).toEqual({
      "in_game_buff_mul.atk": 1.3,
      "in_game_buff_mul.def": 1.3,
    });
    expect(apply("rogue_4_relic_hand_1", { charData: char("PIONEER", "bearer"), layer: 3 })).toEqual({});
  });

  test("诛戮之手：只计增伤 ×2，不把「拥有折戟-避锋时」的再部署 -50% 算进去", () => {
    const id = "rogue_6_relic_hand_2";
    expect(apply(id, { enemyData: enemy("NORMAL"), charData: char("WARRIOR", "fearless") })).toEqual({
      "global_buff_stack.damage_scale_phy": 2,
      "global_buff_stack.damage_scale_mag": 2,
    });
    expect(apply(id, { enemyData: enemy("NORMAL"), charData: char("WARRIOR", "lord") })).toEqual({});
  });

  test("护愈之手、剿袭之手（rogue_6）：没有常驻数值，不计入", () => {
    // 护愈之手是免疫异常状态和屏障；剿袭之手是敌人进入范围时的一次性伤害加 3 秒脆弱（独立伤害 + 时间窗口）
    expect(apply("rogue_6_relic_hand_6", { charData: char("MEDIC", "healer") })).toEqual({});
    expect(apply("rogue_6_relic_hand_7", { enemyData: enemy("NORMAL"), charData: char("CASTER", "mystic") })).toEqual({});
    expect(apply("rogue_6_relic_hand_7", { enemyData: enemy("NORMAL"), charData: char("SNIPER", "longrange") })).toEqual({});
  });

  test("坚御之手、慑空之手、波纹之手（rogue_6）：时间窗口型，暂缓，不计入", () => {
    expect(apply("rogue_6_relic_hand_3", { charData: char("TANK", "protector") })).toEqual({});
    expect(apply("rogue_6_relic_hand_4", { charData: char("SNIPER", "aoesniper") })).toEqual({});
    expect(apply("rogue_6_relic_hand_5", { charData: char("CASTER", "chain"), layer: 5 })).toEqual({});
  });
});

/** 分诊里「该算而没算」、与已注册写法同型的藏品（清单与改动前后的值见 data/relic-should-compute.json） */
describe("分诊补上的藏品", () => {
  const PHY = "global_buff_stack.damage_scale_phy";
  const MAG = "global_buff_stack.damage_scale_mag";
  const spType = (type: string) => ({ skill: { spData: { spType: type } } }) as unknown as CharInput;

  test("残弩-战场依存：只给狙击的自然回复技能 +0.5/秒", () => {
    const id = "rogue_1_relic_p18";
    const time = spType("INCREASE_WITH_TIME");
    expect(apply(id, { charData: char("SNIPER"), charInput: time })).toEqual({
      "in_game_buff_add.sp_recovery_per_sec": 0.5,
    });
    expect(apply(id, { charData: char("CASTER"), charInput: time })).toEqual({});
    expect(apply(id, { charData: char("SNIPER"), charInput: spType("INCREASE_WHEN_ATTACK") })).toEqual({});
  });

  test("断杖-和声：法术增伤 +12% × 场上术师人数，对全体干员生效，溯源名是它自己", () => {
    const id = "rogue_3_relic_book_7";
    expect(apply(id, { charData: char("WARRIOR"), layer: 1 })).toEqual({ [MAG]: 1.12 });
    expect(apply(id, { charData: char("CASTER"), layer: 8 })).toEqual({ [MAG]: 1.96 });
    // 界面的置灰和加成一览都按藏品名匹配；写死成「断杖-波纹」时它在 rogue_3 里不可选
    const context = CalculatorHelper.createAdditionContext();
    const relic = { ...relics[id], layer: 1, userActive: true } as unknown as RelicDataExt & RelicWrapper;
    CalculatorHelper.applyRelic({ relic, relics: [relic] }, context);
    expect(CalculatorHelper.printRelic("断杖-和声", context)).toHaveLength(1);
  });

  test("“阿猛”（rogue_6）：元素损伤 ×2", () => {
    expect(apply("rogue_6_relic_legacy_104", { enemyData: enemy("NORMAL"), charData: char("CASTER") })).toEqual({
      "in_game_buff_final_mul.enemy_damage_scale_ep": 2,
    });
    // 冰中火也带这个 key，但另有一条 enemy_damage_scale[ep]；同一个槽位只写一次，不能变成 1.75 × 1.75
    expect(apply("rogue_6_relic_fight_21", { enemyData: enemy("NORMAL"), charData: char("CASTER") })).toEqual({
      "in_game_buff_final_mul.enemy_damage_scale_ep": 1.75,
    });
  });

  test("Blaze的电锯（rogue_6）：物理、法术增伤 ×2（按最近距离）", () => {
    expect(apply("rogue_6_relic_legacy_123", { enemyData: enemy("NORMAL"), charData: char("SNIPER") })).toEqual({
      [PHY]: 2,
      [MAG]: 2,
    });
  });

  // 这两件的职业选择器在解包里是大写，通用黑板的判断只认小写，所以要确认选了干员之后仍然生效
  test("战术背心、热辣可可：职业选择器是大写，选了干员照样生效", () => {
    for (const profession of ["WARRIOR", "SNIPER", "SPECIAL"]) {
      expect(apply("rogue_6_relic_fight_9", { charData: char(profession) })).toEqual({ [PHY]: 1.4, [MAG]: 1.4 });
      expect(apply("rogue_6_relic_fight_14", { charData: char(profession) })).toEqual({ "in_game_buff_mul.atk": 2.5 });
    }
  });

  test("手镯轮：阻挡敌人时攻击力 +50%", () => {
    expect(apply("rogue_5_relic_legacy_154", { charData: char("WARRIOR") })).toEqual({ "in_game_buff_mul.atk": 1.5 });
  });

  test("紧急活性剂：按 30% 生命时的满加成，前三个主题 +60，rogue_6 +100", () => {
    const ASPD = "in_game_buff_add.attack_speed";
    for (const id of ["rogue_2_relic_fight_141", "rogue_4_relic_legacy_182", "rogue_5_relic_return_19"])
      expect(apply(id, { charData: char("SNIPER") })).toEqual({ [ASPD]: 60 });
    expect(apply("rogue_6_relic_legacy_102", { charData: char("SNIPER") })).toEqual({ [ASPD]: 100 });
  });
});

/**
 * 覆盖探针显示「能算」，但选了干员（或敌人、关卡）之后不生效或算错的藏品。
 * 前后差异用全部藏品逐情形比较确认过，只有下面这些变了（docs/known-issues.md 第二节「已修」的五行）。
 */
describe("选了干员、敌人、关卡之后才暴露的问题", () => {
  const PROFESSIONS = ["WARRIOR", "SNIPER", "TANK", "MEDIC", "SUPPORT", "CASTER", "SPECIAL", "PIONEER"];
  const melee = char("WARRIOR", "x", "MELEE");
  const ranged = char("SNIPER", "x", "RANGED");
  const ASPD = "relic_rune_add.attack_speed";
  const ATK = "in_game_buff_mul.atk";
  const RESPAWN = "relic_rune_mul.respawn_time";

  // 选择器写成 WARRIOR|SNIPER|…、MELEE 的 rogue_6 藏品，列出全部 8 个职业，所以没有「不对应的职业」
  test("选择器是大写：八个职业都生效", () => {
    for (const profession of PROFESSIONS) {
      const charData = char(profession);
      expect(apply("rogue_6_relic_artifact_7", { charData, layer: 50 })).toEqual({ "relic_rune_mul.atk": 1.02, [ATK]: 1.1 });
      expect(apply("rogue_6_relic_artifact_4", { charData, layer: 2 })).toEqual({ [ATK]: 1.2 });
      expect(apply("rogue_6_relic_cargo_16", { charData, layer: 3 })).toEqual({ [ASPD]: 60 });
      expect(apply("rogue_6_relic_cargo_19", { charData, layer: 50 })).toEqual({ "in_game_buff_mul.max_hp": 2.5 });
      expect(apply("rogue_6_relic_artifact_6", { charData })).toEqual({ [RESPAWN]: 0.5 });
    }
  });

  test("羽蛇翁：只给地面干员生命 +20%", () => {
    expect(apply("rogue_6_relic_cargo_17", { charData: melee })).toEqual({ "relic_rune_mul.max_hp": 1.2 });
    expect(apply("rogue_6_relic_cargo_17", { charData: ranged })).toEqual({});
  });

  // utils.ts 的 isBlackboardActiveForChar 里迷迭香单走一条分支：职业对上（或是术师的藏品）就算生效。
  // 原来这条分支不看站位，高台上的她白拿只给近战位、地面干员的藏品；选择器不分大小写之后，羽蛇翁也落进来了
  test("迷迭香：术师的藏品她也吃；只给近战位、地面干员的，她在高台上吃不到", () => {
    const rosmon = { name: "迷迭香", profession: "SNIPER", subProfessionId: "bombarder", position: "RANGED" } as unknown as CharData;
    // 断杖-织法者（rogue_1）：所有【术师】干员的攻击力 +25%
    expect(apply("rogue_1_relic_p22", { charData: rosmon })).toEqual({ "relic_rune_mul.atk": 1.25 });
    expect(apply("rogue_1_relic_p22", { charData: char("CASTER", "x", "RANGED") })).toEqual({ "relic_rune_mul.atk": 1.25 });
    expect(apply("rogue_1_relic_p22", { charData: ranged })).toEqual({});
    // “摘衡”（rogue_5）：所有【近战】干员生命、攻击力 +35%
    expect(apply("rogue_5_relic_custog_1", { charData: rosmon })).toEqual({});
    expect(apply("rogue_5_relic_custog_1", { charData: ranged })).toEqual({});
    expect(apply("rogue_5_relic_custog_1", { charData: melee })).toEqual({ "relic_rune_mul.atk": 1.35, "relic_rune_mul.max_hp": 1.35 });
    // 冰结的躯壳（rogue_3）：近战干员受到伤害后攻速 +40（条件型，按最佳情况）
    expect(apply("rogue_3_relic_fight_4", { charData: rosmon })).toEqual({});
    expect(apply("rogue_3_relic_fight_4", { charData: melee })).toEqual({ [ASPD]: 40 });
    // 羽蛇翁（rogue_6）：选择器是大写
    expect(apply("rogue_6_relic_cargo_17", { charData: rosmon })).toEqual({});
  });

  test("医者-地缘策略：阻挡数加给范围内的地面干员，不是加给医疗自己", () => {
    const BLOCK = "in_game_buff_add.block_cnt";
    expect(apply("rogue_6_relic_book_6", { charData: melee })).toEqual({ [BLOCK]: 1 });
    expect(apply("rogue_6_relic_book_6", { charData: melee, layer: 2 })).toEqual({ [BLOCK]: 2 });
    expect(apply("rogue_6_relic_book_6", { charData: char("MEDIC", "physician", "RANGED") })).toEqual({});
  });

  test("祭日之契：再部署 1.5 是倍率，即 +50%；负数写法（锈刃-可视静谧）照旧是增量", () => {
    expect(apply("rogue_6_relic_final_8", { charData: melee })).toEqual({ [RESPAWN]: 1.5 });
    expect(apply("rogue_6_relic_legacy_77", { charData: char("SPECIAL") })).toEqual({ [RESPAWN]: 0.65 });
  });

  test("“撕咬的渴望”：只持续 2 秒，时间窗口型，暂缓，不计入", () => {
    expect(apply("rogue_6_relic_fight_4", { charData: melee })).toEqual({});
    expect(apply("rogue_6_relic_fight_4", {})).toEqual({});
  });

  test("厄运火杆：攻速跟层数；敌人生命 ×0.6 只在“居民”据点的关卡里，不加到我方", () => {
    const id = "rogue_6_relic_cargo_11";
    const input = { charData: melee, enemyData: enemy("NORMAL"), layer: 2 };
    expect(apply(id, { ...input, stage: "ro6_t_8_b" })).toEqual({ [ASPD]: 20, [ENEMY_HP]: 0.6 });
    // ro6_t_1 是列表里 ro6_t_10、ro6_t_11 的前缀，不能误中
    for (const stage of ["ro6_t_12", "ro6_t_1", "ro6_n_1_1", undefined])
      expect(apply(id, { ...input, stage })).toEqual({ [ASPD]: 20 });
  });

  test("厉-画人间：岁兽残识里攻速 +60，其它关卡 -20", () => {
    const id = "rogue_5_copper_buff_F_26_a";
    expect(apply(id, { charData: melee, stage: "ro5_sv_1" })).toEqual({ [ASPD]: 60 });
    expect(apply(id, { charData: melee, stage: "ro5_n_1_1" })).toEqual({ [ASPD]: -20 });
    expect(apply(id, { charData: melee })).toEqual({ [ASPD]: -20 });
  });

  test("南武盛景：敌人级别是竖线列表，普通、精英、领袖都攻击力 +20%", () => {
    for (const level of ["NORMAL", "ELITE", "BOSS"] as const)
      expect(apply("rogue_5_copper_buff_E_07_a", { charData: melee, enemyData: enemy(level) })).toEqual({ [ENEMY_ATK]: 1.2 });
  });

  test("诸王的冠冕：各主题读自己的数值，满 3 件国王套换第二档", () => {
    for (const [crown, others, base, bonus] of [
      ["rogue_2_relic_fight_146", ["rogue_2_relic_fight_122", "rogue_2_relic_fight_145"], 1.5, 2.5],
      ["rogue_3_relic_legacy_170", ["rogue_3_relic_legacy_164", "rogue_3_relic_legacy_169"], 1.5, 2.5],
      ["rogue_4_relic_legacy_154", ["rogue_4_relic_legacy_150", "rogue_4_relic_fight_7"], 1.5, 2.5],
      ["rogue_5_relic_return_26", ["rogue_5_relic_return_23", "rogue_5_relic_return_25"], 1.4, 1.8],
    ] as Array<[string, string[], number, number]>) {
      expect(apply(crown, { charData: melee })).toEqual({ [ATK]: base });
      expect(apply(crown, { charData: melee, withRelics: others.slice(0, 1) })).toEqual({ [ATK]: base });
      expect(apply(crown, { charData: melee, withRelics: others })).toEqual({ [ATK]: bonus });
    }
  });
});

/** 2026-12-24 复核面板时查出的几处：层数不起作用、敌人的效果算到我方、左右两列各算一遍 */
describe("层数、敌我、左右列", () => {
  const ASPD = "relic_rune_add.attack_speed";
  const ATK_OUT = "relic_rune_mul.atk";
  const DEF_OUT = "relic_rune_mul.def";

  test("老蒲扇、「协议」：层数填编队里符合条件的人数，每层都加一份", () => {
    // [id, 吃得到的职业, 槽位, 1 层, 6 层]
    const cases: Array<[string, string, string, number, number]> = [
      ["rogue_1_relic_n11", "MEDIC", ATK_OUT, 1.1, 1.6], // 老蒲扇：每个不同的职业 +10%
      ["rogue_1_relic_n18", "WARRIOR", ATK_OUT, 1.08, 1.48], // 突击协议-利刃
      ["rogue_1_relic_n19", "PIONEER", DEF_OUT, 1.1, 1.6], // 突击协议-散兵
      ["rogue_1_relic_n20", "TANK", ATK_OUT, 1.08, 1.48], // 堡垒协议-方阵
      ["rogue_1_relic_n21", "SUPPORT", DEF_OUT, 1.1, 1.6], // 堡垒协议-固守
      ["rogue_1_relic_n22", "SNIPER", ATK_OUT, 1.08, 1.48], // 远程协议-遥击
      ["rogue_1_relic_n23", "MEDIC", ASPD, 6, 36], // 远程协议-克敌
      ["rogue_1_relic_n24", "CASTER", ATK_OUT, 1.08, 1.48], // 破坏协议-消除
      ["rogue_1_relic_n25", "SPECIAL", ASPD, 6, 36], // 破坏协议-压制
    ];
    for (const [id, profession, slot, one, six] of cases) {
      expect(apply(id, { charData: char(profession), layer: 1 }), id).toEqual({ [slot]: one });
      expect(apply(id, { charData: char(profession), layer: 6 }), id).toEqual({ [slot]: six });
    }
    expect(apply("rogue_1_relic_n18", { charData: char("CASTER"), layer: 6 })).toEqual({});
  });

  test("家常小炒：基础 +20%，每层再 +10%；基础那一条不跟层数（提交 e0b2a7a 修的就是它）", () => {
    for (const [layer, value] of [[0, 1.2], [1, 1.3], [5, 1.7]])
      expect(apply("rogue_5_relic_explore_3", { charData: char("WARRIOR"), layer })).toEqual({
        [ATK_OUT]: value,
        "relic_rune_mul.max_hp": value,
      });
  });

  test("鸣脊兽、老磨盘：攻速跟层数，封顶是解包的 max_stack_cnt", () => {
    for (const [layer, value] of [[1, 1], [25, 25], [40, 40], [99, 40]])
      expect(apply("rogue_5_relic_legacy_156", { charData: char("SNIPER"), layer })).toEqual({ [ASPD]: value });
    for (const [layer, value] of [[1, 6], [10, 60], [99, 60]])
      expect(apply("rogue_5_relic_legacy_155", { charData: char("TANK"), layer })).toEqual({ [ASPD]: value });
  });

  test("轰鸣之手、碎靶之手：每层 +15%，封顶 10 层；界面的初始层数就是满层，默认结果仍是 +150%", () => {
    for (const [id, charData] of [
      ["rogue_4_relic_hand_6", char("CASTER", "phalanx")],
      ["rogue_2_relic_fight_134", char("CASTER", "splashcaster")],
    ] as Array<[string, CharData]>) {
      expect(apply(id, { charData, layer: 1 })).toEqual({ "in_game_buff_mul.atk": 1.15 });
      expect(apply(id, { charData, layer: 4 })).toEqual({ "in_game_buff_mul.atk": 1.6 });
      expect(apply(id, { charData, layer: 99 })).toEqual({ "in_game_buff_mul.atk": 2.5 });
      const { layer, hasLayer } = wrapRelicData({ ...relics[id], pinyin: "x", rarity: "RARE" } as RelicDataExt);
      expect([hasLayer, layer]).toEqual([true, 10]);
      expect(apply(id, { charData, layer })).toEqual({ "in_game_buff_mul.atk": 2.5 });
    }
  });

  test("河谷祭祈：元素损伤爆发时作用于敌人的效果，不加到我方；爆发没有建模，整件不计", () => {
    expect(apply("rogue_6_relic_fight_22", { charData: char("CASTER"), enemyData: enemy("NORMAL") })).toEqual({});
  });

  test("“见衡”：失衡的敌人防御、法抗 -30%，不减我方防御", () => {
    const id = "rogue_5_relic_custog_7";
    const input = { charData: char("WARRIOR"), enemyData: enemy("NORMAL") };
    expect(apply(id, { ...input, conditionOn: true })).toEqual({
      [ENEMY_DEF]: 0.7,
      "in_game_buff_final_mul.enemy_magic_resistance": 0.7,
    });
    // 取消勾选
    expect(apply(id, { ...input, conditionOn: false })).toEqual({});
    expect(apply(id, { charData: char("WARRIOR"), conditionOn: true })).toEqual({});
  });

  test("襁褓巨龙：前两个探索区域的敌人生命 -50%，不加我方生命", () => {
    const id = "rogue_6_start_3";
    const input = { charData: char("WARRIOR"), enemyData: enemy("NORMAL") };
    for (const stage of ["ro6_n_1_1", "ro6_e_2_6"]) expect(apply(id, { ...input, stage }), stage).toEqual({ [ENEMY_HP]: 0.5 });
    // 事件、狭路相逢等关卡会在好几层出现，关卡 id 看不出是第几层，不计
    for (const stage of ["ro6_n_3_1", "ro6_n_3_1_dlc1", "ro6_b_1", "ro6_t_1", "ro6_duel_1", undefined])
      expect(apply(id, { ...input, stage }), stage).toEqual({});
  });

  test("猎犬咖啡：我方生命、攻击 +30%；「敌人 3% 概率生命 +100%」不加到我方", () => {
    expect(apply("rogue_6_relic_fight_25", { charData: char("WARRIOR"), enemyData: enemy("NORMAL") })).toEqual({
      [ATK_OUT]: 1.3,
      "relic_rune_mul.max_hp": 1.3,
    });
  });

  test("花-驰道长：最左、最右各有一份，一名干员只站得了一列，只算一份", () => {
    const id = "rogue_5_copper_buff_F_09_a";
    const on = { dygmnyTile: true } as CharInput;
    expect(apply(id, { charData: char("WARRIOR"), charInput: on })).toEqual({ "in_game_buff_mul.atk": 1.3, [ASPD]: 30 });
    // 不在化境地块上不生效
    expect(apply(id, { charData: char("WARRIOR"), charInput: { dygmnyTile: false } as CharInput })).toEqual({});
    // 同一个键还有 8 件只给一侧的，左右都要照算
    expect(apply("rogue_5_copper_buff_F_01_a", { charData: char("WARRIOR"), charInput: on })).toEqual({ "in_game_buff_mul.atk": 1.6 }); // 衡-苦寒（最右）
    expect(apply("rogue_5_copper_buff_F_08_a", { charData: char("WARRIOR"), charInput: on })).toEqual({ "in_game_buff_mul.atk": 1.6 }); // 衡-霜雪（最左）
  });
});

/** 覆盖探针只看「单独一件藏品往乘区里写了什么」，下面两件不写乘区，但确实影响结果 */
describe("覆盖探针的假阴性", () => {
  test("国王的铠甲：自己不写乘区，但计入诸王的冠冕的套装件数", () => {
    const crown = "rogue_4_relic_legacy_154";
    const spear = "rogue_4_relic_legacy_150";
    const armor = "rogue_4_relic_fight_7";
    const ATK = "in_game_buff_mul.atk";
    expect(apply(armor, { charData: char("WARRIOR") })).toEqual({});
    expect(apply(crown, { charData: char("WARRIOR"), withRelics: [spear] })).toEqual({ [ATK]: 1.5 });
    expect(apply(crown, { charData: char("WARRIOR"), withRelics: [spear, armor] })).toEqual({ [ATK]: 2.5 });
  });

  test("烟花之手：由干员脚本按名字读取（空弦、寒芒克洛丝），不经过乘区", () => {
    const id = "rogue_4_relic_hand_7";
    expect(apply(id, { charData: char("SNIPER", "fastshot", "RANGED") })).toEqual({});
    for (const [name, skillKey] of [
      ["空弦", "skchr_archet_1"],
      ["寒芒克洛丝", "skchr_kroos2_1"],
    ]) {
      const dps = (relicIds: string[]) =>
        getCalculatorImpl(name)({
          charInput: {
            skillKey,
            skillLevel: 0,
            phaseLevel: 2,
            potential: 0,
            attribute: { atk: 1000 },
            phase: { attributesKeyFrames: [{ data: { atk: 1000, attackSpeed: 100 } }] },
            frameIndex: 0,
            skill: { spData: { spType: "INCREASE_WHEN_ATTACK" } },
            charSpec: [],
          },
          enemyInput: { id: "enemy_generic", name: "x", attributes: { def: 0, magicResistance: 0, damageResistance: 0 } },
          relics: relicIds.map((relicId) => relics[relicId]),
          buffContext: CalculatorHelper.createAdditionContext(),
        } as unknown as CalculatorInput).attack.dps.phy;
      expect(dps([])).toBeGreaterThan(0);
      // 每次命中多出 25% × 攻击力 200% 的伤害；寒芒克洛丝的普攻带天赋暴击期望，比例略低于 1.5，不钉死天赋数值
      const ratio = dps([id]) / dps([]);
      if (name === "空弦") expect(ratio).toBeCloseTo(1.5, 6);
      else expect(ratio).toBeGreaterThan(1.3);
    }
  });
});
