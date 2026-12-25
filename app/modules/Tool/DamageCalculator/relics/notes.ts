import type { OperatorHp, RelicDataExt, RelicWrapper } from "~/types/gameData";
import { disallowedValueStrs, isRelicInBlacklist } from "../utils";
import { ASSIGNED_CHAR_BUFFS } from "./assigned-buffs";
import { getRelicCondition } from "./conditions";
import { bestOperatorHp, resolveOperatorHp } from "./operator-hp";

/** `utils.ts` 的 `disallowedValueStrs` 停掉的每条效果，给用户看的说法。加一条名单就要在这里加一条（有测试核对） */
export const UNCOUNTED_EFFECTS: Record<string, string> = {
  "rogue_4_recover_hp[life_point]": "每 2 秒回复 3% 生命",
  atk_up_on_skill_start: "开启技能后 1 秒内的攻击力加成",
  "tokenatkup[support]": "召唤物的攻击力加成",
  "rogue_3_blackfog[random_tile]": "【国度】中敌人的攻击速度",
  rogue_6_enemy_prob_max_hp: "敌人出现时 3% 概率生命 +100%",
  rogue_6_tank_book: "部署时和技能结束后 60 秒内递减的攻击、生命加成",
  rogue_6_sniper_book: "开启技能后 5 秒内的攻击力加成",
  rogue_6_caster_book: "造成伤害后 3 秒内的攻击力加成",
};

/** 初始就填满层、但实际多半叠不满的，给用户看的提醒。按效果键登记 */
export const FULL_LAYER_NOTES: Record<string, string> = {
  "rogue_5_attack_speed_up_not_in_skill": "层数默认填满，是最佳情况：技能没开时要 40 秒才叠满，技能转得快的叠不满，请按实际改小",
  "rogue_5_attribute_up_when_take_damage": "层数默认填满，是最佳情况：要受到 10 次伤害才叠满，请按实际改小",
  "atk_up_on_skill_start[stacked]": "层数默认填满，是最佳情况：一场很难用满 40 次技能，请按实际改小",
};

/** 接在「按」字后面用，所以「30%」前面留了空格 */
export const OPERATOR_HP_LABEL = { full: "满血", low: " 30% 生命" } as const;

/** 在 `best` 那一头吃满的藏品，干员现在在另一头时的说明。逐帧引擎的适配层也用这一句 */
export const operatorHpInactiveNote = (best: OperatorHp): string =>
  `干员现在按${OPERATOR_HP_LABEL[best === "full" ? "low" : "full"]}算，这件没有加成`;

/**
 * 藏品卡片、图标悬停提示里要说明的事：按给了当前干员算的、有哪条没有算、层数填满是不是偏高、带什么条件、因为干员生命没有生效。
 * `selected` 是选中并且生效的藏品；置灰的藏品界面上已经写了「暂未生效」，不再说明。
 */
export function getRelicNotes(
  relic: RelicDataExt & RelicWrapper,
  selected: (RelicDataExt & RelicWrapper)[] = [],
): string[] {
  if (relic.disabled || isRelicInBlacklist(relic.name)) return [];
  const notes: string[] = [];

  const assigned = ASSIGNED_CHAR_BUFFS[relic.id];
  if (assigned) {
    const limit = assigned.professionName ? `，只对${assigned.professionName}生效` : "";
    notes.push(`按给了当前这名干员算${limit}`);
    if (assigned.note) notes.push(assigned.note);
  }

  const valueStrs = relic.buffs.flatMap((buff) => buff.blackboard).map((bb) => bb.valueStr ?? "");
  for (const valueStr of new Set(valueStrs.filter((v) => disallowedValueStrs.includes(v))))
    notes.push(`没有计入：${UNCOUNTED_EFFECTS[valueStr] ?? valueStr}`);

  for (const valueStr of new Set(valueStrs))
    if (Object.hasOwn(FULL_LAYER_NOTES, valueStr)) notes.push(FULL_LAYER_NOTES[valueStr]);

  const condition = getRelicCondition(relic);
  if (condition) {
    notes.push(`条件：${condition.label}。图标右下角勾上才算`);
    if (condition.notComputed) notes.push(condition.notComputed);
  }

  const best = bestOperatorHp(relic);
  if (best && selected.some((item) => item.id === relic.id) && resolveOperatorHp(selected) !== best)
    notes.push(operatorHpInactiveNote(best));
  return notes;
}
