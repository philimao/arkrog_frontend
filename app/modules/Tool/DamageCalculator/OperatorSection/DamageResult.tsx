import { useMemo, type ReactNode } from "react";
import { styled } from "styled-components";
import { Collapse } from "~/components/ui/Collapse";
import { focusRing } from "~/components/ui/focus-ring";
import { HelpTip } from "~/components/ui/HelpTip";
import { PHONE } from "~/components/ui/media";
import { Tag } from "~/components/ui/Tag";
import { StyledTitle } from "~/modules/Tool/components/Shared";
import type { EngineState } from "~/stores/damageCalculator/calcTypes";
import { useDamageCalculatorStore } from "~/stores/damageCalculatorStore";
import { resolveScenario, scenarioOptionsOf } from "../engine-client/scenario";
import { engineHasNoNumbers } from "./formula-fallback";
import { engineView, formulaView, PENDING_VIEW } from "./result-view";
import { ResultDetail } from "./ResultDetail";
import { Assumptions, UncountedList, UncountedNames } from "./ResultNotes";
import { ResultSimple } from "./ResultSimple";
import { useEngineResult, WAITING_HINT_MS } from "./use-engine-result";
import { useLasting } from "./use-lasting";

/**
 * 伤害结果，简洁、详细两版。主要的数是逐帧引擎的；引擎给不出数、公式有数时直接摆公式的，标上「公式估算」。
 * 结果怎么换成一行一行的数见 `result-view.ts`，这里只管现在该摆什么。
 */

const StyledPanel = styled.div`
  margin-bottom: 1rem;
  padding: 1rem;
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
  background: var(--black-gray-70);
  ${PHONE} {
    padding: 0.5rem;
  }
`;

/** 重新计算等得久了，上一次的数变淡 */
const StyledBody = styled.div<{ $dimmed: boolean; $loose: boolean }>`
  display: flex;
  flex-direction: column;
  gap: ${({ $loose }) => ($loose ? "1rem" : "0.5rem")};
  opacity: ${({ $dimmed }) => ($dimmed ? 0.4 : 1)};
  transition: opacity 0.15s ease;
  /* 里面的几块没有内容时自己不出现，剩下空的也不占位置 */
  &:empty {
    display: none;
  }
  ${PHONE} {
    gap: 0.5rem;
  }
  @media (prefers-reduced-motion: reduce) {
    transition: none;
  }
`;

const StyledExtras = styled.div`
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
  &:empty {
    display: none;
  }
`;

const StyledMessage = styled.div`
  min-height: 4rem;
  padding: 0.75rem 1rem;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 0.5rem 1rem;
  background: var(--black-gray);
  font-size: 0.875rem;
  & > button {
    height: 2.5rem;
    padding: 0 1rem;
    background: var(--ak-blue);
    color: black;
    font-size: 1rem;
    font-weight: 700;
    cursor: pointer;
    &:hover {
      opacity: 0.9;
    }
    ${focusRing("2px")}
  }
`;

/** 引擎这次为什么没有数。`action` 是用户能做的 */
interface Problem {
  text: string;
  action?: "retry" | "reload";
}

function problemOf({ status, result, error }: EngineState, noDamage: boolean): Problem | null {
  if (status === "outdated") return { text: "页面有新版本", action: "reload" };
  if (status === "unsupported") return { text: noDamage ? "这个技能不造成伤害" : "这个技能还没有接入" };
  if (error !== null) return { text: error, action: "retry" };
  if (!result) return null;
  // 旧版本的后端没有 `reason`：它一遇到算不了的就停，最后一条就是原因
  if (result.status === "unsupported") return { text: (result.reason ?? result.unsupported.at(-1))?.message ?? "这次算不出来" };
  if (!result.summary?.steady) return { text: result.summary?.mode === "whole" ? "技能一直没有开出来" : "没有形成完整的技能循环" };
  return null;
}

const MODES = ["简洁", "详细"];

