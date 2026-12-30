/**
 * 练度：等级插值、换阶段之后各项怎么联动、旧的本地状态读不读得进来。
 * 联动用真实的 store 动作摆，数据是离线数据包里的。
 */
import { beforeAll, beforeEach, describe, expect, test } from "vitest";
import { ExpressionUtil } from "~/modules/Tool/DamageCalculator/calculator/expression-util";
import { CalculatorHelper } from "~/modules/Tool/DamageCalculator/calculator";
import {
  attributesAt,
  getSkillLevels,
  isEquipUnlocked,
  isUnlocked,
  lockedSkills,
  operatorAttributes,
  savedLevel,
} from "~/stores/damageCalculator/calcUtils/charUtils";
import type { CharPhase, SkillData } from "~/types/gameData";
import { createCalculator } from "./engine/harness";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
let store: () => Any;
let tables: Any;
beforeAll(async () => {
  await createCalculator();
  const { useDamageCalculatorStore } = await import("~/stores/damageCalculatorStore");
  const { useGameDataStore } = await import("~/stores/gameDataStore");
  store = useDamageCalculatorStore.getState as Any;
  tables = useGameDataStore.getState();
}, 60_000);

const pick = (name: string) => store().setActiveCharName(name, tables.skill_table, tables.uniequip_table);
const input = () => store().charInput;
beforeEach(() => {
  localStorage.removeItem("calculator-local-state");
  pick("银灰");
});

describe("白值", () => {
  test("银灰精英 2：1 级、满级就是两个关键帧，中间线性插值、四舍五入", () => {
    const elite2 = input().phases[2] as CharPhase;
    const at = (level: number) => {
      const { atk, maxHp, def } = attributesAt(elite2, level);
      return [atk, maxHp, def];
    };
    expect(at(1)).toEqual([577, 2022, 329]);
    expect(at(90)).toEqual([713, 2560, 397]);
    // (level − 1) / 89 的位置：攻击 577 + 136 × 44 / 89 = 644.24，生命 2287.98，防御 362.62
    expect(at(45)).toEqual([644, 2288, 363]);
    // 超出范围夹到头尾
    expect([at(0), at(120)]).toEqual([at(1), at(90)]);
    // 两帧相同的字段照取
    expect(attributesAt(elite2, 45)).toMatchObject({ baseAttackTime: 1.3, attackSpeed: 100, blockCnt: 2, respawnTime: 70 });
  });

  test("两帧不同的别的字段也插值，不取整；多于两帧时找相邻的两帧", () => {
    const frame = (level: number, atk: number, magicResistance: number) => ({ level, data: { atk, magicResistance } });
    const phase = { attributesKeyFrames: [frame(1, 100, 0), frame(11, 200, 5), frame(21, 220, 5)] } as unknown as CharPhase;
    expect(attributesAt(phase, 6)).toEqual({ atk: 150, magicResistance: 2.5 });
    expect(attributesAt(phase, 16)).toEqual({ atk: 210, magicResistance: 5 });
  });

  test("旧的存法：只有第几个关键帧、没有等级时取那一帧", () => {
    const phase = input().phases[2] as CharPhase;
    expect(operatorAttributes({ phase, frameIndex: 0 }).atk).toBe(577);
    expect(operatorAttributes({ phase, frameIndex: 1 }).atk).toBe(713);
    expect(operatorAttributes({ phase, level: 45, frameIndex: 0 }).atk).toBe(644);
  });
});

describe("解锁和可选项", () => {
  test("阶段更高就算解锁，阶段相同才看等级", () => {
    const condition = { phase: "PHASE_1", level: 60 };
    const check = (phaseLevel: number, level: number) => isUnlocked(condition, { phaseLevel, level });
    expect([check(0, 90), check(1, 59), check(1, 60), check(2, 1)]).toEqual([false, false, true, true]);
    expect(isUnlocked(undefined, { phaseLevel: 0, level: 1 })).toBe(true);
  });

  test("技能等级：精英 0 到 4 级，精英 1 到 7 级，精英 2 加专精；没有 10 级数据的没有专精", () => {
    const names = (levels: number, phase: number) => getSkillLevels({ levels: Array(levels).fill({}) } as unknown as SkillData, phase).map(({ name }) => name);
    const seven = ["1级", "2级", "3级", "4级", "5级", "6级", "7级"];
    expect(names(10, 0)).toEqual(seven.slice(0, 4));
    expect(names(10, 1)).toEqual(seven);
    expect(names(10, 2)).toEqual([...seven, "专精一", "专精二", "专精三"]);
    expect(names(7, 2)).toEqual(seven);
  });

  test("技能、模组按数据里的条件：银灰", () => {
    const { charData } = store();
    expect(lockedSkills(charData, { phaseLevel: 0, level: 50 })).toEqual(["skchr_svrash_2", "skchr_svrash_3"]);
    expect(lockedSkills(charData, { phaseLevel: 1, level: 1 })).toEqual(["skchr_svrash_3"]);
    expect(lockedSkills(charData, { phaseLevel: 2, level: 1 })).toEqual([]);
    const usable = (phaseLevel: number, level: number) => input().equips.filter((equip: Any) => isEquipUnlocked(equip, { phaseLevel, level })).map((equip: Any) => equip.uniEquipId);
    expect(usable(1, 80)).toEqual(["uniequip_001_svrash"]);
    expect(usable(2, 59)).toEqual(["uniequip_001_svrash"]);
    expect(usable(2, 60)).toEqual(["uniequip_001_svrash", "uniequip_002_svrash"]);
  });
});

