import type { TagTone } from "~/components/ui/Tag";
import type { CalculatorOutput } from "~/types/gameData";
import type { EnginePublicResult, EnginePublicSummary, SegmentSummary } from "../engine-api/types";
import { damageTypesOf } from "../engine-client/damage-types";

/**
 * 伤害结果的视图模型。引擎的结果和旧公式的结果都换成同一个形状，简洁版、详细版只认它。
 * 只管「摆哪几行、每行是什么数」，不认识具体的干员和技能。
 */
export type PhaseKey = "attack" | "skill" | "cycle";

export interface DamagePart {
  /** 伤害类型，键和引擎的 `SegmentSummary.byType` 相同 */
  type: string;
  dps: number;
  /** 占这一行的多少，0～1 */
  share: number;
}

/** 干员自己、召唤物各打了多少 */
export interface OwnerPart {
  owner: "本体" | "召唤物";
  dps: number;
  /** 占这一行的多少，0～1 */
  share: number;
}

/** 每种类型的单击，从小到大，显示出来一样的只留一个 */
export type Singles = { type: string; values: number[] }[];

/** 详细版的一行 */
export interface PhaseView {
  key: PhaseKey;
  label: string;
  /** 瞬发的技能没有「技能期」可言，除出来是个没有意义的大数，是 null */
  dps: number | null;
  /** 只有大于 0 的 */
  parts: DamagePart[];
  /** 本体、召唤物各多少，只有大于 0 的。两边都有伤害的技能才有，不然是空的 */
  owners: OwnerPart[];
  /** 总伤、时长（秒）、次数。随模拟时长变的、公式没有的是 null */
  total: number | null;
  seconds: number | null;
  hits: number | null;
  /** 他自己每一击用的攻击力，和那时候的攻速。他自己没有打出伤害的是 null */
  atk: { min: number; max: number } | null;
  attackSpeed: number | null;
  /** 干员自己打的 */
  singles: Singles;
  /** 召唤物打的 */
  summonSingles: Singles;
}

/** 简洁版的一块 */
export interface TileView {
  key: string;
  label: string;
  value: number;
  parts: DamagePart[];
}

/** 每个敌人挨的 DPS。挨着的几个显示出来一样的并成一行，数字是每个各多少 */
export interface EnemyView {
  first: number;
  last: number;
  attack: number;
  skill: number;
  cycle: number;
  /** 占合计的多少，按主要的那一行算 */
  share: number;
}

export interface ResultView {
  /** 详细版的行。最后一行是主要的，简洁版的大块就是它 */
  phases: PhaseView[];
  /** 简洁版的块，第一块是大的 */
  tiles: TileView[];
  mode: { text: string; tone: TagTone } | null;
  /** 1 表示没有分开给 */
  enemyCount: number;
  enemies: EnemyView[];
  /** 各次随机结果的 DPS，主要那一行的。两头显示出来一样时是 null */
  range: { min: number; max: number } | null;
}

const LABELS: Record<PhaseKey, string> = { attack: "普攻期", skill: "技能期", cycle: "周期" };

const exact = new Intl.NumberFormat("en-US", { maximumFractionDigits: 2 });
const rounded = new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 });
const attribute = new Intl.NumberFormat("en-US", { maximumFractionDigits: 2, useGrouping: false });
/** 还没算出来的数（`blankView` 里的）显示成「—」 */
const orPending = (format: Intl.NumberFormat) => (value: number) => (Number.isNaN(value) ? "—" : format.format(value));
/** 详细版的数：最多两位小数，去掉末尾的 0，带千分位 */
export const formatExact = orPending(exact);
/** 简洁版的数：取整，带千分位 */
export const formatRounded = orPending(rounded);
/** 占比 */
export const formatShare = (share: number) => (share < 0.005 ? "<1%" : `${Math.round(share * 100)}%`);
/** 干员的攻击力、攻速：照游戏里的写法不加逗号，和上面的面板表对得上 */
export const formatAttribute = orPending(attribute);
/** 一段范围，两头显示出来一样的只写一个 */
export const formatRange = ({ min, max }: { min: number; max: number }, format = formatExact) => {
  const [from, to] = [format(min), format(max)];
  return from === to ? from : `${from}～${to}`;
};

