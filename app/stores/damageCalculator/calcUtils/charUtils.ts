import type { CharAttribute, CharData, CharPhase, SkillData, UniEquipData } from "~/types/gameData";
import type { CharInput, CharSpec, CharSpecConfig } from "../calcTypes";

/* ---------- 解锁 ---------- */

/** 精英化阶段和当前阶段的等级 */
export interface Training {
  phaseLevel: number;
  level: number;
}

/** 解包里的解锁条件：`phase` 有的写数字，有的写 `PHASE_2` */
interface UnlockCondition {
  phase: number | string;
  level: number;
}

/** 阶段更高就算解锁，阶段相同再看等级。数据里没有写条件的当作一直解锁 */
export function isUnlocked(condition: UnlockCondition | null | undefined, { phaseLevel, level }: Training): boolean {
  if (!condition) return true;
  const phase = Number(String(condition.phase).replace("PHASE_", ""));
  return phaseLevel > phase || (phaseLevel === phase && level >= condition.level);
}

/** 「无模组」那一项。它在模组表里也占一条，没有任何效果 */
export const isNoEquip = (uniEquipId: string): boolean => uniEquipId.startsWith("uniequip_001");

/** 这个模组在这个练度能不能带 */
export const isEquipUnlocked = ({ uniEquipId, unlockEvolvePhase, unlockLevel }: UniEquipData, training: Training): boolean =>
  isNoEquip(uniEquipId) || isUnlocked(unlockEvolvePhase === undefined ? undefined : { phase: unlockEvolvePhase, level: unlockLevel ?? 0 }, training);

/** 在这个练度还没解锁的技能 */
export const lockedSkills = (charData: CharData, training: Training): string[] =>
  charData.skills.filter(({ unlockCond }) => !isUnlocked(unlockCond, training)).map(({ skillId }) => skillId);

/* ---------- 等级和白值 ---------- */

/** 这个阶段的满级 */
export const maxLevelOf = (phase: CharPhase): number => phase.attributesKeyFrames.at(-1)!.level;

/** 插值之后取整的几项。别的字段不取整 */
const ROUNDED: ReadonlySet<string> = new Set(["maxHp", "atk", "def"]);

/**
 * 某一级的白值：在前后两个关键帧之间线性插值，生命、攻击、防御四舍五入。正好落在 .5 上往哪边舍没有碰到过：现有干员的关键帧间隔都是奇数，落不到 .5 上。
 * 等级超出范围的夹到头尾两帧。80.2.0 的数据里，干员和召唤物两帧不同的只有这三项
 */
export function attributesAt({ attributesKeyFrames: frames }: Pick<CharPhase, "attributesKeyFrames">, level: number): CharAttribute {
  const next = frames.findIndex((frame) => frame.level >= level);
  if (next === -1) return frames.at(-1)!.data;
  const [from, to] = [frames[next - 1], frames[next]];
  if (!from || to.level === level) return to.data;
  const mix = (key: string, a: unknown, b: unknown) => {
    if (a === b || typeof a !== "number" || typeof b !== "number") return a;
    const value = a + ((b - a) * (level - from.level)) / (to.level - from.level);
    return ROUNDED.has(key) ? Math.round(value) : value;
  };
  const target = to.data as unknown as Record<string, unknown>;
  return Object.fromEntries(Object.entries(from.data).map(([key, value]) => [key, mix(key, value, target[key])])) as unknown as CharAttribute;
}

/** 算白值要用的几项。`frameIndex`（第几个关键帧）是以前的存法，没有 `level` 时才看它 */
type LeveledInput = { phase: CharPhase; level?: number; frameIndex?: number };

/** 干员当前阶段、等级的白值。取干员白值的地方都走这里 */
export function operatorAttributes({ phase, level, frameIndex }: LeveledInput): CharAttribute {
  if (level !== undefined) return attributesAt(phase, level);
  const frames = phase.attributesKeyFrames;
  return (frames[frameIndex ?? frames.length - 1] ?? frames.at(-1)!).data;
}

/** 本地存的状态里的等级。以前存的是第几个关键帧，换算成那一帧的等级；都没有就是 undefined */
export function savedLevel(saved: { phaseLevel: number; level?: number; frameIndex?: number } | undefined, phases: CharPhase[]): number | undefined {
  if (!saved) return undefined;
  return saved.level ?? (saved.frameIndex === undefined ? undefined : phases[saved.phaseLevel]?.attributesKeyFrames[saved.frameIndex]?.level);
}

/* ---------- 选项 ---------- */

/** 获取干员技能选项 */
export function getSkills(charData: CharData, skill_table: Record<string, SkillData>) {
  return charData.skills.map((skill) => skill_table[skill.skillId]);
}

const MASTERY_NAMES = ["专精一", "专精二", "专精三"];
/** 7 级以上是专精，要精英 2，而且技能数据里有 10 级 */
const BASIC_LEVELS = 7;
/** 精英 0 最高 4 级，精英 1 起 7 级 */
const maxBasicLevel = (phaseLevel: number) => (phaseLevel > 0 ? BASIC_LEVELS : 4);

/** 获取干员技能等级选项。`key` 是技能数据 `levels` 的下标，比显示的等级小 1 */
export function getSkillLevels(skill: SkillData, phaseLevel: number): { key: number; name: string }[] {
  const basic = Math.min(maxBasicLevel(phaseLevel), skill.levels.length);
  const mastery = phaseLevel > 1 && skill.levels.length >= BASIC_LEVELS + MASTERY_NAMES.length ? MASTERY_NAMES : [];
  return [
    ...Array.from({ length: basic }, (_, key) => ({ key, name: `${key + 1}级` })),
    ...mastery.map((name, i) => ({ key: BASIC_LEVELS + i, name })),
  ];
}

