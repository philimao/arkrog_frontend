/**
 * 一套方案写成字、两套方案怎么比、复制出去的是什么。
 * 方案用真实的 store 动作摆；伤害的数随手写，算得对不对不归这里管。
 */
import { beforeAll, expect, test } from "vitest";
import type { ResultView } from "~/modules/Tool/DamageCalculator/OperatorSection/result-view";
import type { Scheme } from "~/modules/Tool/DamageCalculator/scheme/scheme";
import { bestOperatorHp } from "~/modules/Tool/DamageCalculator/relics/operator-hp";
import { copyText } from "~/modules/Tool/DamageCalculator/scheme/copy-text";
import { diffSchemes, sceneChanges } from "~/modules/Tool/DamageCalculator/scheme/diff";
import { changeText, compareMetrics, focusMetric, focusedComparison, summaryMetrics, isSameKind, targetDps } from "~/modules/Tool/DamageCalculator/scheme/metrics";
import fixture from "./data/relic-routing.json";
import { createCalculator } from "./engine/harness";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
let store: () => Any;
let scheme: () => Scheme;
let pick: (name: string) => void;

const enemyCount = { key: "enemyCount", kind: "count", label: "敌人数量", min: 1, max: 6, default: 1 };
const catalog = { schemaVersion: 0, operators: [{ id: "x", name: "银灰", tokenIds: [], skills: [{ id: "skchr_svrash_3", scenarioOptions: [enemyCount] }] }], noDamageSkills: {} };

beforeAll(async () => {
  await createCalculator();
  const { useDamageCalculatorStore } = await import("~/stores/damageCalculatorStore");
  const { useGameDataStore } = await import("~/stores/gameDataStore");
  const { describeScheme } = await import("~/modules/Tool/DamageCalculator/scheme/scheme");
  const { skill_table, uniequip_table } = useGameDataStore.getState() as Any;
  store = useDamageCalculatorStore.getState as Any;
  pick = (name) => store().setActiveCharName(name, skill_table, uniequip_table);
  scheme = () => describeScheme(store(), "某主题")!;
  const { getRelicsData, getRelicWrappers } = await import("~/stores/damageCalculator/calcUtils/relicUtils");
  const own = Object.fromEntries(Object.values(fixture.relics).filter(({ topic }) => topic === "rogue_5").map((relic) => [relic.id, { ...relic, type: "RELIC", pinyin: "x", rarity: "RARE" }]));
  const relics = getRelicsData({ rogue_5: own } as Any, { rogue_5: own } as Any, "rogue_5" as Any);
  useDamageCalculatorStore.setState({ relicDataMap: { rogue_5: relics }, relicWrapperMap: { rogue_5: getRelicWrappers(relics) } } as Any);
  await store().setRogueKey("rogue_5");
  pick("银灰");
  store().setEngineCatalog(catalog);
}, 60_000);

const view = (cycle: number, patch: Partial<ResultView> = {}): ResultView => {
  const phase = (key: "attack" | "skill" | "cycle", label: string, dps: number) => ({ key, label, dps, parts: [], owners: [], total: dps * 10, seconds: 10, hits: 5, atk: null, attackSpeed: null, singles: [], summonSingles: [] });
  return { phases: [phase("attack", "普攻期", 100), phase("skill", "技能期", 900.5), phase("cycle", "周期", cycle)], tiles: [], mode: null, enemyCount: 1, enemies: [], range: null, ...patch };
};
const enemiesOf = (main: number) => ({ enemyCount: 3, enemies: [{ first: 1, last: 1, attack: 1, skill: 2, cycle: main, share: 1 }, { first: 2, last: 3, attack: 1, skill: 2, cycle: main / 2, share: 0.5 }] });
const relicIds = () => Object.values(store().relicWrapperMap.rogue_5 as Record<string, Any>);

test("写成的字和页面上一样；主题自己的开关只在那个主题里有", () => {
  const { operator, output, brief, relics } = scheme();
  expect(operator.map(({ label, value }) => `${label}：${value}`)).toEqual([
    "干员：银灰", "精英化：精英 2", "等级：Lv.90", "潜能：潜能 6", expect.stringMatching(/^技能：S3 /), "技能等级：专精三", expect.stringMatching(/^模组：X-.+ Lv\.3$/), "伺烛客：否", "在化境地块上：否",
  ]);
  expect(output).toEqual([{ key: "enemyCount", label: "敌人数量", value: "1" }]);
  expect(brief).toMatchObject({ operator: "银灰", skillIndex: 3, targets: 1, enemy: "木桩" });
  expect(relics).toEqual([]);
});

