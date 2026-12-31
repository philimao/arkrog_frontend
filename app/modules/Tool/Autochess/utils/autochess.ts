import { createElement, type ReactNode } from "react";
import type { AutochessBond, AutochessOperator } from "~/types/autochess";

/** 核心盟约 ID 列表 */
export const CORE_BOND_IDS = [
  "yanShip",
  "sargonShip",
  "victoriaShip",
  "kjeragShip",
  "lateranoShip",
  "egirShip",
  "siracusaShip",
  "kazimierzShip",
] as const;

/** 盟约描述中 <@namespace.tag> 到 Tailwind 类名的映射 */
const BOND_DESC_TAG_CLASSES: Record<string, string> = {
  "autochess.gray": "text-light-mid-gray",
  "autochess.dgreen": "text-emerald-400",
  "ba.vup": "text-ak-red",
  "ba.vdown": "text-ak-blue",
  "ba.acrem": "text-light-mid-gray",
};

/** 将字符串中的换行符（含字面量 \n）转为 React 节点（文本 + <br />） */
function pushWithLineBreaks(
  str: string,
  result: ReactNode[],
  keyPrefix: string,
): void {
  const normalized = str.replace(/\\n/g, "\n");
  const parts = normalized.split("\n");
  parts.forEach((part, i) => {
    if (i > 0)
      result.push(createElement("br", { key: `${keyPrefix}-br-${i}` }));
    if (part) result.push(part);
  });
}

/**
 * 解析卫戍协议富文本描述（盟约、机变决策等）中的 <@namespace.tag>content</> 为 React 节点。
 * 支持字面量 \\n 和实际换行符，均会渲染为换行。
 */
export function parseAutochessDesc(text: string): ReactNode[] {
  if (!text) return [];
  const result: ReactNode[] = [];
  let remaining = text.replace(/\\n/g, "\n");
  const tagRe = /<@([^>]+)>/;

  while (remaining.length > 0) {
    const openMatch = remaining.match(tagRe);
    if (!openMatch) {
      pushWithLineBreaks(remaining, result, "tail");
      break;
    }
    const openIndex = remaining.indexOf(openMatch[0]);
    const beforeTag = remaining.slice(0, openIndex);
    if (beforeTag)
      pushWithLineBreaks(beforeTag, result, `pre-${result.length}`);

    const tagName = openMatch[1];
    const afterOpen = remaining.slice(openIndex + openMatch[0].length);
    const closeIndex = afterOpen.indexOf("</>");
    if (closeIndex === -1) {
      pushWithLineBreaks(remaining.slice(openIndex), result, "unclosed");
      break;
    }
    const content = afterOpen.slice(0, closeIndex);
    remaining = afterOpen.slice(closeIndex + 3);

    const className = BOND_DESC_TAG_CLASSES[tagName] ?? "text-light-mid-gray";
    const contentWithBreaks = content
      .split("\n")
      .flatMap((part, i) =>
        i > 0 ? [createElement("br", { key: `cbr-${i}` }), part] : [part],
      );
    result.push(
      createElement(
        "span",
        { key: `${tagName}-${result.length}`, className },
        ...contentWithBreaks,
      ),
    );
  }
  return result;
}

/**
 * 统计已选干员在每个盟约上的层数。
 * 同一干员不会重复计入（通过上层 BP 池去重保证）。
 */
export function countBondStacks(operators: AutochessOperator[]) {
  const counter: Record<string, number> = {};
  operators.forEach((operator) => {
    operator.bondIds.forEach((bondId) => {
      counter[bondId] = (counter[bondId] || 0) + 1;
    });
  });
  return counter;
}

export function getBondActiveMethodLabel(
  bond: Pick<AutochessBond, "isActiveInDeck" | "activeCondition">,
) {
  if (bond.activeCondition === "BOARD_AND_DECK") return "在场或整备区";
  if (bond.activeCondition === "BOARD_ALL_CHESS") return "在场精锐";
  return bond.isActiveInDeck ? "编队生效" : "在场生效";
}

export function isCoreBond(bondId: string) {
  return (CORE_BOND_IDS as readonly string[]).includes(bondId);
}

export function splitBondsByCore(bonds: AutochessBond[]) {
  const selectable = bonds.filter((bond) => !bond.hideOperatorList);
  const core = (bond: AutochessBond) => bond.isCore ?? isCoreBond(bond.bondId);
  return {
    core: selectable.filter(core),
    extra: selectable.filter((bond) => !core(bond)),
  };
}

export function getAvailableOperatorCountByBond(
  bondId: string,
  operatorsByBond: Record<string, AutochessOperator[]>,
  banOperatorIds: string[],
) {
  const all = operatorsByBond[bondId] || [];
  if (!all.length) return 0;
  const bannedSet = new Set(banOperatorIds);
  return all.filter((operator) => !bannedSet.has(operator.chessId)).length;
}

export function isBondActive(bond: AutochessBond, count: number) {
  return (
    count >= bond.activeCount &&
    (bond.maxActiveCount == null || count <= bond.maxActiveCount)
  );
}

/** 旧赛季所有盟约均缺席才禁用。规程中任一核心缺席或所有附加缺席即禁用。 */
export function getExcludedOperators(
  operators: AutochessOperator[],
  bonds: AutochessBond[],
  absent: string[],
  versioned: boolean,
) {
  const excluded = new Set(absent);
  const { core, extra } = splitBondsByCore(bonds);
  const coreIds = new Set(core.map((b) => b.bondId));
  const extraIds = new Set(extra.map((b) => b.bondId));
  return operators.filter(({ bondIds }) => {
    if (!versioned)
      return bondIds.length > 0 && bondIds.every((id) => excluded.has(id));
    if (bondIds.some((id) => coreIds.has(id) && excluded.has(id))) return true;
    const extras = bondIds.filter((id) => extraIds.has(id));
    return extras.length > 0 && extras.every((id) => excluded.has(id));
  });
}

/** 只根据本局可用干员和各盟约首档人数推导，不计转职、精锐或其他局内效果。 */
export function getBondCandidates(
  bonds: AutochessBond[],
  operatorsByBond: Record<string, AutochessOperator[]>,
  picked: AutochessOperator[],
  banned: string[],
) {
  const counts = countBondStacks(picked);
  const unavailable = new Set([...picked.map((op) => op.chessId), ...banned]);
  return bonds.flatMap((bond) => {
    const count = counts[bond.bondId] ?? 0;
    if (!count || bond.hideOperatorList) return [];
    const candidates = (operatorsByBond[bond.bondId] ?? []).filter(
      (op) => !unavailable.has(op.chessId),
    );
    if (bond.maxActiveCount != null && count > bond.maxActiveCount) {
      return [
        { bond, count, candidates: [], reason: "超出人数上限，需减少在场干员" },
      ];
    }
    const missing = bond.activeCount - count;
    if (missing <= 0) return [];
    if (candidates.length < missing) {
      return [{ bond, count, candidates: [], reason: "可用干员不足" }];
    }
    return missing === 1 ? [{ bond, count, candidates, reason: "" }] : [];
  });
}