const partsOf = (byType: Record<string, number>, seconds = 1): DamagePart[] => {
  const types = damageTypesOf(byType);
  const sum = types.reduce((total, type) => total + byType[type], 0);
  return types.map((type) => ({ type, dps: seconds > 0 ? byType[type] / seconds : 0, share: byType[type] / sum }));
};

/** 技能期不到这么多帧的算瞬发 */
const INSTANT_FRAMES = 3;

/** 简洁版摆哪几块：主要那一行的 DPS 是大的，后面是其余各行的 DPS、技能期的总伤。没有 DPS 的不摆 */
function tilesOf(phases: PhaseView[]): TileView[] {
  const main = phases[phases.length - 1];
  const skill = phases.find(({ key }) => key === "skill");
  const dps = [main, ...phases.slice(0, -1)].flatMap(({ key, label, dps: value, parts }) => (value === null ? [] : [{ key: `${key}.dps`, label: `${label} DPS`, value, parts }]));
  if (!skill || skill.total === null) return dps;
  // 「技能期 ×32」后面隔一个空格，不然数字和字粘在一起
  const label = `${skill.label}${/\d$/.test(skill.label) ? " " : ""}总伤`;
  return [...dps, { key: "skill.total", label, value: skill.total, parts: skill.parts }];
}

/** 一次引擎的结果摆哪几行，标什么。先看放不放得出来、是不是只放一次：这两种的 `mode` 也可能是 `whole` */
function layoutOf({ idle, once, mode }: EnginePublicSummary): { keys: PhaseKey[]; mode: ResultView["mode"]; endless: boolean } {
  if (idle) return { keys: ["attack"], mode: { text: "只算普攻", tone: "neutral" }, endless: true };
  if (once) return { keys: ["skill"], mode: { text: "只放一次", tone: "neutral" }, endless: false };
  if (mode === "whole") return { keys: ["attack", "skill"], mode: { text: "永久生效", tone: "neutral" }, endless: true };
  return { keys: ["attack", "skill", "cycle"], mode: null, endless: false };
}

/** 这一段里每种类型的单击，召唤物打的和干员自己打的分开取 */
function singlesOf(kinds: EnginePublicSummary["hitKinds"], key: PhaseKey, summons: boolean): Singles {
  const byType = new Map<string, Set<number>>();
  for (const { segment, type, value, summon = false } of kinds) {
    if (segment !== key || summon !== summons) continue;
    byType.set(type, (byType.get(type) ?? new Set()).add(Math.round(value * 100) / 100));
  }
  const types = damageTypesOf(Object.fromEntries([...byType.keys()].map((type) => [type, 1])));
  return types.map((type) => ({ type, values: [...byType.get(type)!].sort((a, b) => a - b) }));
}

/** 这一段里干员自己、召唤物各打了多少 */
function ownersOf({ total, dps, summons }: SegmentSummary): OwnerPart[] {
  if (!summons || !(total > 0)) return [];
  return [
    { owner: "本体" as const, dps: dps - summons.dps, share: 1 - summons.total / total },
    { owner: "召唤物" as const, dps: summons.dps, share: summons.total / total },
    // 平均、相减会留下一点零头
  ].filter(({ share }) => share > 1e-9);
}

