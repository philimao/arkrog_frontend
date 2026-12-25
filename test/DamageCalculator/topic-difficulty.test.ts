/**
 * 主题难度配置的测试。
 *
 * 一、新旧对照：`topics/` 配置 + 通用解释器，与配置化之前的 `analyzeRogueDifficulty`
 *     （冻结在 legacy/analyzeRogueDifficulty.legacy.ts）在 rogue_4 / 5 / 6 上逐槽位数值相等。
 *     有意改动的地方必须写进下面的 `INTENDED_CHANGES`，否则测试失败。
 * 二、配置自检：数组长度、档位键、槽位是否存在等，防止写配置时的静默错误。
 * 三、新主题（rogue_1 / 2 / 3）的手算用例。
 * 四、配置与解包数据一致：难度档数、逐层增幅、局外成长合计、词条出处。
 */
import { beforeAll, describe, expect, test } from "vitest";
import { CalculatorHelper } from "~/modules/Tool/DamageCalculator/calculator/helper";
import { BuffContext } from "~/modules/Tool/DamageCalculator/calculator/buff-context";
import { ExpressionGroupNode } from "~/modules/Tool/DamageCalculator/calculator/ast";
import {
  TOPIC_CONFIGS,
  getLayerOptions,
  getPerLayerCount,
  type DifficultyRule,
} from "~/modules/Tool/DamageCalculator/topics";
import { COUNTED_OBJECT_ENEMIES } from "~/modules/Tool/DamageCalculator/topics/shared";
import { initialCalcGameDataState } from "~/stores/damageCalculator/calcConstants";
import type { RogueInput } from "~/stores/damageCalculator/calcTypes";
import { RogueTopic, type EnemyData } from "~/types/gameData";
import { analyzeRogueDifficultyLegacy } from "./legacy/analyzeRogueDifficulty.legacy";
import unpacked from "./data/topic-unpacked.json";
import { getRogue4DisasterLevel } from "~/modules/Tool/DamageCalculator/topics/rogue_4";
import { getRogue5WrathLevel } from "~/modules/Tool/DamageCalculator/topics/rogue_5";

beforeAll(() => {
  const noop = () => {};
  console.log = noop;
  console.error = noop; // 「科技树加成不存在」在对照里是预期分支
});

function enemy(id: string, levelType: "NORMAL" | "ELITE" | "BOSS"): EnemyData {
  return {
    id,
    level: 0,
    name: { m_defined: true, m_value: id },
    levelType: { m_defined: true, m_value: levelType },
    enemyTags: { m_defined: false, m_value: null },
  } as unknown as EnemyData;
}

/** 把一份 context 里所有槽位算成数字 */
function snapshot(context: BuffContext): Record<string, number> {
  const out: Record<string, number> = {};
  for (const [zone, slots] of Object.entries(context)) {
    if (!slots || typeof slots !== "object" || Array.isArray(slots)) continue;
    for (const [key, node] of Object.entries(slots as Record<string, unknown>)) {
      if (node instanceof ExpressionGroupNode) out[`${zone}.${key}`] = node.calculate();
    }
  }
  return out;
}

function rogueInputOf(
  topic: RogueTopic,
  patch: { difficulty: number; layer: string; tech: string; thoughtLoad?: string },
): RogueInput {
  const input = JSON.parse(JSON.stringify(initialCalcGameDataState.rogueInput)) as RogueInput;
  input.topic = topic;
  Object.assign(input[topic], patch);
  return input;
}

const close = (a: number, b: number) => Math.abs(a - b) <= 1e-12 * Math.max(1, Math.abs(a), Math.abs(b));

/** 新旧两份快照的差异（只列不相等的槽位） */
function diff(oldSnap: Record<string, number>, newSnap: Record<string, number>) {
  const out: Record<string, { old: number; new: number }> = {};
  for (const key of new Set([...Object.keys(oldSnap), ...Object.keys(newSnap)])) {
    if (!close(oldSnap[key], newSnap[key])) out[key] = { old: oldSnap[key], new: newSnap[key] };
  }
  return out;
}

/**
 * 相对旧实现有意改动的地方。每条写明：哪种输入、哪个槽位、为什么。
 * `match` 返回 true 的输入允许出现 `slots` 里列出的槽位差异；其余差异一律算回归。
 */
interface IntendedChange {
  reason: string;
  topic: RogueTopic;
  match: (c: Case) => boolean;
  slots: string[];
}
const ENEMY_ATK = "in_game_buff_final_mul.enemy_atk";
const ENEMY_HP = "in_game_buff_final_mul.enemy_max_hp";
const idIn = (c: Case, ...ids: string[]) => !!c.enemy && ids.includes(c.enemy.id);
const isObject = (c: Case) => idIn(c, ...COUNTED_OBJECT_ENEMIES);
/** 界园里不吃「所有敌人」类词条的单位：雕伥、便符、器物类敌人 */
const isRo5Generic = (c: Case) => !idIn(c, "trap_222_rgdysm", "enemy_2101_dyspll") && !isObject(c);

