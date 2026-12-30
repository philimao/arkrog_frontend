/**
 * 场景选项：清单怎么说，请求就怎么写；什么时候才显示；换干员、换技能时怎么整理。界面怎么摆见 `scenario-bar.test.ts`。
 */
import { describe, expect, test } from "vitest";
import catalogFixture from "./data/engine-catalog.json";
import { everyKind } from "./scenario-options";
import {
  ENGINE_API_VERSION,
  type EngineCatalog,
  type ScenarioOption,
  type ScenarioValue,
  type ScenarioWhen,
} from "~/modules/Tool/DamageCalculator/engine-api/types";
import { damageTypeStyle, damageTypesOf } from "~/modules/Tool/DamageCalculator/engine-client/damage-types";
import {
  isOptionUseful,
  keepScenario,
  pickScenario,
  resolveScenario,
  scenarioChoices,
  scenarioOperatorOf,
  scenarioOptionsOf,
  shownOptions,
  type ScenarioOperator,
  type ScenarioValues,
} from "~/modules/Tool/DamageCalculator/engine-client/scenario";

const real = catalogFixture as EngineCatalog;
/** 用例里只写技能号，干员从清单里找 */
const optionsOf = (catalog: EngineCatalog | null, skillKey: string | undefined) =>
  scenarioOptionsOf(catalog, { name: catalog?.operators.find(({ skills }) => skills.some(({ id }) => id === skillKey))?.name ?? "", skillKey: skillKey ?? "" });
const { blocking, policy, count, unknown, all } = everyKind;