/** 这名干员的全部模组，包括「无模组」那一项。能不能带另用 `isEquipUnlocked` 判断 */
export function getUniEquips(charData: CharData, uniequip_table: Record<string, UniEquipData>) {
  // 要整段代号相同：只看结尾的话，「lin」会认到别人的「…lin」上
  const code = charData.phases[0].characterPrefabKey.split("_").slice(2).join("_");
  return Object.values(uniequip_table).filter(({ uniEquipId }) => uniEquipId.split("_").slice(2).join("_") === code);
}

/* ---------- 联动 ---------- */

/** 用户想要的练度。超出范围、还没解锁的由 `updateCharState` 换成可用的 */
export interface TrainingWish {
  phaseLevel: number;
  level: number;
  skillKey: string;
  /** 技能数据 `levels` 的下标 */
  skillLevel: number;
  /** 模组。在当前练度带不了时按没带算，但一直记着，回到可用的练度再带上 */
  uniEquipId: string;
  uniEquipLevel: number;
  potential: number;
}

const clamp = (value: number, min: number, max: number) => Math.min(Math.max(value, min), max);

/** 第一次选中一名干员时的练度：全部取最高 */
export function getInitTraining(charData: CharData, equips: UniEquipData[]): TrainingWish {
  return {
    phaseLevel: charData.phases.length - 1,
    level: Infinity,
    skillKey: charData.skills.at(-1)?.skillId ?? "",
    skillLevel: Infinity,
    uniEquipId: equips.at(-1)?.uniEquipId ?? "",
    uniEquipLevel: 2,
    potential: 5,
  };
}

/**
 * 练度、技能、模组里有一样变了，把彼此牵连的几样一起定下来：
 * - 等级夹到当前阶段的范围；
 * - 没解锁的技能换成已解锁的最后一个；
 * - 技能等级超出当前阶段的上限就夹到上限，升阶段不自动加；
 * - 带不了的模组按没带算。
 *
 * `charSpecConfigsOf`：带着这个技能、这个模组时有哪些干员特殊配置。
 */
export function updateCharState(
  {
    charInput,
    charData,
    charSpecConfigsOf,
  }: {
    charInput: Pick<CharInput, "skills" | "equips" | "attributeModifier" | "candleHolder" | "dygmnyTile"> & { charSpec: PickedSpec[] };
    charData: CharData;
    charSpecConfigsOf: (skillKey: string, uniEquipId: string) => CharSpecConfig[];
  },
  wish: TrainingWish,
): CharInput {
  const { skills, equips } = charInput;
  const phases = charData.phases;
  const phaseLevel = clamp(wish.phaseLevel, 0, phases.length - 1);
  const phase = phases[phaseLevel];
  const training: Training = { phaseLevel, level: clamp(Math.trunc(wish.level) || 1, 1, maxLevelOf(phase)) };

  const locked = lockedSkills(charData, training);
  const usable = skills.filter(({ skillId }) => !locked.includes(skillId));
  const skillCandidate = usable.find(({ skillId }) => skillId === wish.skillKey) ?? usable.at(-1) ?? skills[0];
  const skillLevels = getSkillLevels(skillCandidate, phaseLevel);
  const skillLevel = clamp(wish.skillLevel, 0, skillLevels.at(-1)!.key);

  const wanted = equips.find(({ uniEquipId }) => uniEquipId === wish.uniEquipId);
  const equip = wanted && isEquipUnlocked(wanted, training) ? wanted : equips.find(({ uniEquipId }) => isNoEquip(uniEquipId));
  const uniEquipId = equip?.uniEquipId ?? "";

  const { skillId: skillKey } = skillCandidate;
  return {
    name: charData.name,
    phases,
    phaseLevel,
    phase,
    level: training.level,
    potential: wish.potential,
    skillKey,
    skills,
    skillLevel,
    skillLevels,
    skill: skillCandidate.levels[skillLevel],
    uniEquipId,
    wantedUniEquipId: wish.uniEquipId,
    equips,
    uniEquipLevel: wish.uniEquipLevel,
    uniEquip: equip?.phases?.[wish.uniEquipLevel],
    uniEquipName: equip?.uniEquipName ?? "",
    attributeModifier: charInput.attributeModifier,
    candleHolder: charInput.candleHolder,
    dygmnyTile: charInput.dygmnyTile,
    charSpec: updateCharSpec(
      { ...training, potential: wish.potential, charSpec: charInput.charSpec },
      charSpecConfigsOf(skillKey, uniEquipId),
    ),
  };
}

/** 哪一项配置选了哪一个，生不生效、多少数由配置现算 */
type PickedSpec = Pick<CharSpec, "label" | "key">;

/** 干员特殊配置：选过的沿用，解锁条件和潜能不够的不生效 */
export function updateCharSpec(
  { potential, charSpec, ...training }: Training & { potential: number; charSpec: PickedSpec[] },
  charSpecConfigs: CharSpecConfig[],
) {
  return charSpecConfigs.map((config) => {
    const active = config.requiredPotentialRank <= potential && isUnlocked(config.unlockCondition, training);
    const picked = charSpec.find(({ label }) => label === config.label);
    const option = config.options.find(({ key }) => key === picked?.key) ?? config.options[0];
    // 维什戴尔「攻击主目标」的「否」写的是 0，一直按第一项的数算；真按 0 传下去会把攻击倍率乘成 0
    return config.apply(option.key, option.value || config.options[0].value, active);
  });
}
