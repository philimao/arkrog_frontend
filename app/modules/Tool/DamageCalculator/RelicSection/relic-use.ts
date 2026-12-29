import { calculatorStorage, createBaseState } from "~/stores/damageCalculator/localStorage";

/** 一件藏品用过几次、最近一次是什么时候 */
export interface RelicUse {
  count: number;
  at: number;
}

/**
 * 记下这一趟藏品库里新带上的，每件一次。`before`、`after` 是进去、出来时选中的：
 * 试了又取消的、原来就有的都不算。给手机上的「常用」排先后用
 */
export function noteRelicUse(before: string[], after: string[], now = Date.now()) {
  const added = after.filter((id) => !before.includes(id));
  if (added.length === 0) return;
  const state = calculatorStorage.read() ?? createBaseState();
  const relicUse = { ...state.relicUse };
  for (const id of added) relicUse[id] = { count: (relicUse[id]?.count ?? 0) + 1, at: now };
  calculatorStorage.write({ ...state, relicUse });
}

/** 先由当前主题、难度和分类筛出候选，再按个人次数和最近使用时间排序。 */
export function frequentRelics<T extends { id: string }>(items: T[], use: Record<string, RelicUse> = {}): T[] {
  return items.filter((item) => use[item.id]?.count > 0).sort((a, b) => use[b.id].count - use[a.id].count || use[b.id].at - use[a.id].at);
}