describe("取值", () => {
  test("默认值：分近战位、远程位的按位置取；不认识的类型不发", () => {
    const rest = { placed: true, policy: "asap", count: 1 };
    expect(resolveScenario(all, {}, "MELEE")).toEqual({ blocking: true, ...rest });
    expect(resolveScenario(all, {}, "RANGED")).toEqual({ blocking: false, ...rest });
    expect(resolveScenario(all, {}, undefined)).toEqual({ blocking: false, ...rest });
    expect(resolveScenario([], { blocking: true }, "MELEE")).toEqual({});
  });

  test("用户选过的盖过默认值；没有这个选项、值不合法的不要", () => {
    const picked = { blocking: false, policy: "burst", count: 3 };
    expect(resolveScenario(all, picked, "MELEE")).toEqual({ placed: true, ...picked });
    expect(keepScenario(all, picked)).toEqual(picked);
    expect(keepScenario([policy], picked)).toEqual({ policy: "burst" });
    const bads: Record<string, ScenarioValue>[] = [{ count: 4 }, { count: 1.5 }, { count: "1" }, { policy: "keep" }, { blocking: "1" }, { future: 5 }, { gone: true }];
    for (const bad of bads) expect(keepScenario(all, bad), JSON.stringify(bad)).toEqual({});
  });

  test("点回默认值的不算选过：各技能默认不同的，换技能以后按那个技能的默认走", () => {
    const chargedOf = (skillKey: string) => optionsOf(real, skillKey).find(({ key }) => key === "charged")!;
    const [second, third] = ["skchr_billro_2", "skchr_billro_3"].map(chargedOf);
    expect([second.default, third.default]).toEqual([false, true]);
    const on = pickScenario(second, { enemyCount: 2 }, true, "MELEE");
    expect(on).toEqual({ enemyCount: 2, charged: true });
    expect(pickScenario(second, on, false, "MELEE")).toEqual({ enemyCount: 2 });
    expect(pickScenario(third, {}, false, "MELEE")).toEqual({ charged: false });
    // 默认值分近战位、远程位的
    expect(pickScenario(blocking, {}, true, "MELEE")).toEqual({});
    expect(pickScenario(blocking, {}, true, "RANGED")).toEqual({ [blocking.key]: true });
  });

  test("每种类型能取哪些值", () => {
    expect(scenarioChoices(blocking).map(({ label, value }) => [label, value])).toEqual([["是", true], ["否", false]]);
    expect(scenarioChoices(policy)[1]).toEqual({ key: "burst", label: "攒满连放", value: "burst" });
    expect(scenarioChoices(count).map(({ value }) => value)).toEqual([1, 2, 3]);
    expect(scenarioChoices(unknown)).toEqual([]);
  });

  test("真清单：选项按技能查；清单没到、技能没接入时是空的", () => {
    expect(real.schemaVersion).toBe(ENGINE_API_VERSION);
    expect(resolveScenario(optionsOf(real, "skchr_svrash_3"), {}, "MELEE")).toEqual({ blocking: true, enemyCount: 1 });
    // 条件类的选项默认成立（清单里的默认值取最高档），「几个敌人」仍是 1
    expect(resolveScenario(optionsOf(real, "skchr_hodrer_1"), {}, "MELEE")).toEqual({ blocking: true, enemyControlled: true, enemyCount: 1 });
    expect(resolveScenario(optionsOf(real, "skchr_ray_2"), {}, "RANGED")).toEqual({ scoutZone: true });
    expect(resolveScenario(optionsOf(real, "skchr_leizi2_1"), {}, "MELEE")).toMatchObject({ chargePolicy: "keep", enemyCount: 1 });
    expect(resolveScenario(optionsOf(real, "skchr_mlynar_3"), {}, "MELEE")).toMatchObject({ enemyNear: true, enemyCount: 1 });
    expect(resolveScenario(optionsOf(real, "skchr_radian_1"), {}, "RANGED")).toEqual({ summonsInReach: 1, summonsOnly: false });
    // 同一个选项，各技能的范围可以不同：一技能放不下的值换过去就回到默认
    const radian = (skill: number) => optionsOf(real, `skchr_radian_${skill}`);
    expect([1, 2, 3].map((skill) => scenarioChoices(radian(skill)[0]).map(({ value }) => value))).toEqual([[0, 1], [0, 1, 2, 3], [0, 1, 2, 3]]);
    expect([1, 2, 3].map((skill) => resolveScenario(radian(skill), { summonsInReach: 2 }, "RANGED").summonsInReach)).toEqual([1, 2, 2]);
    for (const [catalog, id] of [[null, "skchr_svrash_3"], [real, "skchr_none"], [real, undefined], [real, "skchr_kroos2_1"]] as const)
      expect(optionsOf(catalog, id)).toEqual([]);
  });
});

