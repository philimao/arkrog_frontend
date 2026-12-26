import type { OperatorHp, RelicDataExt, RelicWrapper } from "~/types/gameData";
import { disallowedValueStrs, isRelicInBlacklist } from "../utils";
import { ASSIGNED_CHAR_BUFFS } from "./assigned-buffs";
import { getRelicCondition } from "./conditions";

/**
 * `utils.ts` 的 `disallowedValueStrs` 停掉的每条效果，接在「未计入」标签后面给用户看。加一条名单就要在这里加一条（有测试核对）。
 * 只写是哪一样：什么时候有、加多少，藏品自己的说明里都写着，就在上面
 */
export const UNCOUNTED_EFFECTS: Record<string, string> = {
  "rogue_4_recover_hp[life_point]": "回复生命",
  atk_up_on_skill_start: "攻击力",
  "tokenatkup[support]": "召唤物攻击力",
  "rogue_3_blackfog[random_tile]": "敌人攻击速度",
  rogue_6_enemy_prob_max_hp: "敌人生命",
  rogue_6_tank_book: "攻击力、生命",
  rogue_6_sniper_book: "攻击力",
  rogue_6_caster_book: "攻击力",
  rogue_6_fly_aura: "攻击力",
};

/** 「干员当前生命」的两头。逐帧引擎的适配层接在「按」字后面用，所以「30%」前面留了空格 */
export const OPERATOR_HP_LABEL = { full: "满血", low: " 30% 生命" } as const;

/** 在 `best` 那一头吃满的藏品，干员现在在另一头时的理由。只写进逐帧引擎的输入，界面上是把这件变灰（`operator-hp.ts` 的 `isInactiveAtOperatorHp`） */
export const operatorHpInactiveNote = (best: OperatorHp): string =>
  `干员现在按${OPERATOR_HP_LABEL[best === "full" ? "low" : "full"]}算，这件没有加成`;

/**
 * 这件藏品有哪几样没有算进结果，藏品卡片和图标悬停提示里接在黄色的「未计入」标签后面。整件都没有算的是空字符串，只有标签。
 *
 * 只说这一件事。条件、层数上限、干员当前生命吃不吃得到，都由控件自己显示，不要再写成句子（docs/03-relic-adaptation-guide.md 第 5.7 节）。
 * 置灰的藏品本来就选不了，不说。
 */
export function getRelicNotes(relic: RelicDataExt & RelicWrapper): string[] {
  if (relic.disabled || isRelicInBlacklist(relic.name)) return [];
  if (getRelicCondition(relic)?.notComputed || ASSIGNED_CHAR_BUFFS[relic.id]?.notComputed) return [""];

  const valueStrs = relic.buffs.flatMap((buff) => buff.blackboard).map((bb) => bb.valueStr ?? "");
  const disallowed = [...new Set(valueStrs.filter((valueStr) => disallowedValueStrs.includes(valueStr)))];
  return disallowed.map((valueStr) => UNCOUNTED_EFFECTS[valueStr] ?? valueStr);
}