const INTENDED_CHANGES: IntendedChange[] = [
  {
    reason: "rogue_4：年代之刺与饮泣之刺生命 +20% 在解包里是 N3 的词条，旧实现从 N4 才生效",
    topic: RogueTopic.ROGUE_4,
    match: (c) => c.difficulty === 3 && idIn(c, "trap_760_skztzs", "enemy_2073_skzrck"),
    slots: ["relic_rune_mul.enemy_max_hp"],
  },
  {
    reason: "rogue_4：第七层（无终安息的默认层）旧实现按 1 层算，现在按 7 层",
    topic: RogueTopic.ROGUE_4,
    match: (c) => c.layer === "layer_7" && c.difficulty >= 5,
    slots: [ENEMY_ATK, ENEMY_HP],
  },
  {
    reason: "rogue_5：补上 N16~N18 的逐层增幅（18% / 21% / 25%）",
    topic: RogueTopic.ROGUE_5,
    match: (c) => c.difficulty >= 16 && isRo5Generic(c) && !idIn(c, "enemy_10062_cjblon"),
    slots: [ENEMY_ATK, ENEMY_HP],
  },
  {
    reason: "rogue_5：N14「“岁”的攻击力提升」（至 150%，含“岁躯”）",
    topic: RogueTopic.ROGUE_5,
    match: (c) => c.difficulty >= 14 && idIn(c, "enemy_2119_dyshhj", "enemy_2119_dyshhj_2"),
    slots: [ENEMY_ATK],
  },
  {
    reason: "rogue_4：器物类敌人（铁矛头等）不吃逐层增幅",
    topic: RogueTopic.ROGUE_4,
    match: (c) => c.difficulty >= 5 && isObject(c),
    slots: [ENEMY_ATK, ENEMY_HP],
  },
  {
    reason: "rogue_5：器物类敌人不吃逐层增幅，也不吃「所有敌人」的生命 +40%、减伤 10%、攻击 +20%",
    topic: RogueTopic.ROGUE_5,
    match: (c) => c.difficulty >= 4 && isObject(c),
    slots: [ENEMY_ATK, ENEMY_HP, "relic_rune_mul.enemy_damage_resistance"],
  },
  {
    reason: "rogue_5：“饮露餐风”不吃逐层增幅",
    topic: RogueTopic.ROGUE_5,
    match: (c) => c.difficulty >= 4 && c.difficulty <= 15 && idIn(c, "enemy_10062_cjblon"),
    slots: [ENEMY_ATK, ENEMY_HP],
  },
  {
    reason: "rogue_5：N16「所有敌人攻击速度+20」",
    topic: RogueTopic.ROGUE_5,
    match: (c) => c.difficulty >= 16 && isRo5Generic(c),
    slots: ["in_game_buff_add.enemy_attack_speed"],
  },
  {
    reason: "rogue_5：N16「“后兽”生命值提升」（至 200%）",
    topic: RogueTopic.ROGUE_5,
    match: (c) => c.difficulty >= 16 && idIn(c, "enemy_2123_dyjsww"),
    slots: [ENEMY_HP],
  },
  {
    reason: "rogue_5：N16「“矩兽”攻击力提升」（至 200%）",
    topic: RogueTopic.ROGUE_5,
    match: (c) => c.difficulty >= 16 && idIn(c, "enemy_2124_dyjsfg"),
    slots: [ENEMY_ATK],
  },
  {
    reason: "rogue_5：N17「领袖敌人攻击力+20％」",
    topic: RogueTopic.ROGUE_5,
    match: (c) => c.difficulty >= 17 && c.enemy?.levelType.m_value === "BOSS",
    slots: [ENEMY_ATK],
  },
  {
    reason: "rogue_5：N17「“敛傲”“愠怒”攻击力提升」（至 200%）",
    topic: RogueTopic.ROGUE_5,
    match: (c) => c.difficulty >= 17 && idIn(c, "enemy_2130_dyswrd", "enemy_2131_dyfire"),
    slots: [ENEMY_ATK],
  },
  {
    reason: "rogue_5：局外成长新增拓展Ⅱ档（攻 1.26 / 防 1.3 / 生命 1.4）",
    topic: RogueTopic.ROGUE_5,
    match: (c) => c.tech === "1.26",
    slots: ["relic_rune_mul.atk", "relic_rune_mul.def", "relic_rune_mul.max_hp"],
  },
];

interface Case {
  topic: RogueTopic;
  difficulty: number;
  layer: string;
  tech: string;
  thoughtLoad?: string;
  enemy?: EnemyData;
}

// 空串覆盖「无法识别的层按 1 层」；超过上限的层在界面上选不到，另在配置自检里测
const LAYERS = ["layer_1", "layer_2", "layer_3", "layer_4", "layer_5", "layer_6", "layer_7", ""];
const TECHS = ["1", "1.2", "1.20", "1.23", "1.26", "1.3", "2"];
const LEVEL_TYPES = ["NORMAL", "ELITE", "BOSS"] as const;

/** 旧实现里硬编码过的敌人 id，加上新配置里出现的全部 id */
function specialEnemyIds(topic: RogueTopic): string[] {
  const legacy: Record<string, string[]> = {
    rogue_4: ["trap_760_skztzs", "enemy_2073_skzrck", "enemy_2081_skztxs", "enemy_2083_skzhg"],
    rogue_5: ["trap_222_rgdysm", "enemy_2101_dyspll", "trap_226_dychss"],
    rogue_6: ["enemy_2150_shchmr", "enemy_2148_shorbb", "enemy_2137_shsdgo"],
  };
  const fromConfig = TOPIC_CONFIGS[topic].difficulty.rules.flatMap((rule: DifficultyRule) => [
    ...(typeof rule.target === "object" ? rule.target.ids : []),
    ...(rule.exclude ?? []),
  ]);
  return [...new Set([...(legacy[topic] ?? []), ...fromConfig, ...(TOPIC_CONFIGS[topic].difficulty.perLayerExclude ?? [])])];
}

function* cases(topic: RogueTopic, maxDifficulty: number): Generator<Case> {
  const enemies: (EnemyData | undefined)[] = [undefined];
  for (const levelType of LEVEL_TYPES) enemies.push(enemy("enemy_generic", levelType));
  for (const id of specialEnemyIds(topic)) for (const levelType of LEVEL_TYPES) enemies.push(enemy(id, levelType));
  const thoughtLoads = topic === RogueTopic.ROGUE_4 ? ["NORMAL", "CONFUSION"] : [undefined];
  for (let difficulty = 0; difficulty <= maxDifficulty; difficulty++)
    for (const layer of LAYERS)
      for (const tech of TECHS)
        for (const thoughtLoad of thoughtLoads)
          for (const e of enemies) yield { topic, difficulty, layer, tech, thoughtLoad, enemy: e };
}

function run(c: Case, impl: "legacy" | "current") {
  const rogueInput = rogueInputOf(c.topic, {
    difficulty: c.difficulty,
    layer: c.layer,
    tech: c.tech,
    ...(c.thoughtLoad ? { thoughtLoad: c.thoughtLoad } : {}),
  });
  const context = new BuffContext();
  if (impl === "legacy") analyzeRogueDifficultyLegacy({ rogueInput, enemyData: c.enemy }, context);
  else CalculatorHelper.analyzeRogueDifficulty({ rogueInput, enemyData: c.enemy }, context);
  return snapshot(context);
}

describe("新旧对照：rogue_4 / 5 / 6 的难度加成除登记的改动外与配置化之前一致", () => {
  // 难度上限取到 18，覆盖旧实现里数组越界（rogue_5 的 N16~N18）的分支
  test.each([
    [RogueTopic.ROGUE_4, 18],
    [RogueTopic.ROGUE_5, 18],
    [RogueTopic.ROGUE_6, 18],
  ])("%s", (topic, maxDifficulty) => {
    let total = 0;
    const unexpected: Array<{ case: string; diff: unknown }> = [];
    const usedChanges = new Set<IntendedChange>();
    for (const c of cases(topic, maxDifficulty)) {
      total++;
      const d = diff(run(c, "legacy"), run(c, "current"));
      const keys = Object.keys(d);
      if (keys.length === 0) continue;
      const allowed = INTENDED_CHANGES.filter((change) => change.topic === topic && change.match(c));
      const allowedSlots = new Set(allowed.flatMap((change) => change.slots));
      allowed.forEach((change) => usedChanges.add(change));
      const extra = keys.filter((key) => !allowedSlots.has(key));
      if (extra.length && unexpected.length < 10) {
        unexpected.push({
          case: `N${c.difficulty} ${c.layer || "(空)"} tech=${c.tech} ${c.thoughtLoad ?? ""} enemy=${c.enemy?.id ?? "无"}/${c.enemy?.levelType.m_value ?? ""}`,
          diff: Object.fromEntries(extra.map((key) => [key, d[key]])),
        });
      }
    }
    expect(total).toBeGreaterThan(1000);
    expect(unexpected).toEqual([]);
    // 登记了却没有任何输入命中的「有意改动」说明登记写错了
    const unused = INTENDED_CHANGES.filter((change) => change.topic === topic && !usedChanges.has(change));
    expect(unused.map((change) => change.reason)).toEqual([]);
    // 穷举量大（单主题数万组输入），放宽超时
  }, 120_000);
});

