import type { RelicBuff, RelicDataExt, RelicWrapper } from "~/types/gameData";
import { applyAnyRelics } from "../calculator/debug/print-relics-info";
import type { ExpressionGroupNode } from "../calculator/ast";
import { getRelicCondition } from "./conditions";
import { givesInitialSp } from "./initial-sp";

/** 国王套的标记。诸王的冠冕数的就是带它的藏品，满 3 件换第二档 */
export const KING_SUIT_MARK = "rogue_2_relic_mark[king_suit]";

/** 魔王套的标记，魔王的祭器数的是它 */
export const LORD_OF_FIENDS_SUIT_MARK = "rogue_4_relic_mark[LordOfFiends_suit]";

export const isKingSuitRelic = (relic: { buffs: RelicBuff[] }): boolean =>
  relic.buffs.some((buff) => buff.blackboard.some((bb) => bb.key === "key" && bb.valueStr === KING_SUIT_MARK));

/** 不写乘区、由干员脚本按名字读取的藏品 */
const RELICS_READ_BY_CHAR_IMPL = ["烟花之手"];

/** 黑流树海 DLC1 的这几件不论有没有数值都可选（谒日之祈会切换关卡） */
const ALWAYS_SELECTABLE = /^rogue_6_relic_(?:cargo_(?:1[5-9]|2[0-2])|final_(?:[7-9]|10))$/;

/**
 * 一个主题里要置灰的藏品 id：选了也不会改变任何结果的。
 *
 * 能选的有五种：往乘区里写了数的；国王套；带勾选项的；改初始技力的；上面两张例外名单里的。
 * 只有一条效果、又被 `disallowedValueStrs` 停掉的藏品，`applyAnyRelics` 不会替它写数，所以会置灰。
 */
export function getDisabledRelicIds(
  relics: (RelicDataExt & RelicWrapper)[],
  anyRelicContext = applyAnyRelics(relics),
): string[] {
  const written = new Set<string>(RELICS_READ_BY_CHAR_IMPL);
  for (const slots of Object.values(anyRelicContext) as Array<unknown[] | Record<string, ExpressionGroupNode>>) {
    if (Array.isArray(slots)) continue;
    for (const node of Object.values(slots)) node.children.forEach((child) => written.add(child.tooltip));
  }
  return relics
    .filter(
      (relic) =>
        !written.has(relic.name) &&
        !isKingSuitRelic(relic) &&
        !getRelicCondition(relic) &&
        !relic.buffs.some(givesInitialSp) &&
        !ALWAYS_SELECTABLE.test(relic.id),
    )
    .map((relic) => relic.id);
}
