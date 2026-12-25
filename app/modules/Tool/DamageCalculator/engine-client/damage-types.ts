/** 引擎结果里的伤害类型。以后可能多出这里不认识的，照样要显示 */
const LABELS: Record<string, string> = { phy: "物理", mag: "法术", pure: "真实", element: "元素" };

/** 伤害类型的名字，不认识的用键名 */
export const damageTypeLabel = (type: string): string => (Object.hasOwn(LABELS, type) ? LABELS[type] : type);

/** 有伤害的类型：认识的按固定的顺序在前，不认识的在后 */
export function damageTypesOf(byType: Record<string, number>): string[] {
  const known = Object.keys(LABELS);
  return [...known, ...Object.keys(byType).filter((type) => !known.includes(type))].filter((type) => byType[type] > 0);
}
