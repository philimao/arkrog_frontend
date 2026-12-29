/**
 * 刷新、离开再回来以后，给干员选的都还在：手填的加成、场景选项、特殊配置。练度的存取见 `training.test.ts`，主题那一侧见 `saved-topic.test.ts`。
 * 什么时候存、什么时候读在 `calculator/CalcCenter.tsx` 里，那一段在页面上核对。
 */
import { beforeAll, beforeEach, describe, expect, test } from "vitest";
import { resolveScenario, scenarioOptionsOf } from "~/modules/Tool/DamageCalculator/engine-client/scenario";
import type { DCalculatorActions, DCalculatorState } from "~/stores/damageCalculator/calcTypes";
import type { CalculatorLocalState } from "~/stores/damageCalculator/localStorage";
import { createCalculator, loadCatalog } from "./engine/harness";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
let store: () => DCalculatorState & DCalculatorActions;
/** 在页面上点一名干员 */
let pick: (name: string) => void;
/** 改了东西以后页面会存一次 */
let save: () => CalculatorLocalState;
/** 刷新：store 回到刚载入代码时的样子，只剩存档。`patch` 改存档的内容 */
let refresh: (patch?: (saved: Any) => void) => Promise<void>;
let clearStorage: () => void;

beforeAll(async () => {
  await createCalculator();
  const { useDamageCalculatorStore } = await import("~/stores/damageCalculatorStore");
  const { useGameDataStore } = await import("~/stores/gameDataStore");
  const { calculatorStorage, createBaseState } = await import("~/stores/damageCalculator/localStorage");
  const { writeOperator } = await import("~/stores/damageCalculator/calcUtils/savedOperator");
  const gameData = useGameDataStore.getState() as Any;
  store = useDamageCalculatorStore.getState;
  pick = (name) => store().setActiveCharName(name, gameData.skill_table, gameData.uniequip_table);
  save = () => {
    const local = calculatorStorage.read() ?? createBaseState();
    writeOperator(local, store());
    calculatorStorage.write(local);
    return calculatorStorage.read()!;
  };
  refresh = async (patch) => {
    const saved = calculatorStorage.read()!;
    patch?.(saved);
    calculatorStorage.write(saved);
    useDamageCalculatorStore.setState(useDamageCalculatorStore.getInitialState(), true);
    await store().initStore(gameData);
    if (saved.charName) store().setActiveCharName(saved.charName, gameData.skill_table, gameData.uniequip_table, saved);
  };
  clearStorage = () => {
    calculatorStorage.clear();
    useDamageCalculatorStore.setState(useDamageCalculatorStore.getInitialState(), true);
  };
}, 60_000);

beforeEach(async () => {
  clearStorage();
  save();
  await refresh();
});

const ZERO = { atkOutPercent: 0, atkInPercent: 0, atkFinal: 0, atkSpd: 0 };
const TYPED = { atkOutPercent: 10, atkInPercent: 50, atkFinal: 200, atkSpd: -15 };
const COUNT = "单次攻击电流判定数";
const specs = () => store().charInput.charSpec.map(({ label, key }) => [label, key]);
const scenario = () => resolveScenario(scenarioOptionsOf(store().engineCatalog, store().charInput.skillKey), store().engineScenario, store().charData.position);
/** 司霆惊蛰，三样都改过 */
const arrange = () => {
  store().setEngineCatalog(loadCatalog());
  pick("司霆惊蛰");
  store().setLevel(60);
  store().setCharsModifier("司霆惊蛰", TYPED);
  store().setCharSpec(COUNT, "10次", 0);
  store().setEngineScenario({ enemyOnTile: true, enemyCount: 6 });
};

