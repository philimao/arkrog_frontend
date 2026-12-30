/**
 * 伤害结果的视图模型：引擎的、公式的结果各换成哪几行、哪几块。页面怎么摆见 `damage-result.test.ts`。
 */
import { describe, expect, test } from "vitest";
import {
  blankView,
  engineView,
  formatAttribute,
  formatExact,
  formatRange,
  formatRounded,
  formulaView,
  PENDING_VIEW,
  type ResultView,
} from "~/modules/Tool/DamageCalculator/OperatorSection/result-view";
import { ENGINE_API_VERSION, type EnginePublicResult, type EnginePublicSummary, type SegmentSummary } from "~/modules/Tool/DamageCalculator/engine-api/types";
import type { CalculatorOutput } from "~/types/gameData";

/** 一段：多少秒、各类型一共多少伤害、几下 */
const segment = (seconds: number, byType: Record<string, number>, hits = 10): SegmentSummary => {
  const total = Object.values(byType).reduce((a, b) => a + b, 0);
  return { frames: seconds * 30, hits, total, byType, dps: seconds > 0 ? total / seconds : 0 };
};
const NOTHING = segment(0, { phy: 0, mag: 0, pure: 0 }, 0);
const three = (attack: SegmentSummary, skill: SegmentSummary) => {
  const types = [...new Set([...Object.keys(attack.byType), ...Object.keys(skill.byType)])];
  const byType = Object.fromEntries(types.map((type) => [type, (attack.byType[type] ?? 0) + (skill.byType[type] ?? 0)]));
  return { attack, skill, cycle: segment((attack.frames + skill.frames) / 30, byType, attack.hits + skill.hits) };
};
/** 普攻期 50 秒 5000 点物理，技能期 25 秒 6000 点物理、2000 点法术 */
const steady = three(segment(50, { phy: 5000, mag: 0, pure: 0 }, 100), segment(25, { phy: 6000, mag: 2000, pure: 0 }, 40));
const same = (atk: number) => ({ min: atk, max: atk });
const result = (summary: Partial<EnginePublicSummary>, patch: Partial<EnginePublicResult> = {}): EnginePublicResult => ({
  schemaVersion: ENGINE_API_VERSION,
  dataVersion: "",
  status: "ok",
  operatorId: "op",
  skillId: "s",
  reason: null,
  summary: {
    mode: "last",
    steady,
    atkUsed: { attack: same(1000), skill: { min: 2000, max: 3000 } },
    idle: false,
    once: false,
    bigCycle: null,
    hitKinds: [],
    ...summary,
  },
  shown: null,
  panel: { base: { atk: 1, def: 1, maxHp: 1, attackSpeed: 100 }, skill: { atk: 1, def: 1, maxHp: 1, attackSpeed: 150 } },
  dice: null,
  unsupported: [],
  assumptions: [],
  estimated: [],
  ...patch,
});
const viewOf = (summary: Partial<EnginePublicSummary>, patch?: Partial<EnginePublicResult>): ResultView => engineView(result(summary, patch))!;
const rows = ({ phases }: ResultView) => phases.map(({ label, dps, total, seconds, hits }) => [label, dps, total, seconds, hits]);
const tiles = (view: ResultView) => view.tiles.map(({ label, value }) => [label, value]);

