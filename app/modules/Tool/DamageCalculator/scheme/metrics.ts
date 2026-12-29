import type { ResultView } from "../OperatorSection/result-view";

/** 拿来比的一项伤害。没有的是 null，不能当成 0 */
export interface Metric {
  key: "main" | "target" | "skillTotal";
  label: string;
  value: number | null;
}

const known = (value: number | null | undefined): number | null => (value === null || value === undefined || Number.isNaN(value) ? null : value);

/** 主要的那一段：能循环的是周期，别的是技能期或者普攻期 */
export const mainPhase = ({ phases }: ResultView) => phases[phases.length - 1];

/** 主目标的 DPS。只有一个敌人时就是合计 */
export function targetDps(view: ResultView): number | null {
  const main = mainPhase(view);
  return known(view.enemies.length > 0 ? view.enemies[0][main.key] : view.enemyCount > 1 ? null : main.dps);
}

const totalOf = (view: ResultView) => known(view.phases.find(({ key }) => key === "skill")?.total);

/** 正在看哪一个数。没有这一项时，优先回到合计；瞬发技能可能只有总伤。 */
export function focusMetric(view: ResultView, preferred: Metric["key"]): Metric["key"] {
  const rows = summaryMetrics(view, view.enemyCount);
  return rows.find(({ key, value }) => key === preferred && value !== null)?.key ?? rows.find(({ value }) => value !== null)?.key ?? "main";
}

/** 摘要、详情和试选用同一项。基准缺这一项时留空，不拿别的数来补。 */
export function focusedComparison(before: ResultView | null, after: ResultView | null, key: Metric["key"]) {
  if (key === "main") return compareMetrics(before, after)[0];
  const get = key === "target" ? targetDps : totalOf;
  return { label: key === "target" ? "主目标 DPS" : "技能期总伤", before: before && get(before), after: after && get(after) };
}

/** 两边的伤害一项一项对上。有一边还没有结果的传 null */
export function compareMetrics(before: ResultView | null, after: ResultView | null): { label: string; before: number | null; after: number | null }[] {
  const views = [before, after].flatMap((view) => view ?? []);
  const several = views.some(({ enemyCount }) => enemyCount > 1);
  const phases = [...new Set(views.map((view) => mainPhase(view).label))];
  const row = (label: string, value: (view: ResultView) => number | null) => ({
    label,
    before: before && value(before),
    after: after && value(after),
  });
  return [
    row(several ? "合计 DPS" : `${phases.length === 1 ? `${phases[0]} ` : ""}DPS`, (view) => known(mainPhase(view).dps)),
    ...(several ? [row("主目标 DPS", targetDps)] : []),
    ...(views.some((view) => totalOf(view) !== null) ? [row("技能期总伤", totalOf)] : []),
  ];
}

/** 两边算的不是同一种数：一边是周期、一边只有技能期，或者一边是公式估算 */
export const isSameKind = (before: { view: ResultView; formula: boolean }, after: { view: ResultView; formula: boolean }): boolean =>
  before.formula === after.formula && mainPhase(before.view).key === mainPhase(after.view).key;

/** 变化的百分比：「+12.3%」「持平」。有一边没有、原来是 0 的说不出来，是 null */
export function changeText(before: number | null, after: number | null): string | null {
  if (before === null || after === null) return null;
  if (before === after) return "持平";
  if (before === 0) return null;
  const percent = (after / before - 1) * 100;
  const size = Math.abs(percent);
  // 差一点点的也看得出来有差别
  if (size < 0.05) return percent > 0 ? "+<0.1%" : "-<0.1%";
  return `${percent > 0 ? "+" : "-"}${size.toFixed(size >= 1000 ? 0 : 1)}%`;
}

/** 摘要保留缺值的位置。单目标不重复列一次 DPS。 */
export function summaryMetrics(view: ResultView, targets: number): Metric[] {
  const phase = mainPhase(view);
  const rows: Metric[] = [
    {
      key: "main",
      label: targets > 1 ? "合计 DPS" : `${phase.label} DPS`,
      value: known(phase.dps),
    },
  ];
  if (targets > 1) rows.push({ key: "target", label: "主目标 DPS", value: targetDps(view) });
  rows.push({ key: "skillTotal", label: "技能期总伤", value: totalOf(view) });
  return rows;
}
