/** 引擎结果里的伤害类型：名字、方块里的那个字、颜色。以后可能多出这里不认识的，照样要显示 */
const TYPES: Record<string, { label: string; mark: string; color: string }> = {
  phy: { label: "物理", mark: "物", color: "var(--ak-red)" },
  mag: { label: "法术", mark: "法", color: "var(--ak-purple)" },
  pure: { label: "真实", mark: "真", color: "var(--damage-true)" },
  element: { label: "元素", mark: "元", color: "var(--damage-element)" },
};

/** 一种伤害类型怎么显示。不认识的用键名，方块里放第一个字符 */
export const damageTypeStyle = (type: string): { label: string; mark: string; color: string } =>
  Object.hasOwn(TYPES, type) ? TYPES[type] : { label: type, mark: type.slice(0, 1), color: "var(--light-mid-gray)" };

/** 有伤害的类型：认识的按固定的顺序在前，不认识的在后 */
export function damageTypesOf(byType: Record<string, number>): string[] {
  const known = Object.keys(TYPES);
  return [...known, ...Object.keys(byType).filter((type) => !known.includes(type))].filter((type) => byType[type] > 0);
}