describe("引擎的几种情况", () => {
  test.each(["last", "mean"] as const)("平常（%s）：三行，大块是周期 DPS，没有标签", (mode) => {
    const view = viewOf({ mode });
    expect(rows(view)).toEqual([
      ["普攻期", 100, 5000, 50, 100],
      ["技能期", 320, 8000, 25, 40],
      ["周期", 13000 / 75, 13000, 75, 140],
    ]);
    expect(tiles(view)).toEqual([["周期 DPS", 13000 / 75], ["普攻期 DPS", 100], ["技能期 DPS", 320], ["技能期总伤", 8000]]);
    expect(view.phases.map(({ parts }) => parts)).toEqual([
      [{ type: "phy", dps: 100, share: 1 }],
      [{ type: "phy", dps: 240, share: 0.75 }, { type: "mag", dps: 80, share: 0.25 }],
      [{ type: "phy", dps: 11000 / 75, share: 11 / 13 }, { type: "mag", dps: 2000 / 75, share: 2 / 13 }],
    ]);
    // 总伤那一块的构成和技能期的相同
    expect(view.tiles[3].parts).toEqual(view.phases[1].parts);
    expect(view).toMatchObject({ mode: null, enemyCount: 1, enemies: [], range: null });
  });

  test("只放一次：只有技能期。`mode` 这时也是 whole，不能标成永久生效", () => {
    const view = viewOf({ mode: "whole", once: true, steady: three(NOTHING, steady.skill), atkUsed: { attack: null, skill: same(1000) } });
    expect(rows(view)).toEqual([["技能期", 320, 8000, 25, 40]]);
    expect(tiles(view)).toEqual([["技能期 DPS", 320], ["技能期总伤", 8000]]);
    expect(view.mode).toEqual({ text: "只放一次", tone: "neutral" });
  });

  test("技能不起作用的只算普攻：只有普攻期的 DPS，总伤、时长、次数随模拟时长变，不给", () => {
    const view = viewOf({ mode: "whole", idle: true, steady: three(steady.attack, NOTHING), atkUsed: { attack: same(1000), skill: null } });
    expect(rows(view)).toEqual([["普攻期", 100, null, null, null]]);
    expect(tiles(view)).toEqual([["普攻期 DPS", 100]]);
    expect(view.mode).toEqual({ text: "只算普攻", tone: "neutral" });
  });

  test("开了就不关：普攻期、技能期只有 DPS，大块是技能期的", () => {
    const view = viewOf({ mode: "whole" });
    expect(rows(view)).toEqual([["普攻期", 100, null, null, null], ["技能期", 320, null, null, null]]);
    expect(tiles(view)).toEqual([["技能期 DPS", 320], ["普攻期 DPS", 100]]);
    expect(view.mode).toEqual({ text: "永久生效", tone: "neutral" });
  });

  test("瞬发的技能没有技能期的 DPS：一两帧里打完，除出来是个没有意义的大数。总伤照给，构成按占比", () => {
    const view = viewOf({ steady: three(segment(16, { phy: 12000, mag: 0, pure: 0 }, 18), segment(1 / 30, { phy: 0, mag: 22000, pure: 0 }, 14)) });
    expect(view.phases.map(({ label, dps, total }) => [label, dps, total])).toEqual([["普攻期", 750, 12000], ["技能期", null, 22000], ["周期", 34000 / (16 + 1 / 30), 34000]]);
    expect(view.phases[1].parts.map(({ type, share }) => [type, share])).toEqual([["mag", 1]]);
    expect(tiles(view).map(([label]) => label)).toEqual(["周期 DPS", "普攻期 DPS", "技能期总伤"]);
  });

  test("一个周期里有好几次技能：写明几次", () => {
    const view = viewOf({ bigCycle: { skills: 32 } });
    expect(view.phases.map(({ label }) => label)).toEqual(["普攻期", "技能期 ×32", "周期"]);
    expect(view.tiles.map(({ label }) => label)).toEqual(["周期 DPS", "普攻期 DPS", "技能期 ×32 DPS", "技能期 ×32 总伤"]);
  });

  test("没有稳态、答不支持：没有视图", () => {
    expect(engineView(result({ steady: null }))).toBeNull();
    expect(engineView(result({}, { status: "unsupported", summary: null }))).toBeNull();
  });

  test("技能外不出手的（玛恩纳）：普攻期是 0，没有构成，攻击力、攻速也没有", () => {
    const view = viewOf({ steady: three(segment(40, { phy: 0 }, 0), steady.skill), atkUsed: { attack: null, skill: same(2670) } });
    expect(view.phases[0]).toMatchObject({ dps: 0, parts: [], total: 0, seconds: 40, hits: 0, atk: null, attackSpeed: null });
    expect(view.phases[1]).toMatchObject({ atk: same(2670), attackSpeed: 150 });
  });

  test("攻击力、攻速：普攻期用平时的攻速，技能期用技能的；周期没有。旧版本的后端两样都没有", () => {
    const of = (view: ResultView) => view.phases.map(({ atk, attackSpeed }) => [atk, attackSpeed]);
    expect(of(viewOf({}))).toEqual([[same(1000), 100], [{ min: 2000, max: 3000 }, 150], [null, null]]);
    const none = [[null, null], [null, null], [null, null]];
    expect(of(viewOf({ atkUsed: undefined }, { panel: undefined }))).toEqual(none);
    expect(of(viewOf({}, { panel: undefined })).map(([, speed]) => speed)).toEqual([null, null, null]);
  });
});

