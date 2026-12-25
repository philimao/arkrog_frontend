/**
 * 回归测试：关卡 rune（紧急关倍率等）只改它该改的对象。
 *
 * 修复前的三个缺陷（都不报错，只是数值错）：
 * 1. rogue_1 的 `ebuff_attribute` 被当成干员增益：16 个紧急关里敌人没有加成，干员攻击反而 ×2.4。
 * 2. rune 用 `enemy=` 指定目标，旧代码只认 `selector.enemy`，定向加成打到全关敌人（六个主题都有）。
 * 3. 加算 rune（防御 +400）被当成倍率（×400）；不带选择器的我方倍率（×0.5）被当成 +50%。
 *
 * 夹具 data/stage-runes.json 是从解包关卡 JSON 截取的 runes 原文。
 */
import { beforeAll, describe, expect, test } from "vitest";
import { CalculatorHelper } from "~/modules/Tool/DamageCalculator/calculator/helper";
import {
  applyStageAttributeRune,
  isStageAttributeRune,
} from "~/modules/Tool/DamageCalculator/calculator/stage-rune";
import type { BuffContext } from "~/modules/Tool/DamageCalculator/calculator/buff-context";
import type { EnemyData, LevelData, LevelDataRune, StageData } from "~/types/gameData";
import fixture from "./data/stage-runes.json";

beforeAll(() => {
  const noop = () => {};
  console.log = noop;
  console.group = noop;
  console.groupCollapsed = noop;
  console.groupEnd = noop;
});

const levels = fixture.levels as unknown as Record<string, { desc: string; runes: LevelDataRune[] }>;

function enemy(id: string, levelType = "NORMAL"): EnemyData {
  return {
    id,
    level: 0,
    name: { m_defined: true, m_value: id },
    levelType: { m_defined: true, m_value: levelType },
    enemyTags: { m_defined: false, m_value: null },
  } as unknown as EnemyData;
}

/** 走真实的 analyzeEnemySpec（含难度掩码过滤），返回写完的 context */
function analyze(levelKey: string, difficulty: "NORMAL" | "FOUR_STAR", enemyData: EnemyData): BuffContext {
  const context = CalculatorHelper.createAdditionContext();
  CalculatorHelper.analyzeEnemySpec(
    {
      enemyData,
      stageData: { id: levelKey, difficulty, isBoss: false } as unknown as StageData,
      levelData: { runes: levels[levelKey].runes } as unknown as LevelData,
    },
    context,
  );
  return context;
}

/** 汇总一份 context 里与关卡 rune 有关的全部数值 */
function snapshot(context: BuffContext) {
  return {
    enemyAtk: context.in_game_buff_final_mul.enemy_atk.calculate(),
    enemyDef: context.in_game_buff_final_mul.enemy_def.calculate(),
    enemyMaxHp: context.in_game_buff_final_mul.enemy_max_hp.calculate(),
    enemyMoveSpeed: context.in_game_buff_final_mul.enemy_move_speed.calculate(),
    enemyDefAdd: context.in_game_buff_final_add.enemy_def.calculate(),
    enemyMagicResistanceAdd: context.in_game_buff_add.enemy_magic_resistance.calculate(),
    enemyMagicResistanceMul: context.in_game_buff_final_mul.enemy_magic_resistance.calculate(),
    // 我方：任何一个不为基数，都说明 rune 写到了干员身上
    charAtkOut: context.relic_rune_mul.atk.calculate(),
    charAtkIn: context.in_game_buff_mul.atk.calculate(),
    charAtkInAdd: context.in_game_buff_add.atk.calculate(),
    charDefIn: context.in_game_buff_mul.def.calculate(),
    charMaxHpIn: context.in_game_buff_mul.max_hp.calculate(),
    charAtkStage: context.stage_rune_mul.atk.calculate(),
    charDefStage: context.stage_rune_mul.def.calculate(),
    charMaxHpStage: context.stage_rune_mul.max_hp.calculate(),
  };
}

