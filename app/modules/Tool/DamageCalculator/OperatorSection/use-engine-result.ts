import { useDamageCalculatorStore } from "~/stores/damageCalculatorStore";
import { RUN_DEBOUNCE_MS } from "../engine-client/client";
import type { EnginePublicResult } from "../engine-api/types";
import { useLasting } from "./use-lasting";

/** 从输入变化算起，等了这么久（毫秒）才显示「计算中」：防抖的时间，加上请求 200 毫秒 */
const COMPUTING_HINT_MS = RUN_DEBOUNCE_MS + 200;
/** 还没有结果可摆时，等了这么久（毫秒）才显示「计算中」。很快就好的不显示，免得闪一下 */
export const WAITING_HINT_MS = 300;
/** 面板表里最多占位这么久（毫秒）。引擎一直不答的时候，先摆公式的数，总比空着强 */
export const PLACEHOLDER_MS = 2000;

/**
 * 现在该显示引擎的哪一次结果。「伤害结果」和干员区的面板表共用，两处的数才不会对不上。
 * 计算中先留着上一次的，免得数字跳一下。上一次是别的技能的：有数的等得久了才收起来；没有数的马上收，不能拿它的原因说这个技能
 */
export function useEngineResult(): { result: EnginePublicResult | null; computing: boolean; slow: boolean } {
  const { status, result } = useDamageCalculatorStore((state) => state.engineState);
  const skillKey = useDamageCalculatorStore((state) => state.charInput?.skillKey);
  const computing = status === "computing";
  /** 算得比较久，要让人看出来 */
  const slow = useLasting(computing, COMPUTING_HINT_MS);
  const own = result?.skillId === skillKey;
  const shown = status === "ok" || (computing && (own || (!slow && !!result?.summary?.steady)));
  return { result: shown ? result : null, computing, slow };
}

/**
 * 面板表里用引擎的那四项。`phase` 是没开技能时的，还是刚开技能时的。
 *
 * - `panel`：引擎给**当前这个技能**算的，游戏里显示的数。换了干员、换了技能，留着的上一次结果就不算数，不能把上一名干员的攻击力摆出来
 * - `pending`：还没有，正在算，表里先占着位。不先摆公式的数，免得数字跳一下
 * - 都没有：引擎给不出来，或者等得太久，用公式的。重新计算时照上一次的结果或原因判断，免得每改一次输入就来回换
 *
 * 旧版本的后端没有 `shown`，当成给不出来。不能拿它的 `panel` 代替：那是算伤害用的，带条件的加成也在里面
 */
export function useEnginePanel(phase: "base" | "skill") {
  const { status, error } = useDamageCalculatorStore((state) => state.engineState);
  const skillKey = useDamageCalculatorStore((state) => state.charInput?.skillKey);
  const { result, slow } = useEngineResult();
  const own = result?.skillId === skillKey ? result : null;
  const coming = !own && !error && (status === "waiting" || status === "computing" || status === "ok");
  const tooLong = useLasting(coming, PLACEHOLDER_MS);
  return {
    panel: own?.shown?.[phase],
    pending: coming && !tooLong,
    /** 重新计算等得久了，留着的数要变淡 */
    stale: slow,
  };
}