describe("单击", () => {
  const singlesOf = (hitKinds: EnginePublicSummary["hitKinds"]) => viewOf({ hitKinds }).phases.map(({ singles }) => singles);

  test("按段、按类型分开，从小到大；显示出来一样的只留一个；不认识的类型排在后面", () => {
    const attack = (type: string, value: number) => ({ segment: "attack" as const, type, value });
    expect(
      singlesOf([attack("plasma", 3), attack("mag", 932), attack("phy", 1311.25), attack("phy", 524.5), attack("phy", 524.5000001), { segment: "skill", type: "phy", value: 8077.299999999999 }]),
    ).toEqual([
      [{ type: "phy", values: [524.5, 1311.25] }, { type: "mag", values: [932] }, { type: "plasma", values: [3] }],
      [{ type: "phy", values: [8077.3] }],
      [],
    ]);
  });

  test("司霆惊蛰二技能有 80 种：一种不少，仍是从小到大", () => {
    const kinds = Array.from({ length: 80 }, (_, i) => ({ segment: "skill" as const, type: i % 2 ? "mag" : "phy", value: 5000 - i * 10.005 }));
    const [phy, mag] = singlesOf(kinds)[1];
    expect([phy.type, phy.values.length, mag.type, mag.values.length]).toEqual(["phy", 40, "mag", 40]);
    expect(phy.values).toEqual([...phy.values].sort((a, b) => a - b));
    expect([phy.values[0], phy.values.at(-1)]).toEqual([4219.61, 5000]);
  });
});

describe("本体和召唤物", () => {
  /** 一段里召唤物打了多少、几下 */
  const withSummons = (part: SegmentSummary, total: number, hits = 5): SegmentSummary => ({ ...part, summons: { hits, total, dps: part.frames > 0 ? total / (part.frames / 30) : 0 } });
  const split = (attack: number, skill: number) => ({
    attack: withSummons(steady.attack, attack),
    skill: withSummons(steady.skill, skill),
    cycle: withSummons(steady.cycle, attack + skill),
  });
  const owners = (view: ResultView) => view.phases.map((phase) => phase.owners.map(({ owner, dps, share }) => [owner, Number(dps.toFixed(2)), Number(share.toFixed(2))]));

  test("每一段各写本体、召唤物多少；有一段只有一边打出伤害的，那一段只写那一边", () => {
    // 普攻期 5000、技能期 8000，召唤物各打了 1000、8000
    expect(owners(viewOf({ steady: split(1000, 8000) }))).toEqual([
      [["本体", 80, 0.8], ["召唤物", 20, 0.2]],
      [["召唤物", 320, 1]],
      [["本体", 53.33, 0.31], ["召唤物", 120, 0.69]],
    ]);
    // 普攻期只有本体、技能期只有召唤物，也是两边都有
    expect(owners(viewOf({ steady: split(0, 8000) })).slice(0, 2)).toEqual([[["本体", 100, 1]], [["召唤物", 320, 1]]]);
  });

  test("全是一边打的不用分：没有召唤物、一只都不参与、只算召唤物", () => {
    const none = [[], [], []];
    expect(owners(viewOf({}))).toEqual(none);
    expect(owners(viewOf({ steady: split(0, 0) }))).toEqual(none);
    expect(owners(viewOf({ steady: split(5000, 8000) }))).toEqual(none);
    const nothing = { ...NOTHING, summons: { hits: 0, total: 0, dps: 0 } };
    expect(owners(viewOf({ steady: { attack: nothing, skill: nothing, cycle: nothing } }))).toEqual(none);
  });

  test("单击分开列，同一个数两边都有时各写各的", () => {
    const hitKinds = [
      { segment: "attack", type: "phy", value: 100 },
      { segment: "attack", type: "phy", value: 100, summon: true },
      { segment: "attack", type: "mag", value: 30, summon: true },
      { segment: "skill", type: "mag", value: 50, summon: true },
    ] as const;
    const [attack, skill] = viewOf({ hitKinds: [...hitKinds] }).phases;
    expect([attack.singles, attack.summonSingles]).toEqual([[{ type: "phy", values: [100] }], [{ type: "phy", values: [100] }, { type: "mag", values: [30] }]]);
    expect([skill.singles, skill.summonSingles]).toEqual([[], [{ type: "mag", values: [50] }]]);
  });
});

