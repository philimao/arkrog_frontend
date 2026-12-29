import { useEffect, useMemo, useRef } from "react";
import type { EnginePublicResult } from "../engine-api/types";
import { useDamageCalculatorStore } from "~/stores/damageCalculatorStore";
import { usePhone } from "../layout/media";
import { focusMetric, type Metric } from "../scheme/metrics";
import { resultState, type ResultState } from "./result-state";
import { engineView, formulaView, type ResultView } from "./result-view";
import { useEngineResult, WAITING_HINT_MS } from "./use-engine-result";
import { useLasting } from "./use-lasting";

export interface CurrentResult {
  state: ResultState;
  /** 有数的时候才有 */
  ready: Extract<ResultState, { kind: "ready" }> | null;
  /** 旧数字留在屏幕上时，不能把它配上新配置拿去复制或锁定。 */
  settled: boolean;
  metric: Metric["key"];
  /** 该写「计算中」了 */
  computing: boolean;
  /** 后端给的那一份。未计入、计算假设从这里取 */
  result: EnginePublicResult | null;
  /** 公式算的，没有数的是 null */
  formula: ResultView | null;
  /** 照现在摆的再算一次 */
  retry: () => void;
}

/** 现在这一套算成什么样了。结果栏、藏品库顶部共用，两处才不会对不上 */
export function useCurrentResult(): CurrentResult {
  // 重新计算时先留着上一次的数，等得久了换成「—」；上一次是别的技能的，等得久了就收起来
  const { result, slow } = useEngineResult();
  /** 说的都是该显示的那一次，收起来的不算：不能拿上一个技能的「算不了」去摆这个技能的公式估算 */
  const engineState = { ...useDamageCalculatorStore((state) => state.engineState), result };
  const calcOutput = useDamageCalculatorStore((state) => state.calcOutput);
  const catalog = useDamageCalculatorStore((state) => state.engineCatalog);
  const skillKey = useDamageCalculatorStore((state) => state.charInput?.skillKey);

  const phone = usePhone();
  const preferred = useDamageCalculatorStore((s) => s.preferredMetric);
  const engine = useMemo(() => result && engineView(result), [result]);
  const formula = useMemo(() => formulaView(calcOutput), [calcOutput]);
  const state: ResultState = slow ? { kind: "pending" } : resultState({ engineState, engine, formula, noDamage: !!skillKey && !!catalog?.noDamageSkills[skillKey] });
  // 点了「重试」的马上说在算，别的等一小会儿，免得闪一下
  const waited = useLasting(state.kind === "pending", WAITING_HINT_MS);

  // 缺值期间沿用刚才的口径，切换技能后以新结果可用的指标为准。
  const lastMetric = useRef<Metric["key"]>("main");
  const metric = state.kind === "ready" ? focusMetric(state.view, preferred) : lastMetric.current;
  useEffect(() => {
    lastMetric.current = metric;
  }, [metric]);

  const retry = () => {
    const { engineCatalog, engineScenario, setEngineScenario, setEngineState } = useDamageCalculatorStore.getState();
    // 清单已经有了的，换一份一样的输出条件，就会再算一次
    if (engineCatalog) setEngineScenario({ ...engineScenario });
    else setEngineState({ status: "waiting", result: null, error: null });
  };
  return {
    state,
    ready: state.kind === "ready" ? state : null,
    metric: phone ? metric : "main",
    settled: state.kind === "ready" && engineState.status !== "computing",
    computing: state.kind === "pending" && (slow || waited || engineState.error !== null),
    result,
    formula,
    retry,
  };
}