test("一模一样的没有差别；改哪里列哪里，改回去就没有了", () => {
  const before = scheme();
  expect(diffSchemes(before, scheme())).toMatchObject({ count: 0, tables: [], enemy: [] });
  store().setCandleHolder(true);
  store().setLevel(60);
  store().setEngineScenario({ enemyCount: 3 });
  store().setCharsModifier("银灰", { atkOutPercent: 0, atkInPercent: 30, atkFinal: 0, atkSpd: 0 });
  const diff = diffSchemes(before, scheme());
  expect(diff.count).toBe(4);
  expect(diff.tables).toEqual([
    { title: "干员配置", rows: [["等级", "Lv.90", "Lv.60"], ["伺烛客", "否", "是"]] },
    { title: "输出条件", rows: [["敌人数量", "1", "3"]] },
    { title: "手动加成", rows: [["局内攻击力", "0%", "+30%"]] },
  ]);
  expect(sceneChanges(before, scheme())).toEqual(["1 → 3 目标"]);
  store().setCandleHolder(false);
  store().setLevel(90);
  store().setEngineScenario({});
  store().setCharsModifier("银灰", { atkOutPercent: 0, atkInPercent: 0, atkFinal: 0, atkSpd: 0 });
  expect(diffSchemes(before, scheme()).count).toBe(0);
});

test("藏品：新带的、拿掉的分开列；两边都带着的，停用、层数、勾选变了另列", async () => {
  const layered = relicIds().find(({ hasLayer, disabled }) => hasLayer && !disabled)!;
  const [plain, other] = relicIds().filter(({ id, hasLayer, disabled }) => !hasLayer && !disabled && !bestOperatorHp(store().relicDataMap.rogue_5[id]));
  await store().setSelectedIds([layered.id, plain.id]);
  store().setRelicLayer(layered.id, "2");
  const before = scheme();
  await store().setSelectedIds([layered.id, other.id]);
  store().setRelicLayer(layered.id, "3");
  store().updateRelic(layered.id, "userActive", false);
  const diff = diffSchemes(before, scheme());
  expect([diff.relics.added, diff.relics.removed].map((items) => items.map(({ id }) => id))).toEqual([[other.id], [plain.id]]);
  expect(diff.relics).toMatchObject({ before: 2, after: 2 });
  expect(diff.tables.map(({ title, rows }) => [title, rows.map(([name, ...values]) => [name, ...values.map((value) => value!.replace(/^[^\d]* (?=\d+$)/, "").replace(" 层", ""))])])).toEqual([
    ["藏品状态与触发条件", [[layered.name, "启用", "停用"]]],
    ["藏品层数与数量", [[layered.name, "2", "3"]]],
  ]);
  expect(diff.count).toBe(4);
  store().updateRelic(layered.id, "userActive", true);
  await store().setSelectedIds([]);
});

test("换关卡、换敌人算跨场景；敌人的属性跟着变，不另算几处不同。都打木桩的，木桩自己填的数算", async () => {
  const before = scheme();
  const { enemies } = store().levelData;
  const real = enemies.find(({ id }: Any) => id !== "enemy_000_dummy");
  store().setEnemyData(real);
  const toEnemy = diffSchemes(before, scheme());
  expect(toEnemy.tables.map(({ title }) => title)).toEqual(["作战环境"]);
  expect(toEnemy.enemy.length).toBeGreaterThan(0);
  expect(toEnemy.count).toBe(toEnemy.tables[0].rows.length);
  expect(sceneChanges(before, scheme())).toContain("敌人变化");

  store().setEnemyData(enemies.find(({ id }: Any) => id === "enemy_000_dummy"));
  const { enemyBase } = store();
  const dummy = scheme();
  store().setEnemyBase({ ...enemyBase, attributes: { ...enemyBase.attributes, def: 1234 } });
  const edited = diffSchemes(dummy, scheme());
  expect(edited.tables).toEqual([{ title: "木桩属性", rows: [["防御力", expect.any(String), "1,234"]] }]);
  expect(edited.enemy).toEqual([]);
  expect(sceneChanges(dummy, scheme())).toEqual(["木桩变化"]);
  store().setEnemyBase(enemyBase);
});

test("伤害一项一项对上：有一边是几个敌人的才写合计、主目标；缺的是 null，不当成 0", () => {
  expect(compareMetrics(view(1000), view(1500))).toEqual([{ label: "周期 DPS", before: 1000, after: 1500 }, { label: "技能期总伤", before: 9005, after: 9005 }]);
  expect(compareMetrics(view(1000), view(3000, enemiesOf(1200)))).toEqual([
    { label: "合计 DPS", before: 1000, after: 3000 },
    { label: "主目标 DPS", before: 1000, after: 1200 },
    { label: "技能期总伤", before: 9005, after: 9005 },
  ]);
  expect(compareMetrics(view(1000), null)[0]).toEqual({ label: "周期 DPS", before: 1000, after: null });
  // 开了就不关的没有周期，也没有总伤
  const endless = view(0, { phases: view(0).phases.slice(0, 2).map((phase) => ({ ...phase, total: null })) });
  expect(compareMetrics(view(1000), endless)).toEqual([{ label: "DPS", before: 1000, after: 900.5 }, { label: "技能期总伤", before: 9005, after: null }]);
  expect(isSameKind({ view: view(1), formula: false }, { view: endless, formula: false })).toBe(false);
  expect(isSameKind({ view: view(1), formula: false }, { view: view(2), formula: true })).toBe(false);
  // 说是几个敌人、又没有逐个给的，不知道主目标是多少
  expect(targetDps(view(1000, { enemyCount: 3 }))).toBeNull();
});

