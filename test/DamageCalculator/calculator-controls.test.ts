/** 配置区几个控件背后的规则：选干员、挑藏品、关卡的几种难度、技能摘要、边填边生效。都是纯函数，点击在页面上核对 */
import { beforeEach, expect, test, vi } from "vitest";
import type { CharData, RelicWrapper } from "~/types/gameData";
import { listedStages, stageChoice, stageLabel, stageToOpen } from "~/modules/Tool/DamageCalculator/EnemySection/stage-options";
import { skillFacts } from "~/modules/Tool/DamageCalculator/OperatorSection/skill-facts";
import { findRelics, NO_FILTER, tagsOf, type RelicFilter } from "~/modules/Tool/DamageCalculator/RelicSection/relic-filter";
import { isCompleteNumber } from "~/modules/Tool/DamageCalculator/use-live-text";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
const saved = new Map<string, string>();
const localStorage = { getItem: (key: string) => saved.get(key) ?? null, setItem: (key: string, value: string) => void saved.set(key, value), removeItem: (key: string) => void saved.delete(key) };
vi.stubGlobal("localStorage", localStorage);
vi.stubGlobal("window", { localStorage });
// 几个计算器模块互相引用，要先从入口进
await import("~/modules/Tool/DamageCalculator/calculator");
const { findOperators, quickOperators, isSupported, noteRecent, obtainable, readRecent, RECENT_LIMIT } = await import("~/modules/Tool/DamageCalculator/OperatorSection/operator-list");
const { frequentRelics, noteRelicUse } = await import("~/modules/Tool/DamageCalculator/RelicSection/relic-use");
const { calculatorStorage, createBaseState } = await import("~/stores/damageCalculator/localStorage");
const { withoutInputs } = await import("~/stores/damageCalculator/calcUtils/savedOperator");
beforeEach(() => saved.clear());

const operator = (name: string, profession: string, ...skills: string[]) => ({ name, profession, isNotObtainable: false, skills: skills.map((skillId) => ({ skillId })) }) as unknown as CharData;
const SKILLS = Object.fromEntries([["a1", "强力击"], ["a2", "爆裂黎明"], ["b1", "黎明将至"], ["c1", "治疗"]].map(([id, name]) => [id, { levels: [{ name }] }])) as Any;
const LIST = [operator("甲", "SNIPER", "a1", "a2"), operator("乙", "CASTER", "b1"), operator("黎明", "MEDIC", "c1")];
const names = (filter: Partial<Parameters<typeof findOperators>[2]>) =>
  findOperators(LIST, SKILLS, { query: "", professions: [], ...filter }).map(({ charData, skill }) => charData.name + (skill ? ` ${skill.index}-${skill.name}` : ""));

test("选干员：几个职业满足一个就行，和搜索、最近使用同时满足才列；搜到技能的一个技能一格", () => {
  expect(names({})).toEqual(["甲", "乙", "黎明"]);
  expect(names({ professions: ["SNIPER", "CASTER"] })).toEqual(["甲", "乙"]);
  expect(names({ query: "黎明" })).toEqual(["甲 2-爆裂黎明", "乙 1-黎明将至", "黎明"]);
  expect(names({ query: "黎明", professions: ["CASTER"] })).toEqual(["乙 1-黎明将至"]);
  // 最近使用照用的先后；认不得的跳过
  expect(names({ within: ["黎明", "没有这个人", "甲"] })).toEqual(["黎明", "甲"]);
  expect(names({ within: ["黎明"], professions: ["SNIPER"] })).toEqual([]);
});

test("精简从筛过的名单选六人，当前、最近优先，不补回已排除的职业", () => {
  const all = Array.from({ length: 9 }, (_, i) => ({ charData: operator(String(i), "CASTER") }));
  const picked = quickOperators(all, "8", ["7", "8", "没有", "2"]);
  expect(picked.map(({ charData }) => charData.name)).toEqual(["8", "7", "2", "0", "1", "3"]);
  expect(quickOperators(all.slice(0, 1), "8", ["7"])).toEqual([all[0]]);
});

test("拿不到的、不是干员的不列；算不算得了看清单和公式", () => {
  const list = [...LIST, { ...LIST[0], name: "丙", isNotObtainable: true }, operator("召唤物", "TOKEN")];
  expect(obtainable(list).map(({ name }) => name)).toEqual(["甲", "乙", "黎明"]);
  const catalog = { operators: [{ name: "乙", skills: [{ id: "b1", scenarioOptions: [] }] }], noDamageSkills: { c1: "" } } as Any;
  expect(LIST.map((charData) => isSupported(charData, catalog))).toEqual([false, true, false]);
  expect(LIST.map((charData) => isSupported(charData, null))).toEqual([false, false, false]);
});

