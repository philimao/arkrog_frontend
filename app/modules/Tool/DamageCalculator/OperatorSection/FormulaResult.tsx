import { useState } from "react";
import { styled } from "styled-components";
import { ChevronIcon } from "~/components/Icons";
import { useDamageCalculatorStore } from "~/stores/damageCalculatorStore";
import { resolveScenario, scenarioOptionsOf } from "../engine-client/scenario";
import { FormulaComparison } from "./EngineResultDisplay";
import { engineHasNoNumbers, shouldShowFormula } from "./formula-fallback";
import { ResultDisplay } from "./ResultDisplay";
import { useEngineResult } from "./use-engine-result";

const StyledFormulaResult = styled.div`
  background: var(--black-gray);
  margin-top: 0.5rem;
`;

const StyledToggle = styled.button`
  width: 100%;
  padding: 0.75rem 1rem;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.5rem;
  text-align: left;
  font-size: 0.8rem;
  color: var(--light-gray);
`;

/** 公式只算一个敌人。引擎的结果是几个合计，或者选了几个而引擎给不出数时，写明这一点 */
function useOneEnemyNote(): string | undefined {
  const summed = useEngineResult().result?.summary?.enemies?.length;
  const catalog = useDamageCalculatorStore((state) => state.engineCatalog);
  const skillKey = useDamageCalculatorStore((state) => state.charInput?.skillKey);
  const picked = useDamageCalculatorStore((state) => state.engineScenario);
  const position = useDamageCalculatorStore((state) => state.charData?.position);
  const noNumbers = useDamageCalculatorStore((state) => engineHasNoNumbers(state.engineState));
  if (summed) return `公式只算一个敌人，下面的数字不能和上面 ${summed} 个敌人合计的「伤害结果」比。`;
  // 页面不认识具体的选项，只有这一个例外：引擎没有给出数时，结果里看不出选了几个
  const { enemyCount } = resolveScenario(scenarioOptionsOf(catalog, skillKey), picked, position);
  if (noNumbers && typeof enemyCount === "number" && enemyCount > 1) return `公式只算一个敌人，下面不是 ${enemyCount} 个敌人的伤害。`;
}

/**
 * 旧的期望公式算出来的伤害，默认收起。伤害以引擎为准（ADR-0008），这里只留作对照。
 * 引擎给不出数而公式有数时自动展开。用户点过的，在这种情况改变之前照用户的。
 */
export function FormulaResult() {
  const auto = useDamageCalculatorStore((state) => shouldShowFormula(state.engineState, state.calcOutput));
  const [picked, setPicked] = useState<{ auto: boolean; open: boolean } | null>(null);
  const note = useOneEnemyNote();
  const open = picked?.auto === auto ? picked.open : auto;

  return (
    <StyledFormulaResult>
      <StyledToggle type="button" aria-expanded={open} onClick={() => setPicked({ auto, open: !open })}>
        <span>旧的公式估算（仅供对照）</span>
        <ChevronIcon width={16} height={16} className="flex-shrink-0" direction={open ? "down" : "up"} />
      </StyledToggle>
      {open && (
        <>
          {note && <div className="text-sm px-4">{note}</div>}
          <ResultDisplay />
          <FormulaComparison />
        </>
      )}
    </StyledFormulaResult>
  );
}