export function DamageResult() {
  // 计算中先留着上一次的数，等得久了变淡；上一次是别的技能的，等得久了就收起来
  const { result, computing, slow } = useEngineResult();
  /** 说的都是该显示的那一次，收起来的不算：不能拿上一个技能的「答不支持」去摆这个技能的公式估算 */
  const engineState = { ...useDamageCalculatorStore((state) => state.engineState), result };
  const calcOutput = useDamageCalculatorStore((state) => state.calcOutput);
  const catalog = useDamageCalculatorStore((state) => state.engineCatalog);
  const picked = useDamageCalculatorStore((state) => state.engineScenario);
  const skillKey = useDamageCalculatorStore((state) => state.charInput?.skillKey);
  const position = useDamageCalculatorStore((state) => state.charData?.position);
  const detail = useDamageCalculatorStore((state) => state.resultView === "detail");
  const setResultView = useDamageCalculatorStore((state) => state.setResultView);
  const setEngineState = useDamageCalculatorStore((state) => state.setEngineState);
  const setEngineScenario = useDamageCalculatorStore((state) => state.setEngineScenario);

  const engine = useMemo(() => result && engineView(result), [result]);
  const formula = useMemo(() => formulaView(calcOutput), [calcOutput]);
  /** 引擎给不出数，拿公式的顶上。公式也没有数时是 null */
  const fallback = engineHasNoNumbers(engineState) ? formula : null;
  const problem = problemOf(engineState, !!skillKey && !!catalog?.noDamageSkills[skillKey]);
  const pending = !engine && !fallback && !problem;
  const waited = useLasting(pending, WAITING_HINT_MS);
  const view = engine ?? fallback ?? (pending ? PENDING_VIEW : null);

  // 公式只算一个敌人，选了几个的要标明。引擎给不出数时结果里看不出选了几个，只好读选项，页面认识的选项只有这一个
  const { enemyCount } = resolveScenario(scenarioOptionsOf(catalog, skillKey), picked, position);
  const oneEnemy = (engine ? engine.enemyCount : Number(enemyCount)) > 1 && <Tag>1 个敌人</Tag>;

  const retry = () => {
    // 清单已经有了的，换一份一样的场景选项，就会再算一次
    if (catalog) setEngineScenario({ ...picked });
    else setEngineState({ status: "waiting", result: null, error: null });
  };
  /** 有事可做的（重试、刷新）放在最上面；别的原因，公式顶上了就收进问号里 */
  const message: ReactNode = problem && (problem.action || !fallback) && (
    <StyledMessage role="status">
      {problem.text}
      {problem.action === "retry" && (
        <button type="button" onClick={retry}>
          重试
        </button>
      )}
      {problem.action === "reload" && (
        <button type="button" onClick={() => location.reload()}>
          刷新
        </button>
      )}
    </StyledMessage>
  );
  const note = (
    <>
      {view?.mode && <Tag tone={view.mode.tone}>{view.mode.text}</Tag>}
      {fallback && (
        <>
          <Tag tone="warning">公式估算</Tag>
          {oneEnemy}
          {problem && !problem.action && <HelpTip text={problem.text} />}
        </>
      )}
    </>
  );
  /** 引擎算了的才有「未计入」和假设 */
  const facts = result?.status === "ok" && !fallback ? result : null;
  const showsFormula = detail && !!formula && !fallback;

  return (
    <section aria-label="伤害结果">
      <StyledTitle modes={MODES} activeMode={detail ? "详细" : "简洁"} setActiveMode={(mode) => setResultView(mode === "详细" ? "detail" : "simple")}>
        伤害结果
        <Tag>内测</Tag>
        {(slow || waited) && <Tag role="status">计算中</Tag>}
      </StyledTitle>
      <StyledPanel aria-busy={computing || pending}>
        {message}
        {(view || facts || showsFormula) && (
          <StyledBody $dimmed={slow && !pending} $loose={detail}>
            {view && (detail ? <ResultDetail view={view} note={note} /> : <ResultSimple view={view} note={note} />)}
            {!detail && facts && <UncountedNames notices={facts.unsupported} />}
            {detail && (
              <StyledExtras>
                {facts && <UncountedList notices={facts.unsupported} />}
                {facts && <Assumptions result={facts} />}
                {showsFormula && (
                  <Collapse title={<>公式估算{oneEnemy}</>}>
                    <ResultDetail view={formula} />
                  </Collapse>
                )}
              </StyledExtras>
            )}
          </StyledBody>
        )}
      </StyledPanel>
    </section>
  );
}
