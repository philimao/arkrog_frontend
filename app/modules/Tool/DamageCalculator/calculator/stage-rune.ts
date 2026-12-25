import type { EnemyData, LevelDataRune } from "~/types/gameData";
import type { BuffContext } from "./buff-context";
import { NumericLiteralNode } from "./ast";

/**
 * 关卡 rune 里直接改敌我面板的五个键。
 *
 * 它们由本文件专门解释，不再包装成伪藏品去走藏品黑板分发（`CalculatorHelper.applyRelic`）。
 * 原因是 rune 与藏品虽然同名同构，数值约定和选择器写法却不一样：
 *
 * | | 关卡 rune | 藏品 buff |
 * |---|---|---|
 * | `*_attribute_mul` 的值 | 直接倍率（1.5 = ×1.5，0.5 = ×0.5） | 增量（0.35 = +35%） |
 * | 指定敌人 | `enemy`（竖线分隔的 id 列表） | `selector.enemy` |
 * | 指定装置/召唤物 | `char` | `selector.char` |
 * | 敌方加成的键 | `enemy_attribute_mul`，rogue_1 另有 `ebuff_attribute` | `enemy_*` |
 *
 * 其余 rune 键（`env_gbuff_new`、`level_*`、`enemy_talent_blackb_*` 等）不在这里处理，
 * 仍按原路径走藏品黑板分发。
 */
export const STAGE_ATTRIBUTE_RUNE_KEYS = [
  "enemy_attribute_mul",
  "ebuff_attribute",
  "enemy_attribute_add",
  "char_attribute_mul",
  "char_attribute_add",
] as const;

export function isStageAttributeRune(rune: { key: string }): boolean {
  return (STAGE_ATTRIBUTE_RUNE_KEYS as readonly string[]).includes(rune.key);
}

/** 读黑板里的 id 列表选择器（竖线分隔），没有该键时返回 undefined */
function readIdList(rune: LevelDataRune, key: string): string[] | undefined {
  const entry = rune.blackboard.find((bb) => bb.key === key);
  if (!entry || !entry.valueStr) return undefined;
  return entry.valueStr
    .split("|")
    .map((id) => id.trim())
    .filter(Boolean);
}

function readNumber(rune: LevelDataRune, key: string): number | undefined {
  const entry = rune.blackboard.find((bb) => bb.key === key);
  // 选择器类词条的数值位是 0，真正的内容在 valueStr 里，不能当数值用
  if (!entry || entry.valueStr) return undefined;
  return entry.value;
}

/**
 * 把一条属性类关卡 rune 写进乘区。
 *
 * 作用对象的判定：
 * - `enemy_attribute_mul` / `ebuff_attribute` / `enemy_attribute_add`：作用于敌人。
 *   带 `enemy` 列表时只对列表里的敌人生效；装置类单位（id 以 `trap_` 开头）不吃这类 rune。
 * - `char_attribute_mul` / `char_attribute_add` 带 `char` 列表：只作用于列表里的单位
 *   （雕伥、年代之刺这类被当成靶子的装置）。当前选中的靶子不在列表里就不生效。
 * - `char_attribute_mul` 不带 `char` 列表：作用于我方全体干员（目前只有 `ro2_b_10` 险路勿近）。
 *
 * 数值口径：
 * - 乘算键的值是直接倍率，写进连乘的乘区；值为 1 的条目不写，免得公式里多一串 ×1。
 * - 加算键只接防御和法抗，其它（攻速、移速）计算器没有消费方，不写。
 *
 * @returns 是否写入了任何乘区
 */
export function applyStageAttributeRune(
  rune: LevelDataRune,
  enemyData: EnemyData,
  context: BuffContext,
  tooltip = "关卡加成",
): boolean {
  const isAdd = rune.key.endsWith("_attribute_add");
  const enemySide = rune.key.startsWith("enemy_") || rune.key === "ebuff_attribute";

  let target: "enemy" | "operator";
  if (enemySide) {
    if (enemyData.id.startsWith("trap_")) return false;
    const enemyIds = readIdList(rune, "enemy");
    if (enemyIds && !enemyIds.includes(enemyData.id)) return false;
    target = "enemy";
  } else {
    const unitIds = readIdList(rune, "char");
    if (unitIds) {
      if (!unitIds.includes(enemyData.id)) return false;
      target = "enemy";
    } else {
      target = "operator";
    }
  }

  let written = false;
  const node = (value: number) => new NumericLiteralNode(value, tooltip);

  if (target === "enemy") {
    if (isAdd) {
      const def = readNumber(rune, "def");
      if (def) {
        context.in_game_buff_final_add.enemy_def.addChild(node(def));
        written = true;
      }
      const magicResistance = readNumber(rune, "magic_resistance");
      if (magicResistance) {
        context.in_game_buff_add.enemy_magic_resistance.addChild(node(magicResistance));
        written = true;
      }
      return written;
    }
    const mulSlots = [
      ["atk", context.in_game_buff_final_mul.enemy_atk],
      ["def", context.in_game_buff_final_mul.enemy_def],
      ["max_hp", context.in_game_buff_final_mul.enemy_max_hp],
      ["move_speed", context.in_game_buff_final_mul.enemy_move_speed],
      ["magic_resistance", context.in_game_buff_final_mul.enemy_magic_resistance],
    ] as const;
    for (const [key, slot] of mulSlots) {
      const value = readNumber(rune, key);
      if (value === undefined || value === 1) continue;
      slot.addChild(node(value));
      written = true;
    }
    return written;
  }

  // 我方全体干员：只有乘算有实例。加算目前没有数据，出现时再接。
  if (isAdd) return false;
  const operatorSlots = [
    ["atk", context.stage_rune_mul.atk],
    ["def", context.stage_rune_mul.def],
    ["max_hp", context.stage_rune_mul.max_hp],
  ] as const;
  for (const [key, slot] of operatorSlots) {
    const value = readNumber(rune, key);
    if (value === undefined || value === 1) continue;
    slot.addChild(node(value));
    written = true;
  }
  return written;
}
