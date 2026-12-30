/**
 * 场景选项：有哪些、叫什么、默认是什么都由引擎的清单说，这里只按类型通用地处理。
 * store 里只记用户改过的那几项，要显示、要发给引擎的完整一份用 `resolveScenario` 现算。
 */
import type { CharInput } from "~/stores/damageCalculator/calcTypes";
import type { EngineCatalog, EngineOperatorInput, ScenarioOption, ScenarioValue } from "../engine-api/types";

export type ScenarioValues = Record<string, ScenarioValue>;

/** 一个选项能取的一个值 */
export interface ScenarioChoice {
  /** 页面上区分几个值用的键 */
  key: string;
  label: string;
  /** 选了它，`scenario` 里写什么 */
  value: ScenarioValue;
}

/** 清单里这名干员的这个技能，没有接入时是空的。要连干员一起认：`skcom_…` 这样的通用技能好几名干员共用一个技能号 */
export const catalogSkill = (catalog: EngineCatalog | null, charName: string | undefined, skillId: string | undefined) =>
  catalog?.operators.find(({ name }) => name === charName)?.skills.find(({ id }) => id === skillId);

/** 这个技能有哪些场景选项。清单还没取到、技能没有接入时是空的 */
export const scenarioOptionsOf = (catalog: EngineCatalog | null, charInput: { name: string; skillKey: string } | null | undefined): ScenarioOption[] =>
  catalogSkill(catalog, charInput?.name, charInput?.skillKey)?.scenarioOptions ?? [];

/** 一个选项能取的全部值。不认识的类型（后端比页面新）没有可选的值，于是不显示、也不发 */
export function scenarioChoices(option: ScenarioOption): ScenarioChoice[] {
  switch (option.kind) {
    case "boolean":
      return [
        { key: "1", label: "是", value: true },
        { key: "0", label: "否", value: false },
      ];
    case "choice":
      return option.choices.map(({ value, label }) => ({ key: value, label, value }));
    case "count":
      return Array.from({ length: option.max - option.min + 1 }, (_, i) => option.min + i).map((value) => ({
        key: String(value),
        label: String(value),
        value,
      }));
    default:
      return [];
  }
}

const isValid = (option: ScenarioOption, value: ScenarioValue | undefined) =>
  scenarioChoices(option).some((choice) => choice.value === value);

/** 同一名干员换技能时整理用户选过的值（换干员是全部清掉）：新技能还有这个选项、值也仍然合法的留着，其余去掉 */
export function keepScenario(options: ScenarioOption[], picked: ScenarioValues): ScenarioValues {
  return Object.fromEntries(
    options.filter(({ key }) => Object.hasOwn(picked, key)).flatMap((option) => (isValid(option, picked[option.key]) ? [[option.key, picked[option.key]]] : [])),
  );
}

/** 这个选项的默认值，阻挡敌人的看干员是近战位还是远程位 */
const defaultOf = ({ default: value }: ScenarioOption, position: string | undefined): ScenarioValue =>
  typeof value === "object" ? value[position === "MELEE" ? "melee" : "ranged"] : value;

/** 这个技能的全部选项现在各取什么值：用户选过的用他选的，没选过的用默认值 */
export function resolveScenario(options: ScenarioOption[], picked: ScenarioValues, position: string | undefined): ScenarioValues {
  const defaults = options.filter((option) => scenarioChoices(option).length > 0).map((option) => [option.key, defaultOf(option, position)]);
  return { ...Object.fromEntries(defaults), ...keepScenario(options, picked) };
}

/**
 * 用户点了某个选项的一档。点回默认值的不算选过：同一个选项各技能的默认可以不同（卡涅利安「蓄力再放」一、二技能否，三技能是），
 * 记着的话，在二技能里点过又点回「否」，换到三技能还会是「否」。
 */
export function pickScenario(option: ScenarioOption, picked: ScenarioValues, value: ScenarioValue, position: string | undefined): ScenarioValues {
  const { [option.key]: _, ...others } = picked;
  return value === defaultOf(option, position) ? others : { ...others, [option.key]: value };
}

/** 判断选项有没有用要看的：干员现在的练度和模组 */
export type ScenarioOperator = Pick<EngineOperatorInput, "phase" | "level" | "equip">;

/** 和适配层写给引擎的同一个口径：带不了的模组不算装着，等级从 1 起 */
export const scenarioOperatorOf = ({ phaseLevel, level, uniEquipId, uniEquip }: CharInput): ScenarioOperator => ({
  phase: phaseLevel,
  level,
  equip: uniEquip ? { id: uniEquipId, level: uniEquip.equipLevel } : null,
});

/**
 * 这个选项现在有没有用。没用的取什么值结果都一样，页面不显示它，照样按现在的值发给引擎。
 * 规则都写在清单的 `when` 里（意思见 `engine-api/types.ts`），这里和后端照同一套写法判断；没写的一直有用。
 * `scenario` 要用 `resolveScenario` 给的完整一份：看别的选项时，没显示的、没选过的也算
 */
export function isOptionUseful({ when }: ScenarioOption, operator: ScenarioOperator, scenario: ScenarioValues): boolean {
  if (!when) return true;
  const { equip, training, scenario: others = [], never } = when;
  if (never) return false;
  if (equip && !equip.some(({ id, minLevel }) => operator.equip?.id === id && operator.equip.level >= minLevel)) return false;
  if (training && !(operator.phase > training.phase || (operator.phase === training.phase && operator.level >= training.level))) return false;
  return others.every((condition) => {
    const value = scenario[condition.key];
    return "is" in condition ? value === condition.is : typeof value === "number" && value >= condition.atLeast;
  });
}

/**
 * 页面上摆哪几个选项，按什么先后。要看别的选项才有用的排到后面：
 * 它们随着点别的选项出现、消失，排在前面会把正在点的那一个挤走
 */
export function shownOptions(options: ScenarioOption[], operator: ScenarioOperator, scenario: ScenarioValues): ScenarioOption[] {
  // 页面不认识的类型（后端比页面新）没有可选的值，不显示
  const shown = options.filter((option) => scenarioChoices(option).length > 0 && isOptionUseful(option, operator, scenario));
  const depends = ({ when }: ScenarioOption) => !!when?.scenario?.length;
  return [...shown.filter((option) => !depends(option)), ...shown.filter(depends)];
}
