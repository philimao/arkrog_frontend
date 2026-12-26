import type { RelicBuff } from "~/types/gameData";

/** 部署时给技力（或者扣）的效果，按 `key` 条目认：加在技能自己的初始技力上。职业限定由选择器判断 */
export const INITIAL_SP_VALUE_STRS = new Set([
  "modify_sp[born]", // 《第二经济改革法》、高卢银行支票、古高卢银币、以勒什呓语……
  "modify_sp[pioneer]", // 钝爪-爆发
  "passive_modify_sp[born]", // 血肉畸变+
  "rogue_5_deck_buff_attri_up[global]", // 艺影
]);

export const givesInitialSp = (buff: RelicBuff): boolean =>
  buff.blackboard.some(({ key, valueStr }) => key === "key" && valueStr !== null && INITIAL_SP_VALUE_STRS.has(valueStr));