/** 引擎的结果。没有稳态（没形成循环、技能没开出来、答不支持）时是 null */
export function engineView({ summary, panel, dice }: EnginePublicResult): ResultView | null {
  const steady = summary?.steady;
  if (!summary || !steady) return null;
  const { keys, mode, endless } = layoutOf(summary);
  const main = keys[keys.length - 1];
  /** 只有一边有伤害的不用分：没有召唤物、只算召唤物 */
  const mixed = keys.some((key) => ownersOf(steady[key]).length > 1) || new Set(keys.flatMap((key) => ownersOf(steady[key]).map(({ owner }) => owner))).size > 1;

  const phaseOf = (key: PhaseKey): PhaseView => {
    const segment: SegmentSummary = steady[key];
    const seconds = segment.frames / 30;
    const atk = key === "cycle" ? null : (summary.atkUsed?.[key] ?? null);
    const speed = panel?.[key === "attack" ? "base" : "skill"].attackSpeed ?? null;
    return {
      key,
      label: key === "skill" && summary.bigCycle ? `${LABELS.skill} ×${summary.bigCycle.skills}` : LABELS[key],
      dps: key === "skill" && !endless && segment.frames > 0 && segment.frames <= INSTANT_FRAMES ? null : segment.dps,
      parts: partsOf(segment.byType, seconds),
      owners: mixed ? ownersOf(segment) : [],
      total: endless ? null : segment.total,
      seconds: endless ? null : seconds,
      hits: endless ? null : segment.hits,
      atk,
      attackSpeed: atk && speed,
      singles: singlesOf(summary.hitKinds, key, false),
      summonSingles: singlesOf(summary.hitKinds, key, true),
    };
  };

  const enemies: EnemyView[] = [];
  summary.enemies?.forEach((enemy, i) => {
    const dps = { attack: enemy.attack.dps, skill: enemy.skill.dps, cycle: enemy.cycle.dps };
    const previous = enemies.at(-1);
    if (previous && keys.every((key) => formatExact(previous[key]) === formatExact(dps[key]))) previous.last = i + 1;
    else enemies.push({ first: i + 1, last: i + 1, ...dps, share: steady[main].dps > 0 ? dps[main] / steady[main].dps : 0 });
  });

  const phases = keys.map(phaseOf);
  // 开了就不关的，引擎给的范围是切换前后合在一起的，这里没有那一行
  const spread = main === "cycle" || keys.length === 1 ? (dice?.cycleDps ?? null) : null;
  return {
    phases,
    tiles: tilesOf(phases),
    mode,
    enemyCount: summary.enemies?.length ?? 1,
    enemies,
    range: spread && formatExact(spread.min) !== formatExact(spread.max) ? { min: spread.min, max: spread.max } : null,
  };
}

/** 旧公式的结果，只有 DPS、构成、总伤。没有一个数大于 0 时是 null */
export function formulaView(output: CalculatorOutput): ResultView | null {
  /** 算出来不是数的、负的当 0；元素伤害的键换成引擎的叫法 */
  const clean = (byType: object): Record<string, number> =>
    Object.fromEntries(
      Object.entries(byType).map(([type, value]) => [type === "ep" ? "element" : type, Number.isFinite(value) && value > 0 ? value : 0]),
    );
  const sum = (byType: Record<string, number>) => Object.values(byType).reduce((a, b) => a + b, 0);
  const phases = (["attack", "skill", "cycle"] as const).map((key): PhaseView => {
    const dps = clean(output[key].dps);
    return {
      key,
      label: LABELS[key],
      dps: sum(dps),
      parts: partsOf(dps),
      owners: [],
      total: sum(clean(output[key].total_damage)),
      seconds: null,
      hits: null,
      atk: null,
      attackSpeed: null,
      singles: [],
      summonSingles: [],
    };
  });
  if (phases.every(({ dps, total }) => dps === 0 && total === 0)) return null;
  return { phases, tiles: tilesOf(phases), mode: null, enemyCount: 1, enemies: [], range: null };
}

/** 摆法照旧，数字都换成「—」：重新计算等得久了、没有算出来的时候用 */
export function blankView(view: ResultView): ResultView {
  const orNull = (value: number | null) => (value === null ? null : NaN);
  const phases = view.phases.map(
    (phase): PhaseView => ({ ...phase, dps: orNull(phase.dps), parts: [], owners: [], total: orNull(phase.total), seconds: orNull(phase.seconds), hits: orNull(phase.hits), atk: null, attackSpeed: null, singles: [], summonSingles: [] }),
  );
  return {
    ...view,
    phases,
    tiles: tilesOf(phases),
    enemies: view.enemies.map((enemy) => ({ ...enemy, attack: NaN, skill: NaN, cycle: NaN, share: 0 })),
    range: null,
  };
}

/** 还没有结果时照平常的样子排好，数字的位置都是「—」 */
export const PENDING_VIEW: ResultView = (() => {
  const phases = (["attack", "skill", "cycle"] as const).map(
    (key): PhaseView => ({
      key,
      label: LABELS[key],
      dps: NaN,
      parts: [],
      owners: [],
      total: NaN,
      seconds: NaN,
      hits: NaN,
      atk: null,
      attackSpeed: null,
      singles: [],
      summonSingles: [],
    }),
  );
  return { phases, tiles: tilesOf(phases), mode: null, enemyCount: 1, enemies: [], range: null };
})();
