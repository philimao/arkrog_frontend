import type { CharData, SkillData } from "~/types/gameData";
import { calculatorStorage, createBaseState } from "~/stores/damageCalculator/localStorage";
import type { EngineCatalog } from "../engine-api/types";
import { skillStatus } from "../skill-status";
import { PROFESSION_NAMES } from "./professions";

/** 「最近使用」记几名 */
export const RECENT_LIMIT = 10;

/** 最近选过的干员，新的在前 */
export const readRecent = (): string[] => {
  const recent = calculatorStorage.read()?.recent;
  return Array.isArray(recent) ? recent.filter((name) => typeof name === "string") : [];
};
export function noteRecent(name: string) {
  const state = calculatorStorage.read() ?? createBaseState();
  calculatorStorage.write({ ...state, recent: [name, ...readRecent().filter((other) => other !== name)].slice(0, RECENT_LIMIT) });
}

/** 能选的干员：玩家拿不到的不列 */
export const obtainable = (charList: CharData[]): CharData[] =>
  charList.filter((charData) => charData && !charData.isNotObtainable && PROFESSION_NAMES.some(([profession]) => profession === charData.profession));

/** 至少有一个技能算得出伤害。`catalog` 没取到时只看公式的 */
export const isSupported = (charData: CharData, catalog: EngineCatalog | null): boolean =>
  charData.skills.some(({ skillId }) => {
    const { formula, engine } = skillStatus(charData.name, skillId, catalog);
    return formula || engine === "supported";
  });

/** 列表里的一格。搜到的是技能时带着是第几个技能、叫什么 */
export interface OperatorEntry {
  charData: CharData;
  skill?: { id: string; index: number; name: string };
}

/** 精简只从筛选后的列表取人，当前优先，其次最近使用，其余按原顺序补齐。 */
export function quickOperators(entries: OperatorEntry[], active: string | undefined, recent: string[]): OperatorEntry[] {
  const byName = new Map(entries.map((entry) => [entry.charData.name, entry]));
  const order = new Set([active, ...recent, ...byName.keys()]);
  return [...order].flatMap((name) => (name && byName.get(name)) || []).slice(0, 6);
}

export interface OperatorFilter {
  query: string;
  /** 空的不限制 */
  professions: string[];
  /** 给了就只在这几名里挑，并且照它的先后排 */
  within?: string[];
}

/**
 * 按名字、技能名、职业挑干员。名字对得上的只出一格；名字对不上、技能对得上的，一个技能一格，点了连技能一起选。
 * 几个条件同时满足才算，几个职业之间满足一个就行
 */
export function findOperators(charList: CharData[], skillTable: Record<string, SkillData>, { query, professions, within }: OperatorFilter): OperatorEntry[] {
  const pool = within ? within.flatMap((name) => charList.find((charData) => charData.name === name) ?? []) : charList;
  const word = query.trim().toLowerCase();
  return pool
    .filter(({ profession }) => professions.length === 0 || professions.includes(profession))
    .flatMap((charData): OperatorEntry[] => {
      if (charData.name.toLowerCase().includes(word)) return [{ charData }];
      return charData.skills.flatMap(({ skillId }, i) => {
        const name = skillId ? skillTable[skillId]?.levels[0].name : undefined;
        return name?.toLowerCase().includes(word) ? [{ charData, skill: { id: skillId, index: i + 1, name } }] : [];
      });
    });
}