describe("配置自检", () => {
  const topics = Object.values(TOPIC_CONFIGS);

  test.each(topics.map((config) => [config.key, config] as const))("%s：结构完整", (_key, config) => {
    const { difficulty, techTree } = config;
    // 逐层数组与难度档数对齐
    if (difficulty.perLayer) {
      expect(difficulty.perLayer.atk).toHaveLength(difficulty.max + 1);
      expect(difficulty.perLayer.maxHp).toHaveLength(difficulty.max + 1);
      expect(difficulty.perLayer.maxLayer).toBeGreaterThanOrEqual(6);
    }
    // 档位键能被 parseFloat 还原，第一档是「未点亮」
    expect(techTree[0].label).toBe("1");
    for (const tier of techTree) expect(parseFloat(tier.label).toString()).toBe(tier.label);
    expect(new Set(techTree.map((tier) => tier.label)).size).toBe(techTree.length);
    // 默认档位查得到
    const defaults = initialCalcGameDataState.rogueInput[config.key];
    expect(techTree.map((tier) => tier.label)).toContain(defaults.tech);
    expect(defaults.difficulty).toBeLessThanOrEqual(difficulty.max);
    // 词条引用的槽位都真实存在，等级不越界
    const context = new BuffContext() as unknown as Record<string, Record<string, unknown>>;
    for (const rule of difficulty.rules) {
      const [zone, key] = rule.slot.split(".");
      expect(context[zone]?.[key], rule.slot).toBeInstanceOf(ExpressionGroupNode);
      expect(rule.from).toBeGreaterThanOrEqual(0);
      expect(rule.from).toBeLessThanOrEqual(difficulty.max);
      // 我方词条只能写我方槽位，敌方词条只能写敌方槽位
      expect(key.startsWith("enemy_")).toBe(rule.target !== "OPERATOR");
    }
  });

  test("层数超出主题上限时按上限层算，无法识别时按 1 层算", () => {
    const config = TOPIC_CONFIGS[RogueTopic.ROGUE_6];
    expect(getPerLayerCount(config, "layer_3")).toBe(3);
    expect(getPerLayerCount(config, "layer_7")).toBe(7);
    expect(getPerLayerCount(config, "layer_8")).toBe(7);
    expect(getPerLayerCount(config, "")).toBe(1);
    // 水月最高六层：旧存档里留着别的主题的第七层时不会掉回 1 层
    expect(getPerLayerCount(TOPIC_CONFIGS[RogueTopic.ROGUE_2], "layer_7")).toBe(6);
    expect(getPerLayerCount(TOPIC_CONFIGS[RogueTopic.ROGUE_1], "layer_3")).toBe(0);
  });

  test("层数下拉的选项不超过主题的最高层", () => {
    const ids = (topic: RogueTopic) => getLayerOptions(topic).map((item) => item.id);
    expect(ids(RogueTopic.ROGUE_1)).toHaveLength(6);
    expect(ids(RogueTopic.ROGUE_2)).toHaveLength(6);
    expect(ids(RogueTopic.ROGUE_3).at(-1)).toBe("layer_7");
    expect(ids(RogueTopic.ROGUE_4).at(-1)).toBe("layer_7");
    expect(ids(RogueTopic.ROGUE_6).at(-1)).toBe("layer_7");
    // 每个区域的默认层都在下拉选项里
    for (const config of Object.values(TOPIC_CONFIGS)) {
      const options = getLayerOptions(config.key).map((item) => item.id);
      for (const layer of Object.values(config.navigation.zoneLayer ?? {})) expect(options, config.key).toContain(layer);
      for (const layer of Object.values(config.navigation.stageLayer ?? {})) expect(options, config.key).toContain(layer);
    }
  });
});

function analyze(topic: RogueTopic, difficulty: number, layer: string, tech: string, e?: EnemyData) {
  const context = new BuffContext();
  CalculatorHelper.analyzeRogueDifficulty({ rogueInput: rogueInputOf(topic, { difficulty, layer, tech }), enemyData: e }, context);
  return snapshot(context);
}
const normal = enemy("enemy_generic", "NORMAL");
const elite = enemy("enemy_generic", "ELITE");
const boss = enemy("enemy_generic", "BOSS");

/**
 * 新旧对照只管「哪里允许不同」，不管新值是多少。这里把相对旧实现改动过的数值逐个锁住。
 */
