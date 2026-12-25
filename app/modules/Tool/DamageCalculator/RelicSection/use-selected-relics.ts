import { useMemo } from "react";
import { useShallow } from "zustand/react/shallow";
import { useDamageCalculatorStore } from "~/stores/damageCalculatorStore";

/** 当前主题里选中并且生效的藏品，与 `calculator/CalcCenter.tsx` 送去计算的是同一批 */
export function useSelectedRelics() {
  const selectedIds = useDamageCalculatorStore(useShallow((state) => state.rogueInput[state.rogueInput.topic].relics));
  const relicWrappers = useDamageCalculatorStore((state) => state.relicWrapperMap[state.rogueInput.topic]);
  const relicData = useDamageCalculatorStore((state) => state.relicDataMap[state.rogueInput.topic]);
  return useMemo(
    () =>
      selectedIds
        .filter((id) => relicWrappers?.[id]?.userActive)
        .map((id) => ({ ...relicData[id], ...relicWrappers[id] })),
    [relicData, relicWrappers, selectedIds],
  );
}
