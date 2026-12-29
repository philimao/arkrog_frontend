import { useMemo } from "react";
import { useDamageCalculatorStore } from "~/stores/damageCalculatorStore";
import { useGameDataStore } from "~/stores/gameDataStore";
import { useEngineResult } from "../OperatorSection/use-engine-result";
import { selectedRelicStatuses, type RelicStatus } from "../relics/status";
import { useSelectedRelics } from "../RelicSection/use-selected-relics";
import { describeScheme, type Scheme } from "./scheme";

/** 页面上现在这一套。还没选干员时是 null */
export function useScheme(): Scheme | null {
  const state = useDamageCalculatorStore();
  const topics = useGameDataStore((store) => store.topics);
  return describeScheme(state, topics?.[state.rogueInput.topic]?.name ?? "");
}

/** 选中的藏品里，停用、没有计入、只计入一部分的，id → 状态 */
export function useRelicStatuses(): Map<string, RelicStatus> {
  const relicData = useDamageCalculatorStore((state) => state.relicDataMap[state.rogueInput.topic]);
  const wrappers = useDamageCalculatorStore((state) => state.relicWrapperMap[state.rogueInput.topic]);
  const ids = useDamageCalculatorStore((state) => state.rogueInput[state.rogueInput.topic].relics);
  const charData = useDamageCalculatorStore((state) => state.charData);
  const charInput = useDamageCalculatorStore((state) => state.charInput);
  const enemyData = useDamageCalculatorStore((state) => state.enemyData);
  const stageData = useDamageCalculatorStore((state) => state.stageData);
  const settled = useSelectedRelics();
  const { result } = useEngineResult();
  return useMemo(() => {
    const selected = ids.flatMap((id) => (wrappers?.[id] ? [{ ...relicData[id], ...wrappers[id] }] : []));
    return selectedRelicStatuses(selected, settled, charData && charInput && stageData ? { charData, charInput, enemyData, stageData } : undefined, result?.unsupported);
  }, [charData, charInput, enemyData, ids, relicData, result, settled, stageData, wrappers]);
}