describe("rogue_4 / 5 校正后的数值", () => {
  test("rogue_4：第七层按 7 层算（N15 的领袖：生命 ×1.2 × 1.2^7，攻击 ×1.1 × 1.2^7）", () => {
    const s = analyze(RogueTopic.ROGUE_4, 15, "layer_7", "1", boss);
    expect(s[ENEMY_HP]).toBeCloseTo(1.2 * 1.2 ** 7, 9);
    expect(s[ENEMY_ATK]).toBeCloseTo(1.1 * 1.2 ** 7, 9);
    expect(analyze(RogueTopic.ROGUE_4, 15, "layer_6", "1", boss)[ENEMY_HP]).toBeCloseTo(1.2 * 1.2 ** 6, 9);
  });

  test("rogue_4：年代之刺、饮泣之刺的生命 +20% 从 N3 起", () => {
    const hp = (difficulty: number, id: string) =>
      analyze(RogueTopic.ROGUE_4, difficulty, "layer_1", "1", enemy(id, "NORMAL"))["relic_rune_mul.enemy_max_hp"];
    expect(hp(2, "trap_760_skztzs")).toBe(1);
    expect(hp(3, "trap_760_skztzs")).toBeCloseTo(1.2, 12);
    expect(hp(3, "enemy_2073_skzrck")).toBeCloseTo(1.2, 12);
    expect(hp(18, "enemy_2073_skzrck")).toBeCloseTo(1.2, 12);
  });

  test("rogue_4 / rogue_5：器物类敌人不吃逐层增幅", () => {
    const spear = enemy("enemy_1208_msfji_2", "NORMAL");
    const ro4 = analyze(RogueTopic.ROGUE_4, 18, "layer_6", "1", spear);
    expect(ro4[ENEMY_HP]).toBe(1);
    expect(ro4[ENEMY_ATK]).toBe(1);
    // 但低难度的「所有敌人生命 -20%」照常生效
    expect(analyze(RogueTopic.ROGUE_4, 0, "layer_6", "1", spear)[ENEMY_HP]).toBeCloseTo(0.8, 12);
    const ro5 = analyze(RogueTopic.ROGUE_5, 18, "layer_5", "1", spear);
    expect(ro5[ENEMY_HP]).toBe(1);
    expect(ro5[ENEMY_ATK]).toBe(1);
    expect(ro5["relic_rune_mul.enemy_damage_resistance"]).toBe(0);
    expect(ro5["in_game_buff_add.enemy_attack_speed"]).toBe(0);
    expect(analyze(RogueTopic.ROGUE_5, 0, "layer_5", "1", spear)[ENEMY_HP]).toBeCloseTo(0.8, 12);
  });

  test("rogue_5：N14~N17 新增的指定敌人词条", () => {
    const at = (difficulty: number, id: string, levelType: "NORMAL" | "ELITE" | "BOSS") =>
      analyze(RogueTopic.ROGUE_5, difficulty, "layer_1", "1", enemy(id, levelType));
    // 排除逐层增幅与通用词条的干扰：只看新词条前后的比值
    const ratio = (slot: string, id: string, levelType: "NORMAL" | "ELITE" | "BOSS", before: number, after: number) => {
      const perLayer = (n: number) => 1 + TOPIC_CONFIGS[RogueTopic.ROGUE_5].difficulty.perLayer!.atk[n] / 100;
      return at(after, id, levelType)[slot] / perLayer(after) / (at(before, id, levelType)[slot] / perLayer(before));
    };
    // N14 “岁”“岁躯”攻击 ×1.5
    expect(ratio(ENEMY_ATK, "enemy_2119_dyshhj", "BOSS", 13, 14)).toBeCloseTo(1.5, 9);
    expect(ratio(ENEMY_ATK, "enemy_2119_dyshhj_2", "BOSS", 13, 14)).toBeCloseTo(1.5, 9);
    // N16 后兽生命 ×2、矩兽攻击 ×2
    expect(ratio(ENEMY_HP, "enemy_2123_dyjsww", "BOSS", 15, 16)).toBeCloseTo(2, 9);
    expect(ratio(ENEMY_ATK, "enemy_2124_dyjsfg", "BOSS", 15, 16)).toBeCloseTo(2, 9);
    // N17 领袖攻击 ×1.2；敛傲、愠怒（精英）攻击 ×2
    expect(ratio(ENEMY_ATK, "enemy_generic", "BOSS", 16, 17)).toBeCloseTo(1.2, 9);
    expect(ratio(ENEMY_ATK, "enemy_generic", "ELITE", 16, 17)).toBeCloseTo(1, 9);
    expect(ratio(ENEMY_ATK, "enemy_2130_dyswrd", "ELITE", 16, 17)).toBeCloseTo(2, 9);
    expect(ratio(ENEMY_ATK, "enemy_2131_dyfire", "ELITE", 16, 17)).toBeCloseTo(2, 9);
    // N16 全体攻速 +20
    expect(at(15, "enemy_generic", "NORMAL")["in_game_buff_add.enemy_attack_speed"]).toBe(0);
    expect(at(16, "enemy_generic", "NORMAL")["in_game_buff_add.enemy_attack_speed"]).toBe(20);
  });

  /**
   * 第二来源：tomimi.dev「破岁阵祀」（ro5_b_4）敌人面板在第五层各难度下的读数（2026-12-23）。
   * 言省是精英（表值 生命 8000 / 攻 900 / 防 900），易是领袖（150000 / 1200 / 1500）。
   */
  test("rogue_5：与 tomimi.dev 的面板读数一致（精英、领袖，N0~N18，第五层）", () => {
    const panel = (difficulty: number, e: EnemyData, base: { hp: number; atk: number; def: number }) => {
      const s = analyze(RogueTopic.ROGUE_5, difficulty, "layer_5", "1", e);
      return [
        Math.round(base.hp * s[ENEMY_HP]),
        Math.round(base.atk * s[ENEMY_ATK]),
        Math.round(base.def * s["in_game_buff_final_mul.enemy_def"]),
      ];
    };
    const yanXing = { hp: 8000, atk: 900, def: 900 };
    const yi = { hp: 150000, atk: 1200, def: 1500 };
    expect(panel(0, elite, yanXing)).toEqual([6400, 720, 900]);
    expect(panel(3, elite, yanXing)).toEqual([8000, 900, 900]);
    expect(panel(4, elite, yanXing)).toEqual([11771, 946, 900]);
    expect(panel(5, elite, yanXing)).toEqual([12366, 994, 900]);
    expect(panel(11, elite, yanXing)).toEqual([21645, 1739, 1080]);
    expect(panel(15, elite, yanXing)).toEqual([27033, 2172, 1080]);
    expect(panel(18, elite, yanXing)).toEqual([41016, 3296, 1080]);
    expect(panel(0, boss, yi)).toEqual([120000, 960, 1500]);
    expect(panel(3, boss, yi)).toEqual([150000, 1200, 1500]);
    expect(panel(4, boss, yi)).toEqual([220712, 1261, 1500]);
    expect(panel(5, boss, yi)).toEqual([231857, 1325, 1500]);
    expect(panel(11, boss, yi)).toEqual([405849, 2319, 1800]);
    expect(panel(15, boss, yi)).toEqual([506862, 2896, 1800]);
    expect(panel(18, boss, yi)).toEqual([769043, 5273, 1800]);
    // N5 起减伤 10%，N14 起领袖 20%
    expect(analyze(RogueTopic.ROGUE_5, 5, "layer_5", "1", elite)["relic_rune_mul.enemy_damage_resistance"]).toBeCloseTo(0.1, 12);
    expect(analyze(RogueTopic.ROGUE_5, 18, "layer_5", "1", boss)["relic_rune_mul.enemy_damage_resistance"]).toBeCloseTo(0.2, 12);
  });

  /** 第二来源：tomimi.dev「不容拒绝」（ro4_b_8）默认按 6 层算：N15 领袖生命 ×3.58318、攻击 ×3.28458 */
  test("rogue_4：与 tomimi.dev 的面板读数一致（“阿米娅”，炉芯终曲，N3 / N15，第六层）", () => {
    const amiya = { hp: 240000, atk: 720 };
    const at = (difficulty: number) => {
      const s = analyze(RogueTopic.ROGUE_4, difficulty, "layer_6", "1", boss);
      return [Math.round(amiya.hp * s[ENEMY_HP]), Math.round(amiya.atk * s[ENEMY_ATK])];
    };
    expect(at(3)).toEqual([240000, 720]);
    expect(at(15)).toEqual([859963, 2365]);
  });
});

