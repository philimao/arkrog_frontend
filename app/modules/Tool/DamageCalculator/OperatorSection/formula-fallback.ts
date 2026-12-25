import type { EngineState } from "~/stores/damageCalculator/calcTypes";

/** 引擎这次确定给不出伤害数字，公式有数的话就用公式的。还在等清单、第一次在算的，不算「给不出」 */
export function engineHasNoNumbers({ status, result, error }: EngineState): boolean {
  switch (status) {
    case "unsupported":
    case "catalogError":
    case "error":
    case "outdated":
      return true;
    case "waiting":
      return false;
    // 重新计算时留着上一次的结果或原因，照上一次的判断，免得每改一次输入就来回换
    case "computing":
    case "ok":
      return error !== null || (result !== null && !result.summary?.steady);
  }
}
