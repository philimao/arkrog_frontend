import { useMemo } from "react";
import { useShallow } from "zustand/react/shallow";
import { useDamageCalculatorStore } from "~/stores/damageCalculatorStore";
import { resolveScenario, scenarioOptionsOf } from "../engine-client/scenario";
import { settleConditions, type ConditionSituation } from "../relics/conditions";

/** 定勾选项默认勾不勾要看的：现在是哪名干员、场景选项「阻挡敌人」选了什么 */
export function useOperatorSituation(): Omit<ConditionSituation, "relics"> {
  const { charData, charInput, engineCatalog, engineScenario } = useDamageCalculatorStore(
    useShallow(({ charData, charInput, engineCatalog, engineScenario }) => ({ charData, charInput, engineCatalog, engineScenario })),
  );
  return useMemo(() => {
    const { blocking } = resolveScenario(scenarioOptionsOf(engineCatalog, charInput?.skillKey), engineScenario ?? {}, charData?.position);
    return { charData, charInput, ...(typeof blocking === "boolean" ? { blocking } : {}) };
  }, [charData, charInput, engineCatalog, engineScenario]);
}

/** 当前主题里选中并且生效的藏品，勾选项已经按现在的处境定好。`calculator/CalcCenter.tsx` 送去计算的就是这一份 */
export function useSelectedRelics() {
  const selectedIds = useDamageCalculatorStore(useShallow((state) => state.rogueInput[state.rogueInput.topic].relics));
  const relicWrappers = useDamageCalculatorStore((state) => state.relicWrapperMap[state.rogueInput.topic]);
  const relicData = useDamageCalculatorStore((state) => state.relicDataMap[state.rogueInput.topic]);
  const situation = useOperatorSituation();
  return useMemo(
    () =>
      settleConditions(
        selectedIds.filter((id) => relicWrappers?.[id]?.userActive).map((id) => ({ ...relicData[id], ...relicWrappers[id] })),
        situation,
      ),
    [relicData, relicWrappers, selectedIds, situation],
  );
}