describe("联动", () => {
  test("第一次选中：全部最高", () => {
    expect(input()).toMatchObject({ phaseLevel: 2, level: 90, skillKey: "skchr_svrash_3", skillLevel: 9, uniEquipId: "uniequip_002_svrash", uniEquipLevel: 2, potential: 5 });
    expect(input().skill).toBe(input().skills[2].levels[9]);
  });

  test("等级：换阶段重置成新阶段的满级；手填的夹到当前阶段的范围", () => {
    store().setLevel(45);
    expect(input().level).toBe(45);
    // 选的还是同一个阶段，等级不动
    store().setPhaseLevel("2");
    expect(input().level).toBe(45);
    store().setPhaseLevel("1");
    expect(input()).toMatchObject({ phaseLevel: 1, level: 80 });
    store().setPhaseLevel("0");
    expect(input()).toMatchObject({ phaseLevel: 0, level: 50 });
    for (const [typed, level] of [[0, 1], [-5, 1], [999, 50], [NaN, 1], [12.7, 12]]) {
      store().setLevel(typed);
      expect(input().level, String(typed)).toBe(level);
    }
    expect(() => store().setPhaseLevel("3")).toThrow();
  });

  test("技能：没解锁的换成已解锁的最后一个；还能用的不换；升回去不自动换回来", () => {
    store().setPhaseLevel("1");
    expect(input().skillKey).toBe("skchr_svrash_2");
    store().setSkillKey("skchr_svrash_1");
    store().setPhaseLevel("0");
    expect(input().skillKey).toBe("skchr_svrash_1");
    store().setSkillKey("skchr_svrash_3");
    expect(input().skillKey).toBe("skchr_svrash_1");
    store().setPhaseLevel("2");
    expect(input().skillKey).toBe("skchr_svrash_1");
  });

  test("技能等级：超出上限的夹住，升阶段不自动加；技能数据跟着变", () => {
    store().setPhaseLevel("1");
    expect(input().skillLevel).toBe(6);
    store().setPhaseLevel("0");
    expect(input().skillLevel).toBe(3);
    expect(input().skill).toBe(input().skills[0].levels[3]);
    // 1 级是 0，不能当成没传
    store().setSkillLevel("0");
    expect(input().skillLevel).toBe(0);
    expect(() => store().setSkillLevel("6")).toThrow();
    store().setPhaseLevel("2");
    expect(input().skillLevel).toBe(0);
    store().setSkillLevel("9");
    expect(input().skillLevel).toBe(9);
  });

  test("模组：带不了时按没带算，回到可用的练度时恢复原来选的模组和等级", () => {
    store().setUniEquipLevel("1");
    store().setLevel(59);
    expect(input()).toMatchObject({ uniEquipId: "uniequip_001_svrash", uniEquip: undefined, wantedUniEquipId: "uniequip_002_svrash" });
    store().setPhaseLevel("0");
    expect(input().uniEquip).toBeUndefined();
    store().setPhaseLevel("2");
    expect(input()).toMatchObject({ uniEquipId: "uniequip_002_svrash", uniEquipLevel: 1, uniEquip: { equipLevel: 2 } });
    // 用户自己选了不带的，升上来也不带
    store().setUniEquipId("uniequip_001_svrash");
    store().setPhaseLevel("0");
    store().setPhaseLevel("2");
    expect(input().uniEquip).toBeUndefined();
  });

  test("跟着模组的干员特殊配置：带不了模组时没有，回来又有；跟着技能的换技能时换掉", () => {
    pick("维什戴尔");
    const labels = () => [store().charSpecConfigs.map(({ label }: Any) => label), input().charSpec.map(({ label }: Any) => label)];
    expect(labels()).toEqual([["攻击主目标"], ["攻击主目标"]]);
    store().setLevel(1);
    expect(labels()).toEqual([[], []]);
    store().setLevel(60);
    expect(labels()).toEqual([["攻击主目标"], ["攻击主目标"]]);
    pick("司霆惊蛰");
    expect(labels()[0]).toEqual(["单次攻击电流判定数"]);
    store().setPhaseLevel("0");
    expect(input().skillKey).toBe("skchr_leizi2_1");
    expect(labels()).toEqual([["敌人位于所在格"], ["敌人位于所在格"]]);
  });

  test("技能被换掉时，场景选项跟着整理", () => {
    const option = { key: "x", kind: "boolean", label: "x", default: true };
    const skills = [{ id: "skchr_svrash_3", scenarioOptions: [option] }, { id: "skchr_svrash_2", scenarioOptions: [] }];
    store().setEngineCatalog({ schemaVersion: 0, operators: [{ id: "char_172_svrash", name: "银灰", tokenIds: [], skills }], noDamageSkills: {} });
    store().setEngineScenario({ x: false });
    store().setLevel(1);
    expect(store().engineScenario).toEqual({ x: false });
    store().setPhaseLevel("1");
    expect(store().engineScenario).toEqual({});
    store().setEngineCatalog(null);
  });

  test("面板跟着练度变：生命、攻击、防御是插值后的白值加信赖、潜能", () => {
    const panel = () => {
      const context = CalculatorHelper.analyzeChar({ charInput: input(), charData: store().charData });
      const args = { charInput: input(), context };
      const outside = CalculatorHelper.calculateOutsidePanel(args);
      const shown = [ExpressionUtil.operator_out_game_atk(args), ExpressionUtil.operator_out_game_max_hp(args), ExpressionUtil.operator_out_game_def(args)];
      expect(shown.map((node) => Math.round(node.calculate()))).toEqual([outside.atk, outside.maxHp, outside.def]);
      return outside;
    };
    const full = panel();
    store().setUniEquipId("uniequip_001_svrash");
    const bare = panel();
    expect(bare.atk).toBeLessThan(full.atk);
    store().setLevel(1);
    const low = panel();
    expect([bare.atk - low.atk, bare.maxHp - low.maxHp, bare.def - low.def]).toEqual([713 - 577, 2560 - 2022, 397 - 329]);
  });
});

