import type { EngineState } from "~/stores/damageCalculator/calcTypes";
import type { CalculatorOutput } from "~/types/gameData";

/** 引擎这次确定给不出伤害数字。还在等清单、第一次在算的，不算「给不出」 */
export function engineHasNoNumbers({ status, result, error }: EngineState): boolean {
  switch (status) {
    case "unsupported":
    case "catalogError":
    case "error":
    case "outdated":
      return true;
    case "waiting":
      return false;
    // 重新计算时留着上一次的结果或原因，照上一次的判断，免得每改一次输入折叠区就开合一次
    case "computing":
    case "ok":
      return error !== null || (result !== null && !result.summary?.steady);
  }
}

/** 公式有没有给出不是 0 的数。没有实现的技能全是 0 */
export function formulaHasNumbers(output: CalculatorOutput): boolean {
  return (["attack", "skill", "cycle"] as const).some((key) =>
    [output[key].dps, output[key].total_damage].some((byType) => Object.values(byType).some((value) => Number(value) > 0)),
  );
}

/** 要不要自动展开公式的估算：引擎给不出数，而公式有数 */
export const shouldShowFormula = (engine: EngineState, output: CalculatorOutput): boolean =>
  engineHasNoNumbers(engine) && formulaHasNumbers(output);