describe("rogue_1 / 2 / 3 手算用例", () => {

  test("rogue_1：没有逐层增幅；N5 起精英、领袖生命 ×1.2；幕后筹备全属性 +10%", () => {
    const n15 = analyze(RogueTopic.ROGUE_1, 15, "layer_6", "1.1", elite);
    expect(n15["in_game_buff_final_mul.enemy_max_hp"]).toBeCloseTo(1.2, 12);
    expect(n15["in_game_buff_final_mul.enemy_atk"]).toBe(1);
    expect(n15["relic_rune_mul.atk"]).toBeCloseTo(1.1, 12);
    expect(n15["relic_rune_mul.def"]).toBeCloseTo(1.1, 12);
    expect(n15["relic_rune_mul.max_hp"]).toBeCloseTo(1.1, 12);
    // N4 还没有这条；普通敌人始终不吃
    expect(analyze(RogueTopic.ROGUE_1, 4, "layer_6", "1", elite)["in_game_buff_final_mul.enemy_max_hp"]).toBe(1);
    expect(analyze(RogueTopic.ROGUE_1, 15, "layer_6", "1", normal)["in_game_buff_final_mul.enemy_max_hp"]).toBe(1);
  });

  test("rogue_2：N18 攻击每层 +20%、生命每层 +30%，与词条连乘", () => {
    const s = analyze(RogueTopic.ROGUE_2, 18, "layer_3", "1.3", boss);
    // 攻击：1.2^3 × 领袖 1.15（N5）× 精英领袖 1.2（N15）
    expect(s["in_game_buff_final_mul.enemy_atk"]).toBeCloseTo(1.2 ** 3 * 1.15 * 1.2, 10);
    // 生命：1.3^3 × 1.2（N11）× 1.2（N15）
    expect(s["in_game_buff_final_mul.enemy_max_hp"]).toBeCloseTo(1.3 ** 3 * 1.2 * 1.2, 10);
    // 防御：1.15 × 1.2
    expect(s["in_game_buff_final_mul.enemy_def"]).toBeCloseTo(1.15 * 1.2, 12);
    // 法抗 +10 两次（N3、N12）；移速 ×1.15；攻速 +15
    expect(s["in_game_buff_add.enemy_magic_resistance"]).toBe(20);
    expect(s["in_game_buff_final_mul.enemy_move_speed"]).toBeCloseTo(1.15, 12);
    expect(s["in_game_buff_add.enemy_attack_speed"]).toBe(15);
    // 局外成长扩展档：攻击 1.2，防御、生命 1.3
    expect(s["relic_rune_mul.atk"]).toBeCloseTo(1.2, 12);
    expect(s["relic_rune_mul.def"]).toBeCloseTo(1.3, 12);
    expect(s["relic_rune_mul.max_hp"]).toBeCloseTo(1.3, 12);
  });

  test("rogue_2：N11 只有一次法抗 +10；普通敌人不吃精英领袖词条", () => {
    const s = analyze(RogueTopic.ROGUE_2, 11, "layer_2", "1", normal);
    expect(s["in_game_buff_add.enemy_magic_resistance"]).toBe(10);
    expect(s["in_game_buff_final_mul.enemy_max_hp"]).toBeCloseTo(1.11 ** 2, 12);
    expect(s["in_game_buff_final_mul.enemy_def"]).toBe(1);
  });

  test("rogue_3：同类词条相加后再与逐层增幅相乘", () => {
    const n15 = analyze(RogueTopic.ROGUE_3, 15, "layer_2", "1", normal);
    // 普通敌人攻击：(1 + 5% + 10% + 10%) × 1.16^2
    expect(n15["in_game_buff_final_mul.enemy_atk"]).toBeCloseTo(1.25 * 1.16 ** 2, 10);
    // 防御：1 + 10% + 5% + 10%
    expect(n15["in_game_buff_final_mul.enemy_def"]).toBeCloseTo(1.25, 12);
    // 生命：(1 + 5% + 5% + 10%) × 1.16^2
    expect(n15["in_game_buff_final_mul.enemy_max_hp"]).toBeCloseTo(1.2 * 1.16 ** 2, 10);
    // 精英另有 N4 的攻击 +10%
    expect(analyze(RogueTopic.ROGUE_3, 15, "layer_2", "1", elite)["in_game_buff_final_mul.enemy_atk"]).toBeCloseTo(
      1.35 * 1.16 ** 2,
      10,
    );
  });

  test("rogue_3：减伤先相加再写入（领袖 N13 合计 15%，不是取最大值的 5%）", () => {
    const resist = (difficulty: number, e: EnemyData) =>
      analyze(RogueTopic.ROGUE_3, difficulty, "layer_1", "1", e)["relic_rune_mul.enemy_damage_resistance"];
    expect(resist(7, boss)).toBe(0);
    expect(resist(8, normal)).toBeCloseTo(0.05, 12);
    expect(resist(11, boss)).toBeCloseTo(0.1, 12);
    expect(resist(13, normal)).toBeCloseTo(0.05, 12);
    expect(resist(13, elite)).toBeCloseTo(0.1, 12);
    expect(resist(13, boss)).toBeCloseTo(0.15, 12);
  });

  test("rogue_3：大自然的怜悯按难度门槛生效，且只在选了局外成长时生效", () => {
    const tech = (difficulty: number, t: string) => {
      const s = analyze(RogueTopic.ROGUE_3, difficulty, "layer_1", t);
      return [s["relic_rune_mul.atk"], s["relic_rune_mul.def"], s["relic_rune_mul.max_hp"]].map((v) => Math.round(v * 100) / 100);
    };
    expect(tech(2, "1.2")).toEqual([1.2, 1.2, 1.2]);
    expect(tech(3, "1.2")).toEqual([1.2, 1.2, 1.23]);
    expect(tech(6, "1.2")).toEqual([1.23, 1.2, 1.23]);
    expect(tech(9, "1.2")).toEqual([1.23, 1.23, 1.23]);
    expect(tech(15, "1")).toEqual([1, 1, 1]);
  });

  test("没选敌人时只写对全体敌人生效的词条", () => {
    const s = analyze(RogueTopic.ROGUE_2, 18, "layer_1", "1");
    expect(s["in_game_buff_final_mul.enemy_def"]).toBe(1);
    expect(s["in_game_buff_add.enemy_magic_resistance"]).toBe(20);
    expect(s["in_game_buff_final_mul.enemy_max_hp"]).toBeCloseTo(1.3, 12);
  });
});