describe("什么时候才显示", () => {
  /** 精英 2、90 级、没装模组 */
  const usual: ScenarioOperator = { phase: 2, level: 90, equip: null };

  test("每种条件单独判断：几项都要成立，几个模组装着一个就行", () => {
    const useful = (when: ScenarioWhen | undefined, operator: Partial<ScenarioOperator> = {}, scenario: ScenarioValues = {}) =>
      isOptionUseful({ ...blocking, when } as ScenarioOption, { ...usual, ...operator }, scenario);
    expect([useful(undefined), useful({}), useful({ never: true })]).toEqual([true, true, false]);

    const equip = [{ id: "a", minLevel: 2 }, { id: "b", minLevel: 1 }];
    const wearing = (id: string, level: number) => useful({ equip }, { equip: { id, level } });
    expect([wearing("a", 1), wearing("a", 2), wearing("a", 3), wearing("b", 1), wearing("c", 3)]).toEqual([false, true, true, true, false]);
    expect(useful({ equip })).toBe(false);

    const training = { phase: 1, level: 50 };
    const trained = (phase: number, level: number) => useful({ training }, { phase, level });
    expect([trained(0, 80), trained(1, 49), trained(1, 50), trained(2, 1)]).toEqual([false, false, true, true]);

    const scenario = [{ key: "count", atLeast: 3 }, { key: "blocking", is: false }];
    const values: ScenarioValues[] = [{ count: 3, blocking: false }, { count: 2, blocking: false }, { count: 3, blocking: true }, { count: 3 }, { count: "3", blocking: false }];
    expect(values.map((value) => useful({ scenario }, {}, value))).toEqual([true, false, false, false, false]);

    // 模组对了、练度不够，也不显示
    expect(useful({ equip, training }, { phase: 0, equip: { id: "b", level: 1 } })).toBe(false);
    expect(useful({ equip, never: true }, { equip: { id: "b", level: 1 } })).toBe(false);
  });

  const shownFor = (skillId: string, operator: Partial<ScenarioOperator> = {}, picked: ScenarioValues = {}) => {
    const options = optionsOf(real, skillId);
    return shownOptions(options, { ...usual, ...operator }, resolveScenario(options, picked, "MELEE")).map(({ key }) => key);
  };

  test("赫德雷 3：精英 0 还没有那个天赋，不问敌人有没有被晕眩；装了 Y 模组才问有没有阻挡", () => {
    const hodrer = (operator?: Partial<ScenarioOperator>) => shownFor("skchr_hodrer_3", operator);
    expect(hodrer({ phase: 0, level: 50 })).toEqual(["enemyCount"]);
    expect(hodrer({ phase: 1, level: 1 })).toEqual(["enemyControlled", "enemyCount"]);
    expect(hodrer({ equip: { id: "uniequip_002_hodrer", level: 3 } })).toEqual(["enemyControlled", "enemyCount"]);
    expect(hodrer({ equip: { id: "uniequip_003_hodrer", level: 1 } })).toEqual(["blocking", "enemyControlled", "enemyCount"]);
  });

  test("玛恩纳 3：3 个敌人起才问有没有阻挡，没有阻挡才问近不近。后出现的排在后面，不把「敌人数量」挤走", () => {
    const mlynar = (picked: ScenarioValues) => shownFor("skchr_mlynar_3", {}, picked);
    expect(mlynar({ enemyCount: 2 })).toEqual(["enemyCount"]);
    expect(mlynar({ enemyCount: 3 })).toEqual(["enemyCount", "blocking"]);
    expect(mlynar({ enemyCount: 3, blocking: false })).toEqual(["enemyCount", "blocking", "enemyNear"]);
    // 收起来的照样按选过的值发给引擎，条件恢复时还在
    const picked = { enemyCount: 2, blocking: false, enemyNear: false };
    expect(mlynar(picked)).toEqual(["enemyCount"]);
    expect(resolveScenario(optionsOf(real, "skchr_mlynar_3"), picked, "MELEE")).toEqual(picked);
  });

  test("从来不起作用的不显示；一个都不剩的就是空的", () => {
    for (const id of ["skchr_mlynar_1", "skchr_mlynar_2", "skchr_yato2_1"]) expect(shownFor(id), id).toEqual([]);
    expect(shownFor("skchr_yato2_2")).toEqual(["enemyCount"]);
  });

  test("旧版本的后端没有 `when`：全部显示，先后照清单；不认识的类型不显示", () => {
    expect(shownOptions(all, usual, resolveScenario(all, {}, "MELEE"))).toEqual(all.filter((option) => option !== unknown));
  });
});

test("伤害类型：认识的按固定顺序，不认识的也带上、用键名，方块里放第一个字符", () => {
  expect(damageTypesOf({ pure: 1, plasma: 3, mag: 0, phy: 2, element: 4 })).toEqual(["phy", "pure", "element", "plasma"]);
  const styles = ["phy", "mag", "pure", "element", "plasma", "constructor"].map(damageTypeStyle);
  expect(styles.map(({ label }) => label)).toEqual(["物理", "法术", "真实", "元素", "plasma", "constructor"]);
  expect(styles.map(({ mark }) => mark)).toEqual(["物", "法", "真", "元", "p", "c"]);
  // 认识的四种颜色各不相同
  expect(new Set(styles.slice(0, 4).map(({ color }) => color)).size).toBe(4);
});

/* ---------- 换干员、换技能（真的 store） ---------- */

