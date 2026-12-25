import { useEffect, useState } from "react";
import { useDamageCalculatorStore } from "~/stores/damageCalculatorStore";
import { RUN_DEBOUNCE_MS } from "../engine-client/client";
import type { EnginePublicResult } from "../engine-api/types";

/** 从输入变化算起，等了这么久（毫秒）才显示「计算中」：防抖的时间，加上请求 200 毫秒 */
const COMPUTING_HINT_MS = RUN_DEBOUNCE_MS + 200;

/** `active` 连续为真超过 `ms` 毫秒才返回 true */
export function useLasting(active: boolean, ms: number): boolean {
  const [lasted, setLasted] = useState(false);
  useEffect(() => {
    if (!active) return;
    const timer = setTimeout(() => setLasted(true), ms);
    return () => {
      clearTimeout(timer);
      setLasted(false);
    };
  }, [active, ms]);
  return active && lasted;
}

/**
 * 现在该显示引擎的哪一次结果。「伤害结果」和干员区的「技能面板」共用，两处的数才不会对不上。
 * 计算中先留着上一次的；上一次是别的技能的，等得久了就收起来
 */
export function useEngineResult(): { result: EnginePublicResult | null; computing: boolean; slow: boolean } {
  const { status, result } = useDamageCalculatorStore((state) => state.engineState);
  const skillKey = useDamageCalculatorStore((state) => state.charInput?.skillKey);
  const computing = status === "computing";
  /** 算得比较久，要让人看出来 */
  const slow = useLasting(computing, COMPUTING_HINT_MS);
  const shown = status === "ok" || (computing && !(slow && result?.skillId !== skillKey));
  return { result: shown ? result : null, computing, slow };
}

/** 引擎的数：两位小数，整数不带小数 */
export const formatEngineNumber = (value: number) => {
  const rounded = Math.round(value * 100) / 100;
  return Number.isInteger(rounded) ? rounded.toString() : rounded.toFixed(2);
};
