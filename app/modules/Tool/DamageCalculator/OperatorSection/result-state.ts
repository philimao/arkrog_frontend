import type { EngineState } from "~/stores/damageCalculator/calcTypes";
import type { ResultView } from "./result-view";

/**
 * 伤害结果现在是什么情况：
 * - `ready`：有数。`formula` 是公式估算的
 * - `pending`：还在算，没有能摆的数
 * - `failed`：没有算出来，能重试
 * - `outdated`：页面旧了，刷新才能再算
 * - `unsupported`：算不了。`noDamage` 是这个技能本来就没有伤害
 */
export type ResultState =
  | { kind: "ready"; view: ResultView; formula: boolean; reason?: string }
  | { kind: "pending" }
  | { kind: "failed"; reason: string }
  | { kind: "outdated" }
  | { kind: "unsupported"; reason: string; noDamage: boolean };

interface Input {
  /** `result` 要先滤过一遍，不是当前技能的不算（`useEngineResult`） */
  engineState: EngineState;
  /** 引擎结果的视图，没有数的是 null */
  engine: ResultView | null;
  /** 公式的，没有数的是 null */
  formula: ResultView | null;
  /** 这个技能不造成伤害 */
  noDamage: boolean;
}

export function resultState({ engineState: { status, result, error }, engine, formula, noDamage }: Input): ResultState {
  /** 引擎说了算不了：公式有数就用公式的 */
  const without = (reason: string, none = false): ResultState =>
    formula ? { kind: "ready", view: formula, formula: true, reason } : { kind: "unsupported", reason, noDamage: none };

  if (status === "outdated") return { kind: "outdated" };
  if (status === "unsupported") return noDamage ? without("这个技能不造成伤害", true) : without("这个技能还没有接入");
  if (status === "error" || status === "catalogError") return { kind: "failed", reason: error ?? "这次算不出来" };
  if (!result) return { kind: "pending" };
  // 旧版本的后端没有 `reason`：它一遇到算不了的就停，最后一条就是原因
  if (result.status === "unsupported") return without((result.reason ?? result.unsupported.at(-1))?.message ?? "这次算不出来");
  if (!engine) return without(result.summary?.mode === "whole" ? "技能一直没有开出来" : "没有形成完整的技能循环");
  return { kind: "ready", view: engine, formula: false };
}
