import type { ScenarioValues } from "~/modules/Tool/DamageCalculator/engine-client/scenario";
import { parseCharModifier } from "~/modules/Tool/DamageCalculator/manual-input";
import type { CharAttributeModifier, RogueTopic } from "~/types/gameData";
import type { CharSpec, DCalculatorState } from "../calcTypes";
import type { CalculatorLocalState } from "../localStorage";

/**
 * 干员这一侧怎么存、怎么读回来。主题那一侧见 `savedTopic.ts`。
 *
 * 练度、手填的加成每名干员各存一份。场景选项、特殊配置只跟着页面上的这一名：换干员时本来就回到默认，刷新不该让它们多出来。
 */
export function writeOperator(localState: CalculatorLocalState, { charInput, charSpecConfigs, engineScenario }: DCalculatorState): void {
  localState.charName = charInput?.name;
  delete localState.scenario;
  delete localState.charSpec;
  if (!charInput) return;
  const { attributeModifier } = charInput;
  localState.charStates[charInput.name] = {
    name: charInput.name,
    phaseLevel: charInput.phaseLevel,
    level: charInput.level,
    skillKey: charInput.skillKey,
    skillLevel: charInput.skillLevel,
    potential: charInput.potential,
    uniEquipId: charInput.wantedUniEquipId,
    uniEquipLevel: charInput.uniEquipLevel,
    candleHolder: charInput.candleHolder,
    dygmnyTile: charInput.dygmnyTile,
    ...(Object.values(attributeModifier).some(Boolean) && { attributeModifier }),
  };
  localState.scenario = engineScenario;
  const defaults = new Map(charSpecConfigs.map(({ label, options }) => [label, options[0].key]));
  localState.charSpec = charInput.charSpec.filter(({ label, key }) => key !== defaults.get(label)).map(({ label, key }) => ({ label, key }));
}

/** 重置以后存档里还留着的：主题、干员和练度、看哪一版结果、最近选过谁、各件藏品用过几次 */
export function withoutInputs({ charName, resultView, summaryTop, recent, relicUse, charStates }: CalculatorLocalState, topic: RogueTopic): CalculatorLocalState {
  return {
    charName,
    topic,
    resultView,
    summaryTop,
    recent,
    relicUse,
    charStates: Object.fromEntries(
      Object.entries(charStates).map(([name, saved]) => [name, saved && { ...saved, attributeModifier: undefined, candleHolder: false, dygmnyTile: false }]),
    ),
    rougeTopic: {},
  };
}

/** 存的手填加成按输入框的规矩再过一遍：上限可能改过，不是数字的按 0 算 */
export function usableModifier(saved: Partial<Record<keyof CharAttributeModifier, unknown>> | undefined): CharAttributeModifier {
  const text = (key: keyof CharAttributeModifier) => String(saved?.[key] ?? 0);
  return parseCharModifier({ atkOutPercent: text("atkOutPercent"), atkInPercent: text("atkInPercent"), atkFinal: text("atkFinal"), atkSpd: text("atkSpd") });
}

/**
 * 存的场景选项。进页面时后端的清单多半还没到，分不出哪些还有用，所以先原样拿着；
 * 用的时候 `resolveScenario` 会对着清单核对，认不得的选项、用不了的值不算数
 */
export const usableScenario = (saved: unknown): ScenarioValues =>
  typeof saved === "object" && saved !== null && !Array.isArray(saved) ? (saved as ScenarioValues) : {};

/** 存的特殊配置。选项还有没有由 `updateCharSpec` 核对 */
export const usableCharSpec = (saved: unknown): Pick<CharSpec, "label" | "key">[] =>
  Array.isArray(saved) ? saved.filter((spec) => typeof spec?.label === "string" && typeof spec?.key === "string") : [];
