/**
 * 场景选项：有哪些、叫什么、默认是什么都由引擎的清单说，这里只按类型通用地处理。
 * store 里只记用户改过的那几项，要显示、要发给引擎的完整一份用 `resolveScenario` 现算。
 */
import type { EngineCatalog, ScenarioOption, ScenarioValue } from "../engine-api/types";

export type ScenarioValues = Record<string, ScenarioValue>;

/** 下拉里的一项 */
export interface ScenarioChoice {
  /** 下拉用的键 */
  key: string;
  label: string;
  description?: string;
  /** 选了它，`scenario` 里写什么 */
  value: ScenarioValue;
}

/** 清单里这个技能有哪些场景选项。清单还没取到、技能没有接入时是空的。技能号在全体干员里不重复 */
export function scenarioOptionsOf(catalog: EngineCatalog | null, skillId: string | undefined): ScenarioOption[] {
  for (const { skills } of catalog?.operators ?? [])
    for (const skill of skills) if (skill.id === skillId) return skill.scenarioOptions;
  return [];
}

/** 一个选项能取的全部值。不认识的类型（后端比页面新）没有可选的值，于是不显示、也不发 */
export function scenarioChoices(option: ScenarioOption): ScenarioChoice[] {
  switch (option.kind) {
    case "boolean":
      return [
        { key: "1", label: "是", value: true },
        { key: "0", label: "否", value: false },
      ];
    case "choice":
      return option.choices.map(({ value, label, description }) => ({ key: value, label, description, value }));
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

/** 这个技能的全部选项现在各取什么值：用户选过的用他选的，没选过的用默认值 */
export function resolveScenario(options: ScenarioOption[], picked: ScenarioValues, position: string | undefined): ScenarioValues {
  const defaults = options
    .filter((option) => scenarioChoices(option).length > 0)
    .map(({ key, default: value }) => [key, typeof value === "object" ? value[position === "MELEE" ? "melee" : "ranged"] : value]);
  return { ...Object.fromEntries(defaults), ...keepScenario(options, picked) };
}
