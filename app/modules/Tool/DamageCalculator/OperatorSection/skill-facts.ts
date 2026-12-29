import type { SkillLevelData } from "~/types/gameData";

/** 解包里写着弹药数的两个键。别的写法（几种弹药、花掉几发）说不清是总数，不写 */
const AMMO_KEYS = ["attack@trigger_time", "trigger_time"];

/** 技能摘要里的一项：前面的字、数、后面的字 */
export interface SkillFact {
  before: string;
  value: number;
  after?: string;
}

/** 技能那一行摘要：初始技力、消耗、持续多久或者几发弹药。没有的不写（被动技能一项都没有） */
export function skillFacts({ spData, duration, durationType, blackboard }: SkillLevelData): SkillFact[] {
  const facts: SkillFact[] = [];
  if (spData.spCost > 0) facts.push({ before: "初始", value: spData.initSp }, { before: "消耗", value: spData.spCost });
  const ammo = durationType === "AMMO" ? AMMO_KEYS.map((key) => blackboard.find((bb) => bb.key === key)?.value).find(Boolean) : undefined;
  if (ammo) facts.push({ before: "", value: ammo, after: "发弹药" });
  else if (duration > 0) facts.push({ before: "持续", value: duration, after: "秒" });
  return facts;
}
