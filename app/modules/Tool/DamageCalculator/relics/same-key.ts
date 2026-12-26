import type { RelicBuff, RelicWrapper } from "~/types/gameData";
import { isRelicConditionMet } from "./conditions";

/**
 * 同一个效果键同时只启用一份的。几件都触发了，启用的是数值最高的那一份，别的挂在身上但不加，等它到期才轮到。
 *
 * 现在一起带得上的只有界园的《归来》、设计师量尺、“法术杀手”。
 * 几份都算的（各种常驻加成，和 `rogue_2_attr_up_2[evade]` 这样换了键的）不用登记。
 */
const ONE_AT_A_TIME = new Set(["rogue_2_attr_up[evade]"]);

const keyOf = ({ blackboard }: RelicBuff) => blackboard.find((bb) => bb.key === "key")?.valueStr;
const strengthOf = ({ blackboard }: RelicBuff) => blackboard.find((bb) => bb.key === "atk")?.value ?? 0;

/**
 * 这一份没有启用的话，启用的是哪一件；启用的就是它、或者这个键几份都算的，返回 undefined。
 * `relics` 要给全部选中并且生效的藏品。条件没有勾选的不参加，一样高的取排在前面的
 */
export function supersededBy<T extends Partial<Pick<RelicWrapper, "conditionOn">> & { id: string; buffs: RelicBuff[] }>(
  buff: RelicBuff,
  relic: { id: string },
  relics: T[],
): T | undefined {
  const key = keyOf(buff);
  if (!key || !ONE_AT_A_TIME.has(key)) return undefined;
  let best: { relic: T; strength: number } | undefined;
  for (const other of relics) {
    const copy = other.buffs.find((each) => keyOf(each) === key);
    if (!copy || !isRelicConditionMet(copy, other)) continue;
    if (!best || strengthOf(copy) > best.strength) best = { relic: other, strength: strengthOf(copy) };
  }
  return best && best.relic.id !== relic.id ? best.relic : undefined;
}