describe("本地存的状态", () => {
  const save = (state: object) =>
    localStorage.setItem("calculator-local-state", JSON.stringify({ version: 2, data: { charStates: { 银灰: { name: "银灰", ...state } }, rougeTopic: {} } }));
  const old = { phaseLevel: 2, skillKey: "skchr_svrash_3", skillLevel: 9, potential: 5, uniEquipId: "uniequip_002_svrash", uniEquipLevel: 2 };

  test("旧状态里的 frameIndex 换算成那一帧的等级", () => {
    save({ ...old, frameIndex: 1 });
    pick("银灰");
    expect(input()).toMatchObject({ phaseLevel: 2, level: 90, uniEquipId: "uniequip_002_svrash" });
    save({ ...old, frameIndex: 0 });
    pick("银灰");
    expect(input()).toMatchObject({ level: 1, uniEquipId: "uniequip_001_svrash", wantedUniEquipId: "uniequip_002_svrash" });
    const { phases } = store().charData;
    expect(savedLevel({ phaseLevel: 1, frameIndex: 1 }, phases)).toBe(80);
    expect(savedLevel({ phaseLevel: 1, frameIndex: 7 }, phases)).toBeUndefined();
    expect(savedLevel(undefined, phases)).toBeUndefined();
  });

  test("新状态：练度、模组等级照存的来；用不了的换成可用的", () => {
    save({ ...old, phaseLevel: 2, level: 75, skillLevel: 0, uniEquipLevel: 0 });
    pick("银灰");
    expect(input()).toMatchObject({ level: 75, skillLevel: 0, uniEquipLevel: 0, uniEquip: { equipLevel: 1 } });
    save({ ...old, phaseLevel: 0, level: 90 });
    pick("银灰");
    expect(input()).toMatchObject({ phaseLevel: 0, level: 50, skillKey: "skchr_svrash_1", skillLevel: 3, uniEquip: undefined });
  });

  test("伤害结果看哪一版：默认简洁；没有这一项的旧存档照样读得进来，不会因为版本不符被清空", async () => {
    const { calculatorStorage } = await import("~/stores/damageCalculator/localStorage");
    expect(store().resultView).toBe("simple");
    store().setResultView("detail");
    expect(store().resultView).toBe("detail");
    store().setResultView("simple");
    save(old);
    expect(calculatorStorage.read()).toMatchObject({ charStates: { 银灰: { phaseLevel: 2 } } });
    expect(calculatorStorage.read()?.resultView).toBeUndefined();
  });
});

describe("认自己的模组", () => {
  test("每名干员都选得上，认出来的模组正好是自己的：没有潜能信物的（伺夜）、代号是别人结尾的（林）也一样", () => {
    const names: string[] = store().charList.filter(Boolean).map(({ name }: Any) => name);
    expect(names).toEqual(expect.arrayContaining(["伺夜", "林", "余"]));
    // 赤冬、深律不在数据包里，补两个结尾一样的，看林、余会不会认错
    const table: Any = { ...tables.uniequip_table };
    for (const [id, like] of [["uniequip_002_baslin", "uniequip_002_lin"], ["uniequip_002_akafyu", "uniequip_002_yu"]]) table[id] = { ...table[like], uniEquipId: id, charId: "别人" };
    const count: Any = {};
    for (const name of names) {
      store().setActiveCharName(name, tables.skill_table, table);
      const own = `char_${store().charData.phases[0].characterPrefabKey.split("_").slice(1).join("_")}`;
      expect(input().equips.map(({ charId }: Any) => charId), name).toEqual(input().equips.map(() => own));
      count[name] = input().equips.length;
    }
    expect([count.伺夜, count.林, count.余]).toEqual([3, 3, 2]);
  });
});
