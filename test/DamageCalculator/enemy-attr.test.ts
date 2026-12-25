/**
 * 回归测试：敌人面板的数值路径（calculateEnemyAttr）与面板展示路径（ExpressionUtil）口径一致。
 *
 * 背景：写进乘区的「敌人法抗增减」和「敌人防御最终加算」此前只进了展示用的表达式，
 * 真正喂给干员脚本的 enemyInput 没有读它们——面板上数字变了，伤害却不变。
 * 受影响的写入方：录武官（通宝）、支柱-枯法、通用敌人黑板的 magic_resistance、
 * 敌人特殊词条里的「似兽是否起飞」等。
 *
 * 自构造数据、不依赖上游解包，确定性，纳入常规 pnpm test。
 */
import { beforeAll, expect, test } from "vitest";
import { CalculatorHelper } from "~/modules/Tool/DamageCalculator/calculator/helper";
import { ExpressionUtil } from "~/modules/Tool/DamageCalculator/calculator/expression-util";
import { NumericLiteralNode } from "~/modules/Tool/DamageCalculator/calculator/ast";
import type { EnemyInput } from "~/types/gameData";

beforeAll(() => {
  const noop = () => {};
  console.log = noop;
  console.group = noop;
  console.groupCollapsed = noop;
  console.groupEnd = noop;
});

function makeEnemy(overrides: Partial<EnemyInput["attributes"]> = {}, id = "enemy_test"): EnemyInput {
  return {
    id,
    level: 0,
    name: "测试敌人",
    description: "",
    applyWay: "MELEE",
    enemyTags: [],
    levelType: "NORMAL",
    rangedRadius: null,
    attributes: {
      maxHp: 10000,
      atk: 500,
      def: 2000,
      magicResistance: 40,
      moveSpeed: 1,
      damageResistance: 0,
      ...overrides,
    } as EnemyInput["attributes"],
  };
}

test("没有任何加成时，面板原样返回", () => {
  const context = CalculatorHelper.createAdditionContext();
  const result = CalculatorHelper.calculateEnemyAttr({ enemyBase: makeEnemy(), context });
  expect(result.attributes.atk).toBe(500);
  expect(result.attributes.def).toBe(2000);
  expect(result.attributes.maxHp).toBe(10000);
  expect(result.attributes.magicResistance).toBe(40);
  expect(result.attributes.damageResistance).toBe(0);
});

test("法抗的直接加算进入数值路径，并夹在 0~100", () => {
  // 难度词条「所有敌人法术抗性 +10」两次
  const plus = CalculatorHelper.createAdditionContext();
  plus.in_game_buff_add.enemy_magic_resistance.addChild(new NumericLiteralNode(10, "难度 3"));
  plus.in_game_buff_add.enemy_magic_resistance.addChild(new NumericLiteralNode(10, "难度 12"));
  expect(CalculatorHelper.calculateEnemyAttr({ enemyBase: makeEnemy(), context: plus }).attributes.magicResistance).toBe(
    60,
  );

  // 录武官满层 −100：不会出现负法抗
  const minus = CalculatorHelper.createAdditionContext();
  minus.in_game_buff_add.enemy_magic_resistance.addChild(new NumericLiteralNode(-100, "录武官"));
  expect(
    CalculatorHelper.calculateEnemyAttr({ enemyBase: makeEnemy(), context: minus }).attributes.magicResistance,
  ).toBe(0);

  // 加到 100 以上按 100 算
  const over = CalculatorHelper.createAdditionContext();
  over.in_game_buff_add.enemy_magic_resistance.addChild(new NumericLiteralNode(80, "测试"));
  expect(CalculatorHelper.calculateEnemyAttr({ enemyBase: makeEnemy(), context: over }).attributes.magicResistance).toBe(
    100,
  );
});

test("法抗的最终乘算进入数值路径（支柱-枯法）", () => {
  const context = CalculatorHelper.createAdditionContext();
  context.in_game_buff_final_mul.enemy_magic_resistance.addChild(new NumericLiteralNode(0.75, "支柱-枯法"));
  const result = CalculatorHelper.calculateEnemyAttr({ enemyBase: makeEnemy(), context });
  expect(result.attributes.magicResistance).toBe(30);
});

test("防御的最终加算在最终乘算之前生效，且不低于 0", () => {
  // 似兽起飞 −1500，再吃一个最终乘算 ×1.2：(2000 − 1500) × 1.2 = 600
  const context = CalculatorHelper.createAdditionContext();
  context.in_game_buff_final_add.enemy_def.addChild(new NumericLiteralNode(-1500, "是否起飞"));
  context.in_game_buff_final_mul.enemy_def.addChild(new NumericLiteralNode(1.2, "难度"));
  expect(CalculatorHelper.calculateEnemyAttr({ enemyBase: makeEnemy(), context }).attributes.def).toBe(600);

  // 减过头按 0 算
  const zero = CalculatorHelper.createAdditionContext();
  zero.in_game_buff_final_add.enemy_def.addChild(new NumericLiteralNode(-5000, "测试"));
  expect(CalculatorHelper.calculateEnemyAttr({ enemyBase: makeEnemy(), context: zero }).attributes.def).toBe(0);
});

test("数值路径与面板展示路径给出同一组数", () => {
  const context = CalculatorHelper.createAdditionContext();
  context.relic_rune_mul.enemy_def.addChild(new NumericLiteralNode(0.2, "局外 +20%"));
  context.in_game_buff_final_add.enemy_def.addChild(new NumericLiteralNode(-300, "最终加算"));
  context.in_game_buff_final_mul.enemy_def.addChild(new NumericLiteralNode(1.1, "最终乘算"));
  context.in_game_buff_add.enemy_magic_resistance.addChild(new NumericLiteralNode(15, "直接加算"));
  context.in_game_buff_final_mul.enemy_magic_resistance.addChild(new NumericLiteralNode(0.8, "最终乘算"));
  context.in_game_buff_final_mul.enemy_atk.addChild(new NumericLiteralNode(1.3, "最终乘算"));
  context.in_game_buff_final_mul.enemy_max_hp.addChild(new NumericLiteralNode(1.5, "最终乘算"));

  const enemyBase = makeEnemy();
  const numeric = CalculatorHelper.calculateEnemyAttr({ enemyBase, context }).attributes;
  const input = { enemyBase, context };
  expect(numeric.atk).toBe(Math.round(ExpressionUtil.enemy_final_atk(input).calculate()));
  expect(numeric.def).toBe(Math.round(ExpressionUtil.enemy_final_def(input).calculate()));
  expect(numeric.maxHp).toBe(Math.round(ExpressionUtil.enemy_final_max_hp(input).calculate()));
  expect(numeric.magicResistance).toBeCloseTo(ExpressionUtil.enemy_final_magic_resistance(input).calculate(), 6);
});

test("木桩不吃任何加成", () => {
  const context = CalculatorHelper.createAdditionContext();
  context.in_game_buff_add.enemy_magic_resistance.addChild(new NumericLiteralNode(-100, "录武官"));
  context.in_game_buff_final_mul.enemy_atk.addChild(new NumericLiteralNode(2, "测试"));
  const dummy = { ...makeEnemy(), name: "木桩" };
  const result = CalculatorHelper.calculateEnemyAttr({ enemyBase: dummy, context });
  expect(result.attributes.magicResistance).toBe(40);
  expect(result.attributes.atk).toBe(500);
});