test("最近使用：新的在前，不重样，只记几名；重置以后还在", () => {
  expect(readRecent()).toEqual([]);
  for (let i = 0; i <= RECENT_LIMIT; i++) noteRecent(`干员${i}`);
  noteRecent("干员5");
  expect(readRecent()).toHaveLength(RECENT_LIMIT);
  expect(readRecent().slice(0, 3)).toEqual(["干员5", "干员10", "干员9"]);
  expect(readRecent()).not.toContain("干员0");
  noteRelicUse([], ["甲"], 1);
  expect(withoutInputs(calculatorStorage.read()!, "rogue_6" as Any)).toMatchObject({ recent: readRecent(), relicUse: { 甲: { count: 1, at: 1 } } });
});

test("藏品用过几次：只算出来时新带着的，试了又取消的、原来就有的不算；别的存档不动", () => {
  calculatorStorage.write({ ...createBaseState(), charName: "银灰" });
  noteRelicUse(["甲"], ["甲", "乙"], 100);
  noteRelicUse(["甲", "乙"], ["甲"], 200);
  noteRelicUse(["甲"], ["甲", "乙", "丙"], 300);
  expect(calculatorStorage.read()).toMatchObject({ charName: "银灰", relicUse: { 乙: { count: 2, at: 300 }, 丙: { count: 1, at: 300 } } });
  expect(calculatorStorage.read()!.relicUse).not.toHaveProperty("甲");
});

test("挑藏品：标签满足一个就行；不能选的排在后面，也能不列；说明随难度变的只列一档", () => {
  const relic = (id: string, name: string, patch: Partial<RelicWrapper> = {}) => ({ id, name, usage: "", rarity: "RARE", pinyin: "", initials: "", hasLayer: false, disabled: false, ...patch }) as RelicWrapper;
  const list = [
    relic("r_final_1", "结局藏品"), relic("r_1", "没用的", { disabled: true, hasLayer: true }), relic("r_2", "快剑", { usage: "攻击速度+10", pinyin: "kuaijian", initials: "KJ" }), relic("r_3", "金酒之杯", { hasLayer: true, rarity: "NORMAL" }),
    relic("r_9", "基础"), relic("r_9_a", "一档"), relic("r_9_b", "二档"), relic("r_9_c", "三档"),
  ];
  const wrappers = Object.fromEntries(list.map((item) => [item.id, item]));
  const find = (filter: Partial<RelicFilter>, topic = "rogue_4", difficulty = 15) => findRelics(wrappers, { ...NO_FILTER, ...filter }, { topic, difficulty, hasCondition: (id) => id === "r_2" }).map(({ name }) => name);
  expect(find({})).toEqual(["结局藏品", "快剑", "金酒之杯", "三档", "没用的"]);
  expect([0, 3, 6, 9].map((difficulty) => find({}, "rogue_4", difficulty)[3])).toEqual(["基础", "一档", "二档", "三档"]);
  expect(find({ hideUseless: true })).not.toContain("没用的");
  expect(find({ tags: ["结局", "攻速"] })).toEqual(["结局藏品", "快剑"]);
  expect([find({ query: "kuai" }), find({ query: "kj" }), find({ query: "速度" }), find({ rarity: "NORMAL" })]).toEqual([["快剑"], ["快剑"], ["快剑"], ["金酒之杯"]]);
  expect([find({ only: "layer" }), find({ only: "condition" })]).toEqual([["金酒之杯"], ["快剑"]]);
  // 换了主题，上一个主题专属的标签不算数
  expect(find({ tags: ["美愿"] })).toEqual(["金酒之杯"]);
  expect(find({ tags: ["美愿"] }, "rogue_5")).toHaveLength(5);
  expect(["rogue_4", "rogue_5", "rogue_6"].map((topic) => tagsOf(topic).slice(0, 2))).toEqual([["美愿", "结局"], ["伺烛", "化境"], ["结局", "攻速"]]);
});