describe("换干员、换技能", async () => {
  const { createCalculator, loadSample } = await import("./engine/harness");
  const calculator = await createCalculator();
  const { useDamageCalculatorStore } = await import("~/stores/damageCalculatorStore");
  const { useGameDataStore } = await import("~/stores/gameDataStore");
  const store = () => useDamageCalculatorStore.getState();
  const { skill_table, uniequip_table } = useGameDataStore.getState();
  const goTo = (name: string) => store().setActiveCharName(name, skill_table, uniequip_table);
  const now = () => resolveScenario(scenarioOptionsOf(store().engineCatalog, store().charInput), store().engineScenario, store().charData.position);

  test("换技能保留还适用的，换干员全部回到默认", async () => {
    await calculator.prepare(loadSample("电弧二技能打高普尼克"));
    // 清单还没到
    goTo("银灰");
    store().setSkillKey("skchr_svrash_1");
    expect([store().engineCatalog, now()]).toEqual([null, {}]);
    store().setEngineCatalog(real);
    expect(now()).toEqual({ blocking: true });

    store().setEngineScenario({ blocking: false });
    store().setSkillKey("skchr_svrash_3");
    expect(now()).toEqual({ blocking: false, enemyCount: 1 });
    // 重新选中同一名干员不算换
    goTo("银灰");
    expect(store().engineScenario).toEqual({ blocking: false });
    // 赫德雷也有阻挡，但不带过去
    goTo("赫德雷");
    expect(store().engineScenario).toEqual({});
    expect(now()).toEqual({ blocking: true, enemyControlled: true, enemyCount: 1 });
    goTo("电弧");
    expect(now()).toEqual({ summonsInReach: 3, summonsOnly: false });

    // 只有一技能有的选项，换到二技能就去掉，换回来是默认
    goTo("司霆惊蛰");
    store().setSkillKey("skchr_leizi2_1");
    expect(now()).toEqual({ enemyOnTile: false, chargePolicy: "keep", enemyCount: 1 });
    store().setEngineScenario({ enemyOnTile: true, chargePolicy: "asap" });
    expect(now()).toEqual({ enemyOnTile: true, chargePolicy: "asap", enemyCount: 1 });
    store().setSkillKey("skchr_leizi2_2");
    expect(now()).toEqual({ enemyOnTile: true, enemyCount: 1 });
    store().setSkillKey("skchr_leizi2_1");
    expect(now()).toEqual({ enemyOnTile: true, chargePolicy: "keep", enemyCount: 1 });
  });

  test("迷迭香 3 换模组、换等级、降练度：只有带着 3 级特限模组时才问范围，看的和发给引擎的是同一份", async () => {
    await calculator.prepare(loadSample("电弧二技能打高普尼克"));
    store().setEngineCatalog(real);
    goTo("迷迭香");
    store().setPhaseLevel("2");
    store().setSkillKey("skchr_rosmon_3");
    const shown = () => {
      const operator = scenarioOperatorOf(store().charInput);
      expect(calculator.build().operator).toMatchObject(operator);
      return shownOptions(optionsOf(real, "skchr_rosmon_3"), operator, now()).map(({ key }) => key);
    };
    const equip = (id: string, level: number) => {
      store().setUniEquipId(id);
      store().setUniEquipLevel(String(level - 1));
    };
    equip("uniequip_003_rosmon", 3);
    expect(shown()).toEqual(["moduleShield", "enemyCount"]);
    equip("uniequip_003_rosmon", 2);
    expect(shown()).toEqual(["enemyCount"]);
    equip("uniequip_002_rosmon", 3);
    expect(shown()).toEqual(["enemyCount"]);
    // 记着要带的是特限模组，但精英 1 带不了，不算装着
    equip("uniequip_003_rosmon", 3);
    store().setPhaseLevel("1");
    expect(scenarioOperatorOf(store().charInput)).toMatchObject({ phase: 1, equip: null });
  });
});