const NEUTRAL = {
  enemyAtk: 1,
  enemyDef: 1,
  enemyMaxHp: 1,
  enemyMoveSpeed: 1,
  enemyDefAdd: 0,
  enemyMagicResistanceAdd: 0,
  enemyMagicResistanceMul: 1,
  charAtkOut: 1,
  charAtkIn: 1,
  charAtkInAdd: 0,
  charDefIn: 1,
  charMaxHpIn: 1,
  charAtkStage: 1,
  charDefStage: 1,
  charMaxHpStage: 1,
};

describe("通用敌方倍率", () => {
  test("enemy_attribute_mul 只在紧急关生效，值是直接倍率", () => {
    const hard = snapshot(analyze("level_rogue1_1-1", "FOUR_STAR", enemy("enemy_1007_slime")));
    expect(hard).toEqual({ ...NEUTRAL, enemyAtk: 1.5, enemyDef: 1.5, enemyMaxHp: 1.9 });

    const normal = snapshot(analyze("level_rogue1_1-1", "NORMAL", enemy("enemy_1007_slime")));
    expect(normal).toEqual(NEUTRAL);
  });

  test("rogue_1 的 ebuff_attribute 加在敌人身上，不加在干员身上", () => {
    const result = snapshot(analyze("level_rogue1_1-2", "FOUR_STAR", enemy("enemy_1007_slime")));
    expect(result).toEqual({ ...NEUTRAL, enemyAtk: 1.4, enemyDef: 1.3, enemyMaxHp: 1.7 });
  });

  test("装置类单位不吃敌方倍率", () => {
    const result = snapshot(analyze("level_rogue1_1-1", "FOUR_STAR", enemy("trap_760_skztzs")));
    expect(result).toEqual(NEUTRAL);
  });
});

describe("带目标的 rune 只对目标生效", () => {
  test("两条分别指向不同敌人的生命倍率互不串台（ro5_b_9_a）", () => {
    const sword = snapshot(analyze("level_rogue5_b-9-a", "NORMAL", enemy("enemy_2130_dyswrd", "BOSS")));
    expect(sword).toEqual({ ...NEUTRAL, enemyMaxHp: 1.5 });

    const fire = snapshot(analyze("level_rogue5_b-9-a", "NORMAL", enemy("enemy_2131_dyfire", "BOSS")));
    expect(fire).toEqual({ ...NEUTRAL, enemyMaxHp: 1.5 });

    const other = snapshot(analyze("level_rogue5_b-9-a", "NORMAL", enemy("enemy_1007_slime")));
    expect(other).toEqual(NEUTRAL);
  });

  test("id 按整项匹配，不做子串匹配", () => {
    // 列表里是 enemy_1008_ghost；同前缀的 enemy_1008_ghost_2 不应命中
    const rune = levels["level_rogue1_2-1"].runes.find((r) => r.blackboard.some((bb) => bb.key === "enemy"))!;
    const context = CalculatorHelper.createAdditionContext();
    expect(applyStageAttributeRune(rune, enemy("enemy_1008_ghost_2"), context)).toBe(false);
    expect(applyStageAttributeRune(rune, enemy("enemy_1026_aghost"), context)).toBe(true);
    expect(context.in_game_buff_final_mul.enemy_max_hp.calculate()).toBe(2);
  });

  test("非目标敌人只吃通用倍率（ro1_e_2_1）", () => {
    const other = snapshot(analyze("level_rogue1_2-1", "FOUR_STAR", enemy("enemy_1007_slime")));
    expect(other).toEqual({ ...NEUTRAL, enemyAtk: 1.3, enemyDef: 1.3, enemyMaxHp: 1.6 });
  });

  test("指向装置的 char_attribute_mul 只改那个装置（ro5_e_5_5 的雕伥）", () => {
    const trap = snapshot(analyze("level_rogue5_5-5", "FOUR_STAR", enemy("trap_222_rgdysm")));
    expect(trap).toEqual({ ...NEUTRAL, enemyMaxHp: 2 });

    const other = snapshot(analyze("level_rogue5_5-5", "FOUR_STAR", enemy("enemy_1007_slime")));
    expect(other).toEqual({ ...NEUTRAL, enemyAtk: 1.3, enemyMaxHp: 1.5 });
  });
});