test("关卡：有普通版的紧急不单独列；换关时打着紧急的还是紧急；带着领袖加强的藏品直接是加强版", () => {
  const stage = (id: string, name: string, isElite = 0) => ({ id, name, isElite }) as Any;
  const list = [stage("n1", "甲"), stage("e1", "甲", 1), stage("n2", "乙"), stage("e2", "乙", 1), stage("e3", "只有紧急", 1), stage("n4", "只有普通")];
  const ids = new Set(list.map(({ id }) => id));
  const exists = (id: string) => ids.has(id);
  expect(listedStages(list).map(({ id }) => id)).toEqual(["n1", "n2", "e3", "n4"]);
  expect(stageChoice(list, list[1], exists)).toMatchObject({ current: { id: "n1" }, difficulty: { normal: "n1", elite: "e1" }, boss: null });
  expect(stageChoice(list, list[4], exists)).toMatchObject({ current: { id: "e3" }, difficulty: null });
  expect([stageToOpen(list, list[2], list[1], [], exists), stageToOpen(list, list[2], list[0], [], exists), stageToOpen(list, list[5], list[1], [], exists)]).toEqual(["e2", "n2", "n4"]);
  expect(["普通 · 猎犬病原", "紧急 · 猎犬病原", "BOSS · 某人", "普通人"].map((name) => stageLabel({ name } as Any))).toEqual(["猎犬病原", "猎犬病原", "BOSS · 某人", "普通人"]);
});

test("技能摘要：初始、消耗、持续或者几发弹药；没有的不写", () => {
  const level = (patch: object, sp = { initSp: 10, spCost: 30 }) => ({ spData: sp, duration: 0, durationType: "NONE", blackboard: [], ...patch }) as Any;
  const text = (skill: Any) => skillFacts(skill).map(({ before, value, after }) => `${before}${value}${after ?? ""}`);
  expect(text(level({ duration: 20 }))).toEqual(["初始10", "消耗30", "持续20秒"]);
  expect(text(level({ durationType: "AMMO", blackboard: [{ key: "attack@trigger_time", value: 6 }] }))).toEqual(["初始10", "消耗30", "6发弹药"]);
  expect(text(level({ durationType: "AMMO", blackboard: [{ key: "cnt", value: 6 }] }))).toEqual(["初始10", "消耗30"]);
  expect(text(level({}, { initSp: 0, spCost: 0 }))).toEqual([]);
});

test("边填边生效：填完整了的数才算，空着的、只有负号的还按原来的", () => {
  expect(["0", "12", "-3", "1.5", ".5", "１２", " 7 "].map(isCompleteNumber)).not.toContain(false);
  expect(["", " ", "-", ".", "1e9", "12a", "--1"].map(isCompleteNumber)).not.toContain(true);
});

test("常用只排当前候选，先看次数，再看时间，没有记录就留空", () => {
  const items = ["甲","乙","丙","丁"].map(id=>({id}));
  expect(frequentRelics(items)).toEqual([]);
  noteRelicUse([],["甲","其他主题"],1);
  noteRelicUse([],["甲","乙"],2);
  noteRelicUse([],["丙"],3);
  expect(frequentRelics(items,calculatorStorage.read()?.relicUse).map(item=>item.id)).toEqual(["甲","丙","乙"]);
});

test("摘要位置是可选偏好，重置整套配置时保留", () => {
  expect(withoutInputs({...createBaseState(),summaryTop:true},"rogue_6" as Any).summaryTop).toBe(true);
  expect(withoutInputs(createBaseState(),"rogue_6" as Any).summaryTop).toBeUndefined();
});

test("手机优先，平板与矮屏保留结果栏，其余宽屏摆电脑两栏", async () => {
  const {calculatorMode,TWO_COLUMNS_QUERY}=await import("~/modules/Tool/DamageCalculator/layout/media");
  const {PHONE}=await import("~/components/ui/media");
  const mode=(...matches:string[])=>calculatorMode(q=>matches.includes(q));
  expect(mode(PHONE.slice(7))).toBe("phone");
  expect(mode()).toBe("tablet");
  expect(mode(TWO_COLUMNS_QUERY)).toBe("desktop");
});

test("只识别入口页的资源清单，不把错误页和其他脚本当成版本", async () => {
  const { manifestPath } = await import("~/modules/Tool/DamageCalculator/layout/use-page-update");
  expect(manifestPath('<link rel="modulepreload" href="/assets-v2/manifest-f17a0d09.js"/>')).toBe("/assets-v2/manifest-f17a0d09.js");
  expect(manifestPath('<script src="/assets-v2/manifest-f17a0d09.js"></script>')).toBeUndefined();
  expect(manifestPath("服务暂时不可用")).toBeUndefined();
});
