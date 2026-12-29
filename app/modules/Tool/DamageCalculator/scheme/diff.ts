import type { Scheme, SchemeField, SchemeItem } from "./scheme";

/** 一条：名字、基准的、当前的。有一边没有这一项的是 null */
export type DiffRow = [label: string, before: string | null, after: string | null];
export interface ItemDiff {
  added: SchemeItem[];
  removed: SchemeItem[];
  before: number;
  after: number;
}
export interface DiffTable {
  title: string;
  rows: DiffRow[];
}
export interface SchemeDiff {
  relics: ItemDiff;
  mechanics: ItemDiff;
  /** 有变化的才有 */
  tables: DiffTable[];
  /** 敌人算完加成的属性。是跟着别的变的，不算进 `count`；木桩的是自己填的，放在 `tables` 里 */
  enemy: DiffRow[];
  /** 一共几处不同 */
  count: number;
}

function fieldRows(before: SchemeField[], after: SchemeField[]): DiffRow[] {
  const keys = [...new Set([...before, ...after].map(({ key }) => key))];
  return keys.flatMap((key): DiffRow[] => {
    const [a, b] = [before, after].map((fields) => fields.find((field) => field.key === key));
    return a?.value === b?.value ? [] : [[(b ?? a)!.label, a?.value ?? null, b?.value ?? null]];
  });
}

const itemDiff = (before: SchemeItem[], after: SchemeItem[]): ItemDiff => ({
  added: after.filter(({ id }) => !before.some((item) => item.id === id)),
  removed: before.filter(({ id }) => !after.some((item) => item.id === id)),
  before: before.length,
  after: after.length,
});

/** 两边都带着的，停用、勾选、层数变了哪些 */
function itemRows(before: SchemeItem[], after: SchemeItem[]): { states: DiffRow[]; layers: DiffRow[] } {
  const states: DiffRow[] = [];
  const layers: DiffRow[] = [];
  for (const now of after) {
    const was = before.find(({ id }) => id === now.id);
    if (!was) continue;
    if (was.active !== now.active) states.push([now.name, was.active ? "启用" : "停用", now.active ? "启用" : "停用"]);
    if (was.condition && now.condition && was.condition.on !== now.condition.on)
      states.push([`${now.name} · ${now.condition.label}`, was.condition.on ? "是" : "否", now.condition.on ? "是" : "否"]);
    if (was.layer !== now.layer) layers.push([now.name, was.layer ?? null, now.layer ?? null]);
  }
  return { states, layers };
}

/** 两套方案哪里不一样 */
export function diffSchemes(before: Scheme, after: Scheme): SchemeDiff {
  const relics = itemDiff(before.relics, after.relics);
  const mechanics = itemDiff(before.mechanics, after.mechanics);
  const [ofRelics, ofMechanics] = [itemRows(before.relics, after.relics), itemRows(before.mechanics, after.mechanics)];
  const enemy = fieldRows(before.enemy, after.enemy);
  const dummies = before.isDummy && after.isDummy;
  const tables = [
    { title: "藏品状态与触发条件", rows: ofRelics.states },
    { title: "藏品层数与数量", rows: ofRelics.layers },
    { title: "干员配置", rows: fieldRows(before.operator, after.operator) },
    { title: "输出条件", rows: fieldRows(before.output, after.output) },
    { title: "作战环境", rows: fieldRows(before.stage, after.stage) },
    { title: "木桩属性", rows: dummies ? enemy : [] },
    { title: "主题机制", rows: [...ofMechanics.states, ...ofMechanics.layers] },
    { title: "手动加成", rows: fieldRows(before.manual, after.manual) },
  ].filter(({ rows }) => rows.length > 0);
  const items = [relics, mechanics].reduce((sum, { added, removed }) => sum + added.length + removed.length, 0);
  return { relics, mechanics, tables, enemy: dummies ? [] : enemy, count: items + tables.reduce((sum, { rows }) => sum + rows.length, 0) };
}

/** 换了打的东西，两边的伤害不好直接比。说得出是哪里换了，没有换是空的 */
export function sceneChanges(before: Scheme, after: Scheme): string[] {
  const value = ({ stage }: Scheme, key: string) => stage.find((field) => field.key === key)?.value;
  const changed = (...keys: string[]) => keys.some((key) => value(before, key) !== value(after, key));
  const [from, to] = [before.brief.targets, after.brief.targets];
  return [
    ...(from !== to ? [`${from} → ${to} 目标`] : []),
    ...(changed("enemy") ? ["敌人变化"] : []),
    ...(changed("topic", "difficulty", "tech", "zone", "stage", "combat", "boss", "layer") ? ["关卡条件变化"] : []),
    ...(before.isDummy && after.isDummy && fieldRows(before.enemy, after.enemy).length > 0 ? ["木桩变化"] : []),
  ];
}
