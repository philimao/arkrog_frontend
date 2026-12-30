import type { EngineState } from "~/stores/damageCalculator/calcTypes";
import { DamageCalculatorSettings } from "./black-list";
import { hasCalculatorImpl } from "./calculator/impls";
import type { EngineCatalog } from "./engine-api/types";
import { catalogSkill } from "./engine-client/scenario";

/** 一个技能在公式路径、逐帧引擎上各是什么状态 */
export interface SkillStatus {
  /** 公式路径有没有实现，见 `hasFormula` */
  formula: boolean;
  /** 逐帧引擎：已接入；这个技能不造成伤害（不用算）；没有接入；引擎的清单还没取到，不知道 */
  engine: "supported" | "noDamage" | "none" | "unknown";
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
  const supported = catalogSkill(catalog, charName, skillId) !== undefined;
  return { formula, engine: supported ? "supported" : catalog.noDamageSkills[skillId] ? "noDamage" : "none" };
}

/** 两条路径都说不出任何东西的技能，下拉里置灰。清单还没取到时都能选 */
export function isSkillSelectable(charName: string, skillId: string, catalog: EngineCatalog | null): boolean {
  const status = skillStatus(charName, skillId, catalog);
  return status.formula || status.engine !== "none";
}

/**
 * 要不要摆干员特殊配置（「攻击主目标」「敌人位于所在格」这几项，干员脚本的 `charSpecConfigs`）。
 * 它们只有旧公式看，引擎有自己的场景选项：引擎接入了当前技能就不摆。
 * 清单还在取的时候也先不摆，免得每次打开页面闪一下；取不到时伤害全靠公式，照旧摆。
 */
export function showsCharSpecs(charName: string, skillId: string, catalog: EngineCatalog | null, { status }: Pick<EngineState, "status">): boolean {
  if (!catalog) return status !== "waiting";
  return skillStatus(charName, skillId, catalog).engine !== "supported";
}
