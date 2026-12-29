import type { RelicDataExt, RelicWrapper } from "~/types/gameData";
import { filterRelics, type EffectContext } from "../engine-client/adapter/effects";
import type { EngineNotice } from "../engine-api/types";
import { trimReason } from "../OperatorSection/result-notices";
import { getRelicNotes } from "./notes";

type Relic = RelicDataExt & RelicWrapper;

/**
 * 一件藏品算没算进结果：用户停用了的、整件没有算的、只算了一部分的。三种只占一种，先看停用。
 * 说的是算不算得了，不是有没有加成：指标没有变化不等于没有计入
 */
export interface RelicStatus {
  state: "paused" | "excluded" | "partial";
  /** 哪几样没有算、为什么。说不出来的是空的 */
  reasons: string[];
}

export const RELIC_STATE_LABEL: Record<RelicStatus["state"], string> = { partial: "部分计入", excluded: "未计入", paused: "已停用" };

/** 后端报上来的一条：`id` 是藏品名 */
type Reported = Pick<EngineNotice, "scope" | "id" | "message">;
/** 适配层给整件没有算的写的话（`engine-client/adapter/effects.ts` 的 `filterRelics`） */
const WHOLE = "整件的效果没有算进结果";

const statusOf = (excluded: boolean, reasons: string[]): RelicStatus => ({ state: excluded ? "excluded" : "partial", reasons: [...new Set(reasons.filter(Boolean))] });

/** 没有选的那些：只看它自己登记了什么 */
export function relicStatus(relic: Relic): RelicStatus | undefined {
  const notes = getRelicNotes(relic);
  return notes.length > 0 ? statusOf(notes.includes(""), notes) : undefined;
}

/**
 * 选中的藏品，id → 状态，正常的不在里面。`selected` 是全部选中的，`settled` 是其中生效的、勾选项已经定好的。
 * 还没选干员时 `context` 不给，只看它自己登记的。`reported` 是这次结果里说没有算的，页面上自己查不出来的以它为准
 */
export function selectedRelicStatuses(selected: Relic[], settled: Relic[], context?: Omit<EffectContext, "relics">, reported: Reported[] = []): Map<string, RelicStatus> {
  const result = new Map<string, RelicStatus>();
  for (const relic of selected) {
    if (!relic.userActive) {
      result.set(relic.id, { state: "paused", reasons: [] });
      continue;
    }
    const own = relicStatus(relic);
    const now = settled.find(({ id }) => id === relic.id);
    // 按现在的干员、敌人再看一遍：同一件给别的干员算得了，给这一名不一定
    const checked = context && now ? filterRelics("relic", [now], { ...context, relics: settled }) : undefined;
    const notices = [...(checked?.unsupported ?? []), ...reported.filter(({ scope, id }) => scope === "relic" && id === relic.name)].map(({ message }) => message);
    if (!own && notices.length === 0) continue;
    const excluded = own?.state === "excluded" || notices.includes(WHOLE) || (!!checked?.unsupported.length && checked.used.length === 0);
    // 「整件没有算」就是状态本身，不再当原因写一遍
    result.set(relic.id, statusOf(excluded, [...(own?.reasons ?? []), ...notices.filter((message) => message !== WHOLE).map(trimReason)]));
  }
  return result;
}