describe("刷新", () => {
  test("三样都在，整份输入和刷新前一样", async () => {
    arrange();
    const before = [store().charInput, store().engineScenario, scenario()];
    save();
    await refresh();
    // 清单还没到，场景选项先原样留着，到了再核对
    expect(store().engineCatalog).toBeNull();
    store().setEngineCatalog(loadCatalog());
    expect([store().charInput, store().engineScenario, scenario()]).toEqual(before);
    expect(scenario()).toMatchObject({ enemyOnTile: true, enemyCount: 6 });
    expect(specs()).toEqual([[COUNT, "10次"]]);
  });

  test("清单没到就换了技能：场景选项不会丢", async () => {
    arrange();
    save();
    await refresh();
    store().setSkillKey("skchr_leizi2_1");
    pick("司霆惊蛰");
    store().setEngineCatalog(loadCatalog());
    expect(scenario()).toMatchObject({ enemyOnTile: true, enemyCount: 6 });
  });

  test("没动过的不记，以后默认值变了才跟得上", () => {
    store().setEngineCatalog(loadCatalog());
    pick("司霆惊蛰");
    expect(save()).toMatchObject({ charName: "司霆惊蛰", scenario: {}, charSpec: [] });
    expect(save().charStates["司霆惊蛰"]).not.toHaveProperty("attributeModifier");
    arrange();
    expect(save().charStates["司霆惊蛰"]!.attributeModifier).toEqual(TYPED);
    store().setCharsModifier("司霆惊蛰", ZERO);
    expect(save().charStates["司霆惊蛰"]).not.toHaveProperty("attributeModifier");
  });
});

describe("换干员", () => {
  test("手填的加成每名干员各记各的；场景选项、特殊配置回到默认，和不刷新时一样", async () => {
    for (const reload of [async () => {}, refresh]) {
      arrange();
      save();
      await reload();
      pick("银灰");
      expect([store().charInput.attributeModifier, store().engineScenario]).toEqual([ZERO, {}]);
      save();
      await reload();
      pick("司霆惊蛰");
      expect([store().charInput.attributeModifier, store().engineScenario, specs()]).toEqual([TYPED, {}, [[COUNT, "20次"]]]);
    }
  });

  test("取消选中再选回来：手填的加成还在", async () => {
    arrange();
    save();
    store().removeActiveCharName();
    const saved = save();
    expect(saved.charName).toBeUndefined();
    expect(saved).not.toHaveProperty("scenario");
    expect(saved).not.toHaveProperty("charSpec");
    pick("司霆惊蛰");
    expect([store().charInput.attributeModifier, store().engineScenario]).toEqual([TYPED, {}]);
  });
});

describe("存档里用不了的", () => {
  test("旧存档没有这三样：都是默认", async () => {
    arrange();
    save();
    await refresh((saved) => {
      delete saved.scenario;
      delete saved.charSpec;
      delete saved.charStates["司霆惊蛰"].attributeModifier;
    });
    expect([store().charInput.level, store().charInput.attributeModifier, store().engineScenario, specs()]).toEqual([60, ZERO, {}, [[COUNT, "20次"]]]);
  });

  test("手填的加成超出范围夹回来，不是数字的按 0 算", async () => {
    arrange();
    save();
    await refresh((saved) => (saved.charStates["司霆惊蛰"].attributeModifier = { atkOutPercent: 1e9, atkInPercent: "x", atkSpd: null }));
    expect(store().charInput.attributeModifier).toEqual({ ...ZERO, atkOutPercent: 10000 });
  });

  test.each<[string, Any, Any]>([
    ["认不得的", { scenario: { 没见过: true, enemyCount: 99, blocking: false, enemyOnTile: true }, charSpec: [{ label: COUNT, key: "99次" }, { label: "没见过", key: "x" }] }, { enemyOnTile: true }],
    ["类型不对", { scenario: [1], charSpec: { label: COUNT } }, {}],
    ["里面的类型不对", { scenario: { enemyOnTile: {}, enemyCount: null }, charSpec: [null, 3, { label: COUNT }] }, {}],
    ["空的", { scenario: null, charSpec: null }, {}],
  ])("场景选项和特殊配置%s：用默认的", async (_name, patch, kept) => {
    arrange();
    const defaults = (store().setEngineScenario({}), scenario());
    save();
    await refresh((saved) => Object.assign(saved, patch));
    store().setEngineCatalog(loadCatalog());
    expect(scenario()).toEqual({ ...defaults, ...kept });
    expect(specs()).toEqual([[COUNT, "20次"]]);
  });
});
