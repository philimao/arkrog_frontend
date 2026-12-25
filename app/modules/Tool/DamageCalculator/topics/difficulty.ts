import type { EnemyData } from "~/types/gameData";
import type { BuffContext } from "../calculator/buff-context";
import { ExpressionGroupNode, NumericLiteralNode } from "../calculator/ast";
import type { DifficultyRule, DifficultyRuleSlot, TechTreeTier, TopicConfig } from "./types";

/**
 * 主题配置里「难度」部分的通用解释器：把 `TopicConfig.difficulty` 和 `techTree` 写进 BuffContext。
 *
 * 这里只负责把配置翻译成乘区节点，不决定数值怎么合成——合成顺序在
 * `CalculatorHelper.calculateOutsidePanel` / `calculateEnemyAttr`。
 */

export interface TopicDifficultyInput {
  /** 难度等级 N */
  difficulty: number;
  /** 层数选择器的值，`layer_N` */
  layer: string;
  /** 局外成长档位，对应 `TechTreeTier.label` */
  tech: string;
  /** 当前选中的敌人；没选时只写入对全体敌人生效的词条 */
  enemyData?: EnemyData;
}

/** 取出 `乘区.槽` 对应的表达式节点；槽位写错直接抛错，不静默跳过 */
function getSlotNode(context: BuffContext, slot: DifficultyRuleSlot): ExpressionGroupNode {
  const [zone, key] = slot.split(".");
  const node = (context as unknown as Record<string, Record<string, ExpressionGroupNode | undefined>>)[zone]?.[key];
  if (!node) throw new Error(`主题配置引用了不存在的槽位：${slot}`);
  return node;
}

function isRuleActive(rule: DifficultyRule, difficulty: number, techActive: boolean): boolean {
  if (rule.requiresTech && !techActive) return false;
  return rule.only ? difficulty === rule.from : difficulty >= rule.from;
}

function matchTarget(rule: DifficultyRule, enemyData?: EnemyData): boolean {
  const { target } = rule;
  if (target === "OPERATOR") return true;
  if (enemyData && rule.exclude?.includes(enemyData.id)) return false;
  // 对全体敌人生效的词条，没选敌人时也照常写入（面板上的敌人加成预览用）
  if (target === "ALL") return true;
  if (!enemyData) return false;
  if (typeof target === "object") return target.ids.includes(enemyData.id);
  const levelType = enemyData.levelType.m_value;
  if (target === "ELITE") return levelType === "ELITE";
  if (target === "BOSS") return levelType === "BOSS";
  return levelType === "ELITE" || levelType === "BOSS";
}

/**
 * 层数选择器的值 → 逐层增幅叠乘的次数。
 * 超过主题上限的层按上限算（旧存档里可能留着别的主题的层数）；无法识别的值按 1 层。
 */
export function getPerLayerCount(config: TopicConfig, layer: string): number {
  const perLayer = config.difficulty.perLayer;
  if (!perLayer) return 0;
  const n = Number(layer.split("_")[1]);
  if (!Number.isInteger(n) || n < 1) return 1;
  return Math.min(n, perLayer.maxLayer);
}

/** 局外成长（科技树类）对我方面板的加成 */
export function applyTopicTechTree(config: TopicConfig, tech: string, context: BuffContext): TechTreeTier | undefined {
  const techValue = parseFloat(tech);
  if (!(techValue > 1)) return undefined;
  const tier = config.techTree.find((item) => item.label === techValue.toString());
  if (!tier) {
    console.error("科技树加成不存在", config.key, tech);
    return undefined;
  }
  // relic_rune_mul 是「以 1 为基数相加」，所以写入的是增量；先乘 100 再减是为了避开 1.2 - 1 的浮点尾数
  context.relic_rune_mul.atk.addChild(new NumericLiteralNode((tier.buff.atk * 100 - 100) / 100, "科技树"));
  context.relic_rune_mul.def.addChild(new NumericLiteralNode((tier.buff.def * 100 - 100) / 100, "科技树"));
  context.relic_rune_mul.max_hp.addChild(new NumericLiteralNode((tier.buff.max_hp * 100 - 100) / 100, "科技树"));
  return tier;
}

/** 逐层增幅：第 L 层是 (1 + x%)^L，攻击与生命各自一个数组 */
function applyPerLayer(config: TopicConfig, input: TopicDifficultyInput, context: BuffContext) {
  const { perLayer, perLayerExclude, name } = config.difficulty;
  if (!perLayer) return;
  if (input.enemyData && perLayerExclude?.includes(input.enemyData.id)) return;
  const count = getPerLayerCount(config, input.layer);
  const write = (percent: number | undefined, node: ExpressionGroupNode) => {
    if (!percent) return;
    const each = new NumericLiteralNode(percent / 100 + 1, `每层+${percent}%`);
    node.addChild(
      new ExpressionGroupNode("*", `${name}·${input.difficulty} | 每层加成${percent}%`).addChild(
        ...new Array<NumericLiteralNode>(count).fill(each),
      ),
    );
  };
  write(perLayer.atk[input.difficulty], context.in_game_buff_final_mul.enemy_atk);
  write(perLayer.maxHp[input.difficulty], context.in_game_buff_final_mul.enemy_max_hp);
}

function ruleLabel(config: TopicConfig, rule: DifficultyRule): string {
  return `${config.difficulty.name}${rule.from > 0 ? "·" + rule.from : ""} | ${rule.label}`;
}

/**
 * 把一个主题的难度配置写进 BuffContext：局外成长 → 逐层增幅 → 难度词条。
 *
 * 带 `sumGroup` 的词条：同组同槽的 value 先相加，整体写一次——
 * 连乘槽写入 (1 + Σ)，取最大值的减伤槽写入 Σ；其余词条逐条独立写入。
 */
export function applyTopicDifficulty(
  config: TopicConfig,
  input: TopicDifficultyInput,
  context: BuffContext,
): BuffContext {
  const tier = applyTopicTechTree(config, input.tech, context);
  applyPerLayer(config, input, context);

  const summed = new Map<string, { slot: DifficultyRuleSlot; group: ExpressionGroupNode }>();
  for (const rule of config.difficulty.rules) {
    if (!isRuleActive(rule, input.difficulty, !!tier)) continue;
    if (!matchTarget(rule, input.enemyData)) continue;
    const literal = new NumericLiteralNode(rule.value, ruleLabel(config, rule));
    if (!rule.sumGroup) {
      getSlotNode(context, rule.slot).addChild(literal);
      continue;
    }
    const key = `${rule.sumGroup}@${rule.slot}`;
    let entry = summed.get(key);
    if (!entry) {
      const group = new ExpressionGroupNode("+", `${config.difficulty.name} | ${rule.sumGroup}（同类相加）`);
      // 连乘槽里放的是倍率，所以相加组要带上基数 1；减伤槽（取最大值）直接放合计
      if (getSlotNode(context, rule.slot).operator === "*") group.addChild(new NumericLiteralNode(1, "基数"));
      entry = { slot: rule.slot, group };
      summed.set(key, entry);
      getSlotNode(context, rule.slot).addChild(group);
    }
    entry.group.addChild(literal);
  }
  return context;
}
