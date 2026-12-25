import { DamageCalculatorSettings } from "./black-list";
import { hasCalculatorImpl } from "./calculator/impls";
import type { EngineCatalog } from "./engine-api/types";

/** 一个技能在公式路径、逐帧引擎上各是什么状态 */
export interface SkillStatus {
  /** 公式路径有没有实现，见 `hasFormula` */
  formula: boolean;
  /** 逐帧引擎：已接入；这个技能不造成伤害（不用算）；没有接入；引擎的清单还没取到，不知道 */
  engine: "supported" | "noDamage" | "none" | "unknown";
  /** `engine` 是 `noDamage` 时给用户看的说明 */
  note?: string;
}

/** 公式路径有没有实现：干员有脚本，而且这个技能不在 `black-list.ts` 里。和引擎的清单无关 */
export function hasFormula(charName: string, skillId: string): boolean {
  const disabled = DamageCalculatorSettings.operator[charName]?.disabled_skills ?? [];
  return hasCalculatorImpl(charName) && !disabled.includes(skillId);
}

/** `catalog` 是引擎的清单，还没取到时是 null */
export function skillStatus(charName: string, skillId: string, catalog: EngineCatalog | null): SkillStatus {
  const formula = hasFormula(charName, skillId);
  if (!catalog) return { formula, engine: "unknown" };
  const note = catalog.noDamageSkills[skillId];
  // 只看技能号：技能号在全体干员里不重复
  const supported = catalog.operators.some(({ skills }) => skills.some(({ id }) => id === skillId));
  return { formula, engine: supported ? "supported" : note ? "noDamage" : "none", note };
}

/** 两条路径都说不出任何东西的技能，下拉里置灰。清单还没取到时都能选 */
export function isSkillSelectable(charName: string, skillId: string, catalog: EngineCatalog | null): boolean {
  const status = skillStatus(charName, skillId, catalog);
  return status.formula || status.engine !== "none";
}

/** 公式路径没有实现时，公式折叠区里、数字上方显示的一句话；实现了就返回 undefined。这句话要连着引擎的状态说，清单还没取到时先不显示 */
export function formulaNotice(charName: string, skillId: string, catalog: EngineCatalog | null): string | undefined {
  const status = skillStatus(charName, skillId, catalog);
  if (status.formula || status.engine === "unknown") return undefined;
  const why = hasCalculatorImpl(charName) ? "公式路径没有实现这个技能" : "公式路径没有这名干员的脚本";
  if (status.engine === "supported") return `${why}，下面的数字都是 0。请看「逐帧引擎」的结果，就是上面的「伤害结果」。`;
  if (status.engine === "noDamage") return `${why}，下面的数字都是 0。${status.note}。`;
  return `${why}，逐帧引擎也还没有接入，下面的数字都是 0，不代表这个技能没有伤害。`;
}
