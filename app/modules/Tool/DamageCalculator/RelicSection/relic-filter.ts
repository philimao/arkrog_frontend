import type { RelicWrapper } from "~/types/gameData";

/** 主题专属的筛选，排在常规的前面 */
const TOPIC_TAGS: Record<string, string[]> = { rogue_4: ["美愿"], rogue_5: ["伺烛", "化境"] };
const TAGS = ["结局", "攻速", "攻击", "防御", "生命", "技力", "再部署", "收藏", "物理", "法术", "真实", "元素", "异常", "召唤", "闪避"];
/** 这个主题有哪些标签 */
export const tagsOf = (topic: string): string[] => [...(TOPIC_TAGS[topic] ?? []), ...TAGS];

/** 光看标签的字找不准的。别的看名字、说明里有没有这几个字 */
const MATCHERS: Record<string, (relic: RelicWrapper) => boolean> = {
  结局: ({ id }) => id.includes("final"),
  攻速: ({ usage }) => usage.includes("攻击速度"),
  美愿: ({ name }) => ["国王", "诸王", "之手", "金酒之杯", "投币玩具"].some((word) => name.includes(word)),
  伺烛: ({ usage }) => usage.includes("伺烛"),
  化境: ({ usage }) => usage.includes("化境"),
};
const hasTag = (relic: RelicWrapper, tag: string) => (MATCHERS[tag] ? MATCHERS[tag](relic) : relic.name.includes(tag) || relic.usage.includes(tag));

export const RARITIES: [rarity: string, name: string][] = [
  ["SUPER_RARE", "超稀有"],
  ["RARE", "稀有"],
  ["NORMAL", "普通"],
];

export interface RelicFilter {
  query: string;
  /** 几个标签满足一个就行，空的不限制 */
  tags: string[];
  /** 空的不限制 */
  rarity: string;
  /** 不能选的（和伤害无关的）不列 */
  hideUseless: boolean;
  /** 只看能调数值的、有触发条件的 */
  only: "" | "layer" | "condition";
}
export const NO_FILTER: RelicFilter = { query: "", tags: [], rarity: "", hideUseless: false, only: "" };

/** 说明随难度变的藏品，解包里每一档各是一件（`_a`、`_b`、`_c`），只列现在这个难度的 */
function isOfDifficulty(id: string, wrappers: Record<string, RelicWrapper>, difficulty: number): boolean {
  if (!wrappers[`${id}_a`] && !wrappers[id.replace(/_[a-z0-9]+$/, "_a")]) return true;
  if (difficulty >= 9) return id.endsWith("_c");
  if (difficulty >= 6) return id.endsWith("_b");
  if (difficulty >= 3) return id.endsWith("_a");
  return !/_[abc]$/.test(id);
}

/** 藏品库里列哪些，不能选的排在后面。`topic` 用不了的标签不算数；`hasCondition` 是有没有触发条件 */
export function findRelics(
  wrappers: Record<string, RelicWrapper>,
  { query, tags, rarity, hideUseless, only }: RelicFilter,
  { topic, difficulty, hasCondition }: { topic: string; difficulty: number; hasCondition: (id: string) => boolean },
): RelicWrapper[] {
  const word = query.trim().toLowerCase();
  const usable = tags.filter((tag) => tagsOf(topic).includes(tag));
  const found = Object.values(wrappers).filter(
    (relic) =>
      isOfDifficulty(relic.id, wrappers, difficulty) &&
      (!rarity || relic.rarity === rarity) &&
      [relic.name, relic.pinyin, relic.initials, relic.usage].some((text) => text?.toLowerCase().includes(word)) &&
      (usable.length === 0 || usable.some((tag) => hasTag(relic, tag))) &&
      !(hideUseless && relic.disabled) &&
      (only === "" || (!relic.disabled && (only === "layer" ? relic.hasLayer : hasCondition(relic.id)))),
  );
  return [...found.filter(({ disabled }) => !disabled), ...found.filter(({ disabled }) => disabled)];
}