describe("几个敌人", () => {
  /** 每个敌人三段的 DPS；合计另算 */
  const enemiesOf = (list: [attack: number, skill: number, cycle: number][], summary: Partial<EnginePublicSummary> = {}) => {
    const dps = (value: number) => ({ ...NOTHING, dps: value });
    const enemies = list.map(([attack, skill, cycle]) => ({ attack: dps(attack), skill: dps(skill), cycle: dps(cycle) }));
    const sum = (i: number) => dps(list.reduce((total, one) => total + one[i], 0));
    return viewOf({ steady: { attack: sum(0), skill: sum(1), cycle: sum(2) }, enemies, ...summary });
  };
  const lines = ({ enemies }: ResultView) => enemies.map(({ first, last, attack, skill, cycle }) => [first, last, attack, skill, cycle]);

  test("数值全不同：一个一行，占比按周期算，合起来是 1", () => {
    const view = enemiesOf([[100, 300, 200], [50, 150, 100], [25, 75, 100]]);
    expect(view.enemyCount).toBe(3);
    expect(lines(view)).toEqual([[1, 1, 100, 300, 200], [2, 2, 50, 150, 100], [3, 3, 25, 75, 100]]);
    expect(view.enemies.map(({ share }) => share)).toEqual([0.5, 0.25, 0.25]);
  });

  test("挨着的几个显示出来一样的并成一行，数字还是每个各多少；不挨着的不并", () => {
    const view = enemiesOf([[100, 300, 200], [0, 150, 100], [0, 150.001, 100], [0, 150, 100]]);
    expect(lines(view)).toEqual([[1, 1, 100, 300, 200], [2, 4, 0, 150, 100]]);
    expect(view.enemies[1].share).toBe(0.2);
    expect(lines(enemiesOf([[1, 1, 1], [2, 2, 2], [1, 1, 1]]))).toHaveLength(3);
  });

  test("只比显示出来的几行：只放一次的看技能期，占比也按技能期算", () => {
    const view = enemiesOf([[1, 300, 200], [2, 300, 100]], { once: true });
    expect(view.enemies).toEqual([{ first: 1, last: 2, attack: 1, skill: 300, cycle: 200, share: 0.5 }]);
  });

  test("一点伤害都没有时占比是 0，不是 NaN", () => {
    expect(enemiesOf([[0, 0, 0], [0, 0, 0]]).enemies).toMatchObject([{ first: 1, last: 2, share: 0 }]);
  });
});

describe("随机范围", () => {
  const rangeOf = (min: number, max: number, summary: Partial<EnginePublicSummary> = {}) =>
    viewOf(summary, { dice: { seeds: 64, cycleDps: { min, max } } }).range;

  test("给最小到最大；两头显示出来一样的、没有稳态范围的不给", () => {
    expect(rangeOf(11644.76, 12438.75)).toEqual({ min: 11644.76, max: 12438.75 });
    expect(rangeOf(2824.0441, 2824.0449)).toBeNull();
    expect(viewOf({}, { dice: { seeds: 1, cycleDps: null } }).range).toBeNull();
  });

  test("只有一行的，范围就是那一行的；开了就不关的，引擎给的是整段平均的范围，没有那一行，不给", () => {
    expect(rangeOf(1, 2, { once: true })).toEqual({ min: 1, max: 2 });
    expect(rangeOf(1, 2, { idle: true, mode: "whole" })).toEqual({ min: 1, max: 2 });
    expect(rangeOf(1, 2, { mode: "whole" })).toBeNull();
  });
});