/**
 * 配置与解包数据的一致性。夹具 data/topic-unpacked.json 由 gen-topic-fixtures.mjs 从主题表生成；
 * 游戏数据更新后重新生成夹具，这里失败的地方就是配置需要跟着改的地方。
 */
describe("配置与解包一致", () => {
  type Unpacked = {
    difficulties: Array<{ grade: number; name: string; ruleDesc: string | null; addDesc: string | null }>;
    developments: {
      sums: Record<string, { atk: number; def: number; max_hp: number }>;
      difficultyNodes: Array<{ id: string; enableGrade: number; name: string | null; rawDesc: string[] | null }>;
    };
  };
  const data = unpacked.topics as unknown as Record<string, Unpacked>;
  const entries = Object.values(TOPIC_CONFIGS).map((config) => [config.key, config, data[config.key]] as const);

  /** 「每进入新的一层/区域，所有敌人攻击力和生命值额外+N%」或「攻击力额外+A%，生命值额外+H%」 */
  function parsePerLayer(addDesc: string | null): { atk: number; maxHp: number } {
    const both = addDesc?.match(/所有敌人攻击力和生命值额外\+(\d+)%/);
    if (both) return { atk: Number(both[1]), maxHp: Number(both[1]) };
    const split = addDesc?.match(/所有敌人攻击力额外\+(\d+)%，生命值额外\+(\d+)%/);
    if (split) return { atk: Number(split[1]), maxHp: Number(split[2]) };
    return { atk: 0, maxHp: 0 };
  }

  /** 两段文字的最长公共子串长度（忽略空白与全半角百分号的差别） */
  function commonLength(a: string, b: string): number {
    const norm = (s: string) => s.replace(/\s/g, "").replace(/％/g, "%");
    const x = norm(a);
    const y = norm(b);
    let best = 0;
    for (let i = 0; i < x.length; i++)
      for (let j = 0; j < y.length; j++) {
        let k = 0;
        while (i + k < x.length && j + k < y.length && x[i + k] === y[j + k]) k++;
        if (k > best) best = k;
      }
    return best;
  }

  test.each(entries)("%s：难度名与档数", (_key, config, raw) => {
    expect(config.difficulty.max).toBe(Math.max(...raw.difficulties.map((item) => item.grade)));
    expect(raw.difficulties).toHaveLength(config.difficulty.max + 1);
    expect(new Set(raw.difficulties.map((item) => item.name))).toEqual(new Set([config.difficulty.name]));
  });

  test.each(entries)("%s：逐层增幅等于 addDesc 里的数字", (_key, config, raw) => {
    const parsed = raw.difficulties.map((item) => parsePerLayer(item.addDesc));
    const atk = parsed.map((item) => item.atk);
    const maxHp = parsed.map((item) => item.maxHp);
    if (!config.difficulty.perLayer) {
      expect(atk.every((value) => value === 0) && maxHp.every((value) => value === 0)).toBe(true);
    } else {
      expect(config.difficulty.perLayer.atk).toEqual(atk);
      expect(config.difficulty.perLayer.maxHp).toEqual(maxHp);
    }
  });

  test.each(entries)("%s：局外成长档位等于成长节点的合计", (_key, config, raw) => {
    const { sums } = raw.developments;
    const base = sums.base;
    const total = Object.values(sums).reduce(
      (acc, item) => ({ atk: acc.atk + item.atk, def: acc.def + item.def, max_hp: acc.max_hp + item.max_hp }),
      { atk: 0, def: 0, max_hp: 0 },
    );
    const percent = (tier: { buff: { atk: number; def: number; max_hp: number } }) => ({
      atk: Math.round(tier.buff.atk * 100 - 100),
      def: Math.round(tier.buff.def * 100 - 100),
      max_hp: Math.round(tier.buff.max_hp * 100 - 100),
    });
    // 第一档未点亮；第二档 = 基础节点全点满；最后一档 = 含后续更新全点满
    expect(percent(config.techTree[0])).toEqual({ atk: 0, def: 0, max_hp: 0 });
    expect(percent(config.techTree[1])).toEqual(base);
    expect(percent(config.techTree[config.techTree.length - 1])).toEqual(total);
    // 有几批更新就有几档（外加未点亮）
    expect(config.techTree).toHaveLength(Object.keys(sums).length + 1);
  });

  test("rogue_3：随难度自动生效的三个成长节点", () => {
    const nodes = data.rogue_3.developments.difficultyNodes.map((node) => [node.enableGrade, node.rawDesc?.[0]]);
    expect(nodes).toEqual([
      [3, "我方单位生命值+3%"],
      [6, "我方单位攻击力+3%"],
      [9, "我方单位防御力+3%"],
    ]);
    const rules = TOPIC_CONFIGS[RogueTopic.ROGUE_3].difficulty.rules.filter((rule) => rule.requiresTech);
    expect(rules.map((rule) => [rule.from, rule.slot, rule.value])).toEqual([
      [3, "relic_rune_mul.max_hp", 0.03],
      [6, "relic_rune_mul.atk", 0.03],
      [9, "relic_rune_mul.def", 0.03],
    ]);
  });

  test.each(entries)("%s：每条词条都能在它所在难度的文案里找到出处", (_key, config, raw) => {
    const problems: string[] = [];
    for (const rule of config.difficulty.rules) {
      // 低难度「仅限该难度」的减益不在解包里（来源是游戏内面板）；成长节点另有用例
      if (rule.only || rule.requiresTech) continue;
      const ruleDesc = raw.difficulties[rule.from]?.ruleDesc ?? "";
      if (commonLength(rule.label, ruleDesc) < 6) problems.push(`N${rule.from}「${rule.label}」 ↔ 解包「${ruleDesc}」`);
    }
    expect(problems).toEqual([]);
  });

  test("rogue_4 年代进程、rogue_5 岁时的档位门槛与难度文案一致（N6、N12）", () => {
    const desc = (topic: string, grade: number) => data[topic].difficulties[grade].ruleDesc ?? "";
    expect(desc("rogue_4", 6)).toContain("年代进入扩张期");
    expect(desc("rogue_4", 12)).toContain("年代进入鼎盛期");
    expect([5, 6, 11, 12, 18].map(getRogue4DisasterLevel)).toEqual([0, 1, 1, 2, 2]);
    expect(desc("rogue_5", 6)).toContain("从朦胧提升至真切");
    expect(desc("rogue_5", 12)).toContain("从真切提升至入髓");
    expect([5, 6, 11, 12, 18].map(getRogue5WrathLevel)).toEqual([0, 1, 1, 2, 2]);
  });

  test("「仅限该难度」的词条只出现在 rogue_4 / 5 / 6 的低难度", () => {
    const only = Object.values(TOPIC_CONFIGS).flatMap((config) =>
      config.difficulty.rules.filter((rule) => rule.only).map((rule) => `${config.key}:N${rule.from}`),
    );
    expect([...new Set(only)].sort()).toEqual([
      "rogue_4:N0",
      "rogue_4:N1",
      "rogue_4:N2",
      "rogue_5:N0",
      "rogue_5:N1",
      "rogue_6:N0",
      "rogue_6:N1",
      "rogue_6:N2",
      "rogue_6:N3",
    ]);
  });
});

