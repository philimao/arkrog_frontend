import type { ITopicSpecItem } from "../TopicSpecSelector";
import { getTopicConfig, type TopicMechanicGroup, type TopicMechanicItem } from "../../topics";

/**
 * 通用主题机制面板用到的纯函数：把配置条目变成「主题加成」项，以及选中 / 取消 / 按难度清理。
 * 不依赖 React，便于单测。
 */

/** 配置条目 → 主题加成项（结构模拟藏品，交给 `CalculatorHelper.analyzeTopicSpec`） */
export function toTopicSpecItem(item: TopicMechanicItem): ITopicSpecItem {
  // 底栏节点的悬停提示里没有地方再摆一个问号，和数值一起接在说明后面
  const extra = [item.note, item.hint].filter(Boolean).join("，");
  return {
    id: item.id,
    name: item.name,
    description: extra ? `${item.description}（${extra}）` : item.description,
    usage: item.description,
    uncounted: item.uncounted,
    userActive: true,
    buffs: item.buffs,
    layer: 1,
    // 没有图标：底栏的节点直接显示名称
    url: "#",
    invert: 0,
    rows: 2,
  };
}

/** 条目在当前难度下是否会出现 */
export function isMechanicAvailable(item: TopicMechanicItem, difficulty: number): boolean {
  return item.minDifficulty === undefined || difficulty >= item.minDifficulty;
}

/** 这一组选了几个 */
export const countSelected = (selected: ITopicSpecItem[], group: TopicMechanicGroup): number =>
  group.items.filter((item) => selected.some(({ id }) => id === item.id)).length;

/** 点击条目：已选则取消；未选则加入，组内超过上限时挤掉最早选的 */
export function toggleMechanic(
  selected: ITopicSpecItem[],
  group: TopicMechanicGroup,
  item: TopicMechanicItem,
): ITopicSpecItem[] {
  if (selected.some((it) => it.id === item.id)) return selected.filter((it) => it.id !== item.id);
  const groupIds = new Set(group.items.map((it) => it.id));
  const inGroup = selected.filter((it) => groupIds.has(it.id));
  const overflow = group.max ? Math.max(0, inGroup.length + 1 - group.max) : 0;
  const dropped = new Set(inGroup.slice(0, overflow).map((it) => it.id));
  return [...selected.filter((it) => !dropped.has(it.id)), toTopicSpecItem(item)];
}

/** 去掉不属于当前主题、或当前难度下不会出现的已选条目 */
export function pruneMechanics(selected: ITopicSpecItem[], topic: string, difficulty: number): ITopicSpecItem[] {
  const items = (getTopicConfig(topic)?.mechanics ?? []).flatMap((group) => group.items);
  const kept = selected.filter((it) => {
    const item = items.find((candidate) => candidate.id === it.id);
    return !!item && isMechanicAvailable(item, difficulty);
  });
  // 没有变化时返回原数组，避免无谓的重算
  return kept.length === selected.length ? selected : kept;
}