describe("旧公式", () => {
  const part = (dps: object, total: object = dps) => ({ dph: 0, dps: { phy: 0, mag: 0, pure: 0, ep: 0, ...dps }, total_damage: { phy: 0, mag: 0, pure: 0, ep: 0, ...total } });
  const output = (attack: object, skill: object, cycle: object) => ({ attack, skill, cycle, logs: [] }) as unknown as CalculatorOutput;

  test("三行，只有 DPS、构成、总伤；元素伤害的键换成引擎的", () => {
    const view = formulaView(output(part({ phy: 100 }, { phy: 130 }), part({ phy: 300, ep: 100 }, { phy: 9000, ep: 3000 }), part({ phy: 200 })))!;
    expect(rows(view)).toEqual([["普攻期", 100, 130, null, null], ["技能期", 400, 12000, null, null], ["周期", 200, 200, null, null]]);
    expect(view.phases[1].parts).toEqual([{ type: "phy", dps: 300, share: 0.75 }, { type: "element", dps: 100, share: 0.25 }]);
    expect(tiles(view)).toEqual([["周期 DPS", 200], ["普攻期 DPS", 100], ["技能期 DPS", 400], ["技能期总伤", 12000]]);
    expect(view).toMatchObject({ mode: null, enemyCount: 1, enemies: [], range: null });
    expect(view.phases.every(({ atk, attackSpeed, singles }) => atk === null && attackSpeed === null && singles.length === 0)).toBe(true);
  });

  test("一种伤害算出来不是数、是负的，当 0，别的照算", () => {
    const view = formulaView(output(part({ phy: NaN, mag: 50 }), part({ phy: -20, pure: 10 }), part({ phy: Infinity, mag: 1 })))!;
    expect(view.phases.map(({ dps, total, parts }) => [dps, total, parts.map(({ type }) => type)])).toEqual([[50, 50, ["mag"]], [10, 10, ["pure"]], [1, 1, ["mag"]]]);
  });

  test("没有一个数大于 0：没有视图；只有总伤的也算有", () => {
    expect(formulaView(output(part({}), part({}), part({})))).toBeNull();
    expect(formulaView(output(part({ phy: NaN }), part({ phy: -1 }), part({})))).toBeNull();
    expect(formulaView(output(part({}), part({}, { phy: 5 }), part({})))?.tiles[3].value).toBe(5);
  });
});

test("还没有结果时照平常的样子排，数字都是「—」；换成空的以后摆法不变，本来没有的还是没有", () => {
  const usual = viewOf({});
  expect(PENDING_VIEW.tiles.map(({ key, label }) => [key, label])).toEqual(usual.tiles.map(({ key, label }) => [key, label]));
  expect(PENDING_VIEW.tiles.map(({ value }) => formatRounded(value))).toEqual(["—", "—", "—", "—"]);
  expect(PENDING_VIEW.phases.every(({ total, seconds, hits }) => [total, seconds, hits].every((value) => formatExact(value!) === "—"))).toBe(true);
  const blank = blankView(usual);
  expect(blank.tiles.map(({ label, value, parts }) => [label, formatRounded(value), parts])).toEqual(usual.tiles.map(({ label }) => [label, "—", []]));
  const formula = { ...usual, phases: usual.phases.map((phase) => ({ ...phase, seconds: null })), enemies: [{ first: 1, last: 2, attack: 1, skill: 2, cycle: 3, share: 0.5 }] };
  expect(blankView(formula).phases.map(({ seconds }) => seconds)).toEqual([null, null, null]);
  expect(blankView(formula).enemies).toEqual([{ first: 1, last: 2, attack: NaN, skill: NaN, cycle: NaN, share: 0 }]);
});

test("数字怎么写：千分位，详细版最多两位小数、去掉末尾的 0，简洁版取整；范围两头一样的只写一个", () => {
  expect([6683.6, 11971.4444, 1101, 0.005, 1234567.891].map(formatExact)).toEqual(["6,683.6", "11,971.44", "1,101", "0.01", "1,234,567.89"]);
  expect([11971.44, 0.4, 1161482.36].map(formatRounded)).toEqual(["11,971", "0", "1,161,482"]);
  expect([formatRange({ min: 1673.1, max: 2788.5 }), formatRange({ min: 1000, max: 1000.001 })]).toEqual(["1,673.1～2,788.5", "1,000"]);
  // 攻击力、攻速照游戏里的写法
  expect([1374.136, 100, 130.5].map(formatAttribute)).toEqual(["1374.14", "100", "130.5"]);
  expect(formatRange({ min: 1673.1, max: 2788.5 }, formatAttribute)).toBe("1673.1～2788.5");
});