/**
 * 第二来源：tomimi.dev 关卡页的敌人面板读数（2026-12-23，难易度计数器逐档点到对应难度）。
 * 这三个主题的难度数据此前只有解包文案 + wiki 的叠加方式说明，这里各取一格读数锁定「怎么叠」。
 */
describe("rogue_1 / 2 / 3 与 tomimi.dev 的面板读数一致", () => {
  const panel = (
    topic: RogueTopic,
    difficulty: number,
    layer: string,
    e: EnemyData,
    base: { hp: number; atk: number; def: number; res: number },
  ) => {
    const s = analyze(topic, difficulty, layer, "1", e);
    return [
      Math.round(base.hp * s[ENEMY_HP]),
      Math.round(base.atk * s[ENEMY_ATK]),
      Math.round(base.def * s["in_game_buff_final_mul.enemy_def"]),
      base.res + s["in_game_buff_add.enemy_magic_resistance"],
    ];
  };

  test("rogue_1「与虫为伴」高普尼克（精英）：N5 起生命 ×1.2，其余不变；普通敌人各难度都是表值", () => {
    const bearmi = { hp: 30000, atk: 2000, def: 200, res: 50 };
    expect(panel(RogueTopic.ROGUE_1, 0, "layer_1", elite, bearmi)).toEqual([30000, 2000, 200, 50]);
    expect(panel(RogueTopic.ROGUE_1, 4, "layer_1", elite, bearmi)).toEqual([30000, 2000, 200, 50]);
    expect(panel(RogueTopic.ROGUE_1, 5, "layer_1", elite, bearmi)).toEqual([36000, 2000, 200, 50]);
    expect(panel(RogueTopic.ROGUE_1, 15, "layer_1", elite, bearmi)).toEqual([36000, 2000, 200, 50]);
    // 源石虫·α 550 → 1050 / 185，N0 与 N15 读数相同
    const bug = { hp: 1050, atk: 185, def: 0, res: 0 };
    expect(panel(RogueTopic.ROGUE_1, 15, "layer_1", normal, bug)).toEqual([1050, 185, 0, 0]);
  });

  test("rogue_2「蓄水池」高普尼克（精英，第一层）：逐层增幅含第一层，词条之间连乘，法抗相加", () => {
    const bearmi = { hp: 30000, atk: 2000, def: 200, res: 50 };
    expect(panel(RogueTopic.ROGUE_2, 0, "layer_1", elite, bearmi)).toEqual([30000, 2000, 200, 50]);
    expect(panel(RogueTopic.ROGUE_2, 3, "layer_1", elite, bearmi)).toEqual([30900, 2060, 200, 60]);
    expect(panel(RogueTopic.ROGUE_2, 12, "layer_1", elite, bearmi)).toEqual([40320, 2240, 200, 70]);
    expect(panel(RogueTopic.ROGUE_2, 15, "layer_1", elite, bearmi)).toEqual([49680, 2760, 240, 70]);
    expect(panel(RogueTopic.ROGUE_2, 18, "layer_1", elite, bearmi)).toEqual([56160, 2880, 240, 70]);
    // N12 读数里攻击间隔 3.5 → 3.04（攻速 +15）、移速 0.5 → 0.57（×1.15）
    const n12 = analyze(RogueTopic.ROGUE_2, 12, "layer_1", "1", elite);
    expect(n12["in_game_buff_add.enemy_attack_speed"]).toBe(15);
    expect(Math.round((3.5 / 1.15) * 100) / 100).toBe(3.04);
    expect(Math.round(0.5 * n12["in_game_buff_final_mul.enemy_move_speed"] * 100) / 100).toBe(0.57);
  });

  test("rogue_3「坍缩体的午后」（第四层，N15）：同类词条相加后与逐层增幅相乘", () => {
    // 高普尼克（精英）70000 / 3000 / 450 / 50 → 152094 / 7333 / 563 / 50，减伤 10%
    expect(panel(RogueTopic.ROGUE_3, 15, "layer_4", elite, { hp: 70000, atk: 3000, def: 450, res: 50 })).toEqual([
      152094, 7333, 563, 50,
    ]);
    // 木裂战士（精英）20000 / 700 / 800 / 20 → 43455 / 1711 / 1000 / 20
    expect(panel(RogueTopic.ROGUE_3, 15, "layer_4", elite, { hp: 20000, atk: 700, def: 800, res: 20 })).toEqual([
      43455, 1711, 1000, 20,
    ]);
    // 坍缩构造体（普通）3500 / 200 / 100 / 65 → 7605 / 453 / 125 / 65，减伤 5%
    expect(panel(RogueTopic.ROGUE_3, 15, "layer_4", normal, { hp: 3500, atk: 200, def: 100, res: 65 })).toEqual([
      7605, 453, 125, 65,
    ]);
    // 染污躯壳（普通）4000 / 400 / 200 → 8691 / 905 / 250
    expect(panel(RogueTopic.ROGUE_3, 15, "layer_4", normal, { hp: 4000, atk: 400, def: 200, res: 0 })).toEqual([
      8691, 905, 250, 0,
    ]);
    const resist = (e: EnemyData) =>
      analyze(RogueTopic.ROGUE_3, 15, "layer_4", "1", e)["relic_rune_mul.enemy_damage_resistance"];
    expect(resist(elite)).toBeCloseTo(0.1, 12);
    expect(resist(normal)).toBeCloseTo(0.05, 12);
  });
});

/**
 * 第二来源（续）：tomimi.dev 的面板读数（2026-12-23），补两处此前没有读数的地方——
 * rogue_4 里「指定敌人的词条」与通用词条是连乘还是相加，以及 rogue_6 的全部难度倍率。
 */