describe("加算 rune", () => {
  test("法抗 +30 写进直接加算，不当成倍率（ro3_e_5_8）", () => {
    const result = snapshot(analyze("level_rogue3_5-8", "FOUR_STAR", enemy("enemy_1007_slime")));
    expect(result).toEqual({
      ...NEUTRAL,
      enemyAtk: 1.2,
      enemyDef: 1.7,
      enemyMaxHp: 1.2,
      enemyMagicResistanceAdd: 30,
    });
  });

  test("防御 +400 只加给目标，并且加在倍率之前（ro4_e_6_1）", () => {
    const target = snapshot(analyze("level_rogue4_6-1", "FOUR_STAR", enemy("enemy_1428_lrsoul")));
    expect(target).toEqual({ ...NEUTRAL, enemyAtk: 1.2, enemyDef: 1.2, enemyMaxHp: 1.2, enemyDefAdd: 400 });

    const other = snapshot(analyze("level_rogue4_6-1", "FOUR_STAR", enemy("enemy_1007_slime")));
    expect(other).toEqual({ ...NEUTRAL, enemyAtk: 1.2, enemyDef: 1.2, enemyMaxHp: 1.2 });

    // 面板：(1000 + 400) × 1.2 = 1680，而不是 1000 × 400 × 1.2
    const context = analyze("level_rogue4_6-1", "FOUR_STAR", enemy("enemy_1428_lrsoul"));
    const panel = CalculatorHelper.calculateEnemyAttr({
      enemyBase: {
        id: "enemy_1428_lrsoul",
        name: "测试",
        attributes: { atk: 500, def: 1000, maxHp: 10000, magicResistance: 0, moveSpeed: 1 },
      } as never,
      context,
    });
    expect(panel.attributes.def).toBe(1680);
  });
});

describe("我方倍率", () => {
  test("不带选择器的 char_attribute_mul 把干员攻防减半，而不是 +50%（ro2_b_10）", () => {
    const result = snapshot(analyze("level_rogue2_b-10", "NORMAL", enemy("enemy_1007_slime")));
    expect(result).toEqual({ ...NEUTRAL, charAtkStage: 0.5, charDefStage: 0.5 });
  });
});

describe("属性类 rune 的判定", () => {
  test("只有五个属性键由专用解释器处理", () => {
    for (const key of [
      "enemy_attribute_mul",
      "ebuff_attribute",
      "enemy_attribute_add",
      "char_attribute_mul",
      "char_attribute_add",
    ]) {
      expect(isStageAttributeRune({ key })).toBe(true);
    }
    for (const key of ["env_gbuff_new", "level_enemy_replace", "enemy_talent_blackb_mul", "cbuff_max_cost"]) {
      expect(isStageAttributeRune({ key })).toBe(false);
    }
  });

  test("夹具里的任何一条属性 rune 都不会写进干员的藏品乘区", () => {
    for (const [levelKey, level] of Object.entries(levels)) {
      for (const difficulty of ["NORMAL", "FOUR_STAR"] as const) {
        const result = snapshot(analyze(levelKey, difficulty, enemy("enemy_1007_slime")));
        expect(result.charAtkOut, `${levelKey} ${level.desc}`).toBe(1);
        expect(result.charAtkIn, `${levelKey} ${level.desc}`).toBe(1);
        expect(result.charAtkInAdd, `${levelKey} ${level.desc}`).toBe(0);
        expect(result.charDefIn, `${levelKey} ${level.desc}`).toBe(1);
        expect(result.charMaxHpIn, `${levelKey} ${level.desc}`).toBe(1);
      }
    }
  });
});
