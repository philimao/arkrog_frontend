import type { CharData, RelicDataExt, RelicWrapper } from "~/types/gameData";
import { attributesAt } from "~/stores/damageCalculator/calcUtils/charUtils";
import { getRelicCondition } from "../../relics/conditions";
import { RANDOM_TARGET_KEYS, SINGLE_TARGET_VALUE_STRS } from "./effects";

/**
 * 召唤物的面板：阶段、等级和干员相同，插值也相同。召唤物没有干员那么多阶段时取最后一个，等级超出它自己的范围时夹住
 */
export function pickTokenFrame({ phases }: CharData, phaseLevel: number, level: number) {
  const phase = phases[Math.min(phaseLevel, phases.length - 1)];
  return phase?.attributesKeyFrames.length ? attributesAt(phase, level) : undefined;
}

/**
 * 召唤物这时用哪个技能：和干员的技能同一个序号（死芒的仆役、机械师的“结构性原理”三个技能各不相同）。
 * 那个序号上写着空的就是没有技能；召唤物的技能比干员少时取第一个
 */
export function tokenSkillId({ skills }: CharData, { skills: own = [] }: CharData, skillId: string): string | undefined {
  const at = skills.findIndex((skill) => skill.skillId === skillId);
  return (own[at] ?? own[0])?.skillId ?? undefined;
}

type Relic = RelicDataExt & RelicWrapper;

/** 说的是干员本人站在哪、旁边有谁（支柱-援护、丝契之谜），或者层数填的是他自己受了几次伤害、隔了多久没开技能（老磨盘、鸣脊兽） */
const ABOUT_THE_OPERATOR = new Set(["rogue_2_atk_up_in_range", "AttackSpeedUp[NoCharInRange]", "rogue_5_attribute_up_when_take_damage", "rogue_5_attack_speed_up_not_in_skill"]);
const isAboutTheOperator = (buff: Relic["buffs"][number]) =>
  RANDOM_TARGET_KEYS.has(buff.key) ||
  !!getRelicCondition({ buffs: [buff] }) ||
  buff.blackboard.some(({ key, valueStr }) => key === "key" && valueStr !== null && (ABOUT_THE_OPERATOR.has(valueStr) || SINGLE_TARGET_VALUE_STRS.has(valueStr)));

/**
 * 从召唤物的角度看一件藏品：职业写着 `token` 的本来就是给召唤物的，去掉这个选择器，之后和「所有我方单位」一样处理。
 * 干员那一侧的分类函数遇到 `token` 一律算不生效。
 * 带勾选项的效果去掉：用户勾的条件（「只阻挡着 1 名敌人」之类）说的是干员本人，召唤物未必满足。看干员旁边有谁的同理。
 * 只给一名干员的（随机一名、第 5 名部署的……）也去掉：都当作给了干员本人
 */
export function asTokenRelic(relic: Relic): Relic {
  return {
    ...relic,
    buffs: relic.buffs.filter((buff) => !isAboutTheOperator(buff)).map((buff) => ({
      ...buff,
      blackboard: buff.blackboard.filter(({ key, valueStr }) => !(key === "selector.profession" && valueStr?.toLowerCase().split("|").includes("token"))),
    })),
  };
}
