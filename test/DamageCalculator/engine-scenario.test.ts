/**
 * 场景选项：清单怎么说，请求就怎么写；换干员、换技能时怎么整理。界面怎么摆见 `engine-panel.test.ts`。
 */
import { describe, expect, test } from "vitest";
import catalogFixture from "./data/engine-catalog.json";
import { everyKind } from "./scenario-options";
import { ENGINE_API_VERSION, type EngineCatalog, type ScenarioValue } from "~/modules/Tool/DamageCalculator/engine-api/types";
import { damageTypeLabel, damageTypesOf } from "~/modules/Tool/DamageCalculator/engine-client/damage-types";
import { keepScenario, resolveScenario, scenarioChoices, scenarioOptionsOf } from "~/modules/Tool/DamageCalculator/engine-client/scenario";

const real = catalogFixture as EngineCatalog;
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

  test("下拉的每一项", () => {
    expect(scenarioChoices(blocking).map(({ label, value }) => [label, value])).toEqual([["是", true], ["否", false]]);
    expect(scenarioChoices(policy)[1]).toEqual({ key: "burst", label: "攒满连放", description: "先攒满", value: "burst" });
    expect(scenarioChoices(count).map(({ value }) => value)).toEqual([1, 2, 3]);
    expect(scenarioChoices(unknown)).toEqual([]);
  });

  test("真清单：选项按技能查；清单没到、技能没接入时是空的", () => {
    expect(real.schemaVersion).toBe(ENGINE_API_VERSION);
    expect(resolveScenario(scenarioOptionsOf(real, "skchr_svrash_3"), {}, "MELEE")).toEqual({ blocking: true, enemyCount: 1 });
    // 条件类的选项默认成立（清单里的默认值取最高档），「几个敌人」仍是 1
    expect(resolveScenario(scenarioOptionsOf(real, "skchr_hodrer_1"), {}, "MELEE")).toEqual({ blocking: true, enemyControlled: true, enemyCount: 1 });
    expect(resolveScenario(scenarioOptionsOf(real, "skchr_ray_2"), {}, "RANGED")).toEqual({ scoutZone: true });
    expect(resolveScenario(scenarioOptionsOf(real, "skchr_leizi2_1"), {}, "MELEE")).toMatchObject({ chargePolicy: "keep", enemyCount: 1 });
    expect(resolveScenario(scenarioOptionsOf(real, "skchr_mlynar_3"), {}, "MELEE")).toMatchObject({ enemyNear: true, enemyCount: 1 });
    expect(resolveScenario(scenarioOptionsOf(real, "skchr_radian_1"), {}, "RANGED")).toEqual({ summonsInReach: 1 });
    // 同一个选项，各技能的范围可以不同：一技能放不下的值换过去就回到默认
    const radian = (skill: number) => scenarioOptionsOf(real, `skchr_radian_${skill}`);
    expect([1, 2, 3].map((skill) => scenarioChoices(radian(skill)[0]).map(({ value }) => value))).toEqual([[0, 1], [0, 1, 2, 3], [0, 1, 2, 3]]);
    expect([1, 2, 3].map((skill) => resolveScenario(radian(skill), { summonsInReach: 2 }, "RANGED").summonsInReach)).toEqual([1, 2, 2]);
    for (const [catalog, id] of [[null, "skchr_svrash_3"], [real, "skchr_none"], [real, undefined], [real, "skchr_kroos2_1"]] as const)
      expect(scenarioOptionsOf(catalog, id)).toEqual([]);
  });
});

test("伤害类型：认识的按固定顺序，不认识的也带上、用键名", () => {
  expect(damageTypesOf({ pure: 1, plasma: 3, mag: 0, phy: 2, element: 4 })).toEqual(["phy", "pure", "element", "plasma"]);
  expect(["phy", "mag", "pure", "element", "plasma", "constructor"].map(damageTypeLabel)).toEqual(["物理", "法术", "真实", "元素", "plasma", "constructor"]);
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
  const now = () => resolveScenario(scenarioOptionsOf(store().engineCatalog, store().charInput.skillKey), store().engineScenario, store().charData.position);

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
    expect(now()).toEqual({ summonsInReach: 3 });

    // 只有一技能有的选项，换到二技能就去掉，换回来是默认
    goTo("司霆惊蛰");
    store().setSkillKey("skchr_leizi2_1");
    expect(now()).toEqual({ blocking: true, chargePolicy: "keep", enemyCount: 1 });
    store().setEngineScenario({ blocking: false, chargePolicy: "asap" });
    expect(now()).toEqual({ blocking: false, chargePolicy: "asap", enemyCount: 1 });
    store().setSkillKey("skchr_leizi2_2");
    expect(now()).toEqual({ blocking: false, enemyCount: 1 });
    store().setSkillKey("skchr_leizi2_1");
    expect(now()).toEqual({ blocking: false, chargePolicy: "keep", enemyCount: 1 });
  });
});