test("变化怎么写：涨跌一位小数，差一点点也看得出，原来是 0 的说不出", () => {
  const cases = [[1000, 1234], [1000, 500], [1000, 1000], [1000, 1000.1], [1000, 999.9], [0, 5], [0, 0], [null, 5], [5, null], [1, 100]] as const;
  expect(cases.map(([before, after]) => changeText(before, after))).toEqual(["+23.4%", "-50.0%", "持平", "+<0.1%", "-<0.1%", null, "持平", null, null, "+9900%"]);
});

test("复制：先是用谁、打谁、带了什么，再是伤害；公式估算的写明", async () => {
  const relic = relicIds().find(({ hasLayer, disabled }) => hasLayer && !disabled)!;
  const bare = copyText(scheme(), view(1000), { formula: false, assumptions: [] });
  expect(bare).toContain("\n无藏品\n");
  expect(bare).not.toMatch(/手动加成|计算假设|公式估算|主目标|undefined|null/);
  await store().setSelectedIds([relic.id]);
  store().setCharsModifier("银灰", { atkOutPercent: 0, atkInPercent: 30, atkFinal: 0, atkSpd: 0 });
  const text = copyText(scheme(), view(3000.126, { ...enemiesOf(1200), range: { min: 2900, max: 3100 } }), { formula: true, assumptions: ["站桩"] });
  const parts = ["银灰 S3 ", "某主题 · N", "敌人 木桩", "敌人数量 1", "精英 2 · Lv.90 · 潜能 6 · 专精三", "手动加成：局内攻击力 +30%", `藏品（1）：${relic.name}（`, "公式估算", "周期 DPS（合计） 3,000.13", "主目标 DPS 1,200", "技能期总伤 9,005", "随机波动 2,900～3,100", "- 站桩"];
  const places = parts.map((part) => text.indexOf(part));
  expect(places).not.toContain(-1);
  expect(places).toEqual([...places].sort((a, b) => a - b));
  await store().setSelectedIds([]);
  store().setCharsModifier("银灰", { atkOutPercent: 0, atkInPercent: 0, atkFinal: 0, atkSpd: 0 });
});

test("恢复基准：摆的一切都回到记下的那时候，再撤销也回得来", async () => {
  const before = scheme();
  const restore = store().captureInputs();
  await store().setRogueKey("rogue_6");
  pick("维什戴尔");
  const after = scheme();
  const undo = store().captureInputs();
  restore();
  expect(scheme()).toEqual(before);
  undo();
  expect(scheme()).toEqual(after);
  restore();
});

test("手机摘要单目标不重复列，合计和主目标分开，零和缺值分开", () => {
  expect(summaryMetrics(view(0),1).map(row=>[row.label,row.value])).toEqual([["周期 DPS",0],["技能期总伤",9005]]);
  expect(summaryMetrics(view(3000,enemiesOf(1200)),3).map(row=>[row.label,row.value])).toEqual([["合计 DPS",3000],["主目标 DPS",1200],["技能期总伤",9005]]);
  expect(summaryMetrics(view(NaN,{enemyCount:3}),3).map(row=>row.value)).toEqual([null,null,9005]);
});

test("选中主目标或技能总伤时，基准和试选也按同一指标比较", () => {
  const single = view(1000);
  const several = view(3000, enemiesOf(1200));
  const endless = view(0, { phases: single.phases.slice(0, 2).map((phase) => ({ ...phase, total: null })) });
  expect(focusMetric(several, "target")).toBe("target");
  expect(focusMetric(single, "target")).toBe("main");
  expect(focusMetric(endless, "skillTotal")).toBe("main");
  expect(focusedComparison(single, several, "target")).toEqual({ label: "主目标 DPS", before: 1000, after: 1200 });
  expect(focusedComparison(endless, several, "skillTotal")).toEqual({ label: "技能期总伤", before: null, after: 9005 });
  expect(focusedComparison(several, null, "target")).toEqual({ label: "主目标 DPS", before: 1200, after: null });
  expect(focusedComparison(several, single, "main")).toEqual(compareMetrics(several, single)[0]);
});