describe("rogue_4 / rogue_6 与 tomimi.dev 的面板读数一致（续）", () => {
  const scaled = (topic: RogueTopic, difficulty: number, layer: string, e: EnemyData, base: { hp: number; atk: number; def?: number }) => {
    const s = analyze(topic, difficulty, layer, "1", e);
    const out = [Math.round(base.hp * s[ENEMY_HP]), Math.round(base.atk * s[ENEMY_ATK])];
    if (base.def !== undefined) out.push(Math.round(base.def * s["in_game_buff_final_mul.enemy_def"]));
    return out;
  };

  test("rogue_4「朝谒」第五层：特雷西斯 N14 的「生命提升至 150%」与「精英领袖 +20%」是连乘", () => {
    const theresis = enemy("enemy_2081_skztxs", "BOSS");
    const base = { hp: 120000, atk: 1800 };
    expect(scaled(RogueTopic.ROGUE_4, 0, "layer_5", theresis, base)).toEqual([96000, 1800]);
    expect(scaled(RogueTopic.ROGUE_4, 3, "layer_5", theresis, base)).toEqual([120000, 1800]);
    expect(scaled(RogueTopic.ROGUE_4, 13, "layer_5", theresis, base)).toEqual([265311, 3648]);
    // 连乘：120000 × 1.2 × 1.5 × 1.16^5 = 453674；相加（×1.7）会是 428470
    expect(scaled(RogueTopic.ROGUE_4, 14, "layer_5", theresis, base)).toEqual([453674, 4159]);
    expect(scaled(RogueTopic.ROGUE_4, 15, "layer_5", theresis, base)).toEqual([537477, 4927]);
    expect(scaled(RogueTopic.ROGUE_4, 18, "layer_5", theresis, base)).toEqual([583785, 5351]);
    // 同关的精英（萨卡兹枯朽吸纳者 40000 / 1350）
    expect(scaled(RogueTopic.ROGUE_4, 14, "layer_5", elite, { hp: 40000, atk: 1350 })).toEqual([100816, 3119]);
    expect(scaled(RogueTopic.ROGUE_4, 18, "layer_5", elite, { hp: 40000, atk: 1350 })).toEqual([129730, 4014]);
  });

  test("rogue_4「圣城」第六层：博卓卡斯替，圣卫铳骑", () => {
    const base = { hp: 150000, atk: 3000 };
    expect(scaled(RogueTopic.ROGUE_4, 0, "layer_6", boss, base)).toEqual([120000, 3000]);
    expect(scaled(RogueTopic.ROGUE_4, 4, "layer_6", boss, base)).toEqual([180000, 3000]);
    expect(scaled(RogueTopic.ROGUE_4, 13, "layer_6", boss, base)).toEqual([374751, 6870]);
    expect(scaled(RogueTopic.ROGUE_4, 14, "layer_6", boss, base)).toEqual([438551, 8040]);
    expect(scaled(RogueTopic.ROGUE_4, 15, "layer_6", boss, base)).toEqual([537477, 9854]);
  });

  test("rogue_6「畸症」第六层：玻利瓦尔（领袖）与空值体（普通），N0~N15", () => {
    // N13「“玻利瓦尔，症结之核”的防御力提升」是按敌人 id 指定的词条
    const bolivarEnemy = enemy("enemy_2150_shchmr", "BOSS");
    const bolivar = { hp: 360000, atk: 1600, def: 4000 };
    const hollow = { hp: 6000, atk: 320, def: 20 };
    const readings: [number, number[], number[]][] = [
      [0, [216000, 1120, 4000], [3600, 224, 20]],
      [3, [324000, 1440, 4000], [5400, 288, 20]],
      [4, [360000, 1600, 4000], [6000, 320, 20]],
      [5, [496791, 1698, 4000], [8280, 340, 20]],
      [8, [627165, 2466, 4000], [10453, 429, 20]],
      [10, [702342, 2761, 4000], [11706, 480, 20]],
      [13, [923749, 3632, 6000], [15396, 632, 20]],
      [14, [1140233, 4483, 6000], [19004, 780, 20]],
      [15, [1397441, 5494, 6000], [23291, 956, 20]],
    ];
    for (const [difficulty, b, n] of readings) {
      expect(scaled(RogueTopic.ROGUE_6, difficulty, "layer_6", bolivarEnemy, bolivar), `N${difficulty} 领袖`).toEqual(b);
      expect(scaled(RogueTopic.ROGUE_6, difficulty, "layer_6", normal, hollow), `N${difficulty} 普通`).toEqual(n);
    }
    // 读数里 N13 的领袖带「减伤 20%」；解包文案是从 N11 起
    expect(analyze(RogueTopic.ROGUE_6, 13, "layer_6", "1", bolivarEnemy)["relic_rune_mul.enemy_damage_resistance"]).toBeCloseTo(0.2, 12);
    expect(analyze(RogueTopic.ROGUE_6, 10, "layer_6", "1", bolivarEnemy)["relic_rune_mul.enemy_damage_resistance"]).toBe(0);
    // 其它领袖不吃玻利瓦尔的防御词条
    expect(analyze(RogueTopic.ROGUE_6, 15, "layer_6", "1", boss)["in_game_buff_final_mul.enemy_def"]).toBe(1);
  });
});

/** 第二来源（续）：tomimi.dev「山海必争」（ro5_n_4_1，第四层）2026-12-23 的读数 */
describe("rogue_5「山海必争」第四层与 tomimi.dev 的面板读数一致", () => {
  const at = (difficulty: number, e: EnemyData, base: { hp: number; atk: number }) => {
    const s = analyze(RogueTopic.ROGUE_5, difficulty, "layer_4", "1", e);
    return [Math.round(base.hp * s[ENEMY_HP] * 10) / 10, Math.round(base.atk * s[ENEMY_ATK])];
  };

  test("便符：只吃 N0 的 -20% 和 N4 的生命 +50%，不吃逐层增幅和其它「所有敌人」词条", () => {
    const bianFu = enemy("enemy_2101_dyspll", "NORMAL");
    const base = { hp: 12, atk: 40 };
    expect(at(0, bianFu, base)).toEqual([9.6, 32]);
    expect(at(3, bianFu, base)).toEqual([12, 40]);
    expect(at(4, bianFu, base)).toEqual([18, 40]);
    expect(at(18, bianFu, base)).toEqual([18, 40]);
  });

  test("同关的普通敌人与精英照常叠乘（躁怒谛兽 8500 / 280，山海众头目 8500 / 800）", () => {
    const whole = (v: number[]) => v.map(Math.round);
    expect(whole(at(0, normal, { hp: 8500, atk: 280 }))).toEqual([6800, 224]);
    expect(whole(at(4, normal, { hp: 8500, atk: 280 }))).toEqual([12383, 291]);
    expect(whole(at(18, normal, { hp: 8500, atk: 280 }))).toEqual([29053, 820]);
    expect(whole(at(18, elite, { hp: 8500, atk: 800 }))).toEqual([34863, 2344]);
  });
});
