import { getNavOfZone, parseEnemyData } from "~/modules/Tool/DamageCalculator/EnemySection/enemyUtils";
import type { ITopicSpecItem } from "~/modules/Tool/DamageCalculator/TopicSpecSection/TopicSpecSelector";
import { isMechanicAvailable, toggleMechanic } from "~/modules/Tool/DamageCalculator/TopicSpecSection/components/generic-topic-spec-items";
import { MANUAL_LIMITS, clampManual } from "~/modules/Tool/DamageCalculator/manual-input";
import { getDifficultyOptions, getLayerOptions, getTopicConfig } from "~/modules/Tool/DamageCalculator/topics";
import { RogueTopic, type EnemyData, type EnemyInput, type StageData, type StageOfRogue } from "~/types/gameData";
import { dummy, initialCalcGameDataState } from "../calcConstants";
import type { DCalculatorState, RogueInput } from "../calcTypes";
import type { CalculatorLocalState, SavedDetails, SavedDummy, SavedEdit, SavedTopic } from "../localStorage";
import { wrapRelicData } from "./relicUtils";
import { getRogue6BossRelic, getRogue6BossVariant } from "./rogue6Ending";
import { selectedSpecIds } from "./specItems";

/**
 * 一个主题选好的东西（难度、关卡、敌人、藏品、主题机制）怎么存、怎么读回来。
 *
 * 存档可能是很久以前的：关卡没了、藏品不能选了、取值范围变了。读的时候逐项核对，用不了的退回默认值，
 * 不能让一份旧存档把页面卡住。
 */

/** 读的时候各主题的字段摆在一起看，每一项都可能没有 */
type SavedFields = Partial<RogueInput[RogueTopic.ROGUE_4] & RogueInput[RogueTopic.ROGUE_5] & RogueInput[RogueTopic.ROGUE_6] & SavedDetails>;

/** 只留认得的几项。没改过的（包括停用以后又恢复了的）不留 */
export const cleanEdit = ({ layer, conditionOn, userActive, hpState }: SavedEdit = {}): SavedEdit => ({
  ...(Number.isFinite(layer) && { layer }),
  ...(typeof conditionOn === "boolean" && { conditionOn }),
  ...(userActive === false && { userActive }),
  ...((hpState === "full" || hpState === "low") && { hpState }),
});

function dummyOf({ enemyData, enemyBase }: DCalculatorState): SavedDummy | undefined {
  if (enemyData?.id !== dummy.id) return;
  const { levelType, enemyTags, applyWay, rangedRadius, attributes } = enemyBase;
  return { levelType, enemyTags, applyWay, rangedRadius, attributes, motion: enemyData.motion?.m_value ?? undefined };
}

/** 现在这个主题选好的，整理成存档里的一份 */
export function snapshotTopic(state: DCalculatorState): SavedTopic {
  const { topic } = state.rogueInput;
  const input = state.rogueInput[topic];
  const edits: Record<string, SavedEdit> = {};
  const note = (id: string, edit: SavedEdit | undefined) => {
    const kept = cleanEdit(edit);
    if (Object.keys(kept).length > 0) edits[id] = kept;
  };
  for (const id of input.relics) {
    const wrapper = state.relicWrapperMap[topic]?.[id];
    if (!wrapper) continue;
    const initial = wrapRelicData(state.relicDataMap[topic][id]);
    note(id, { ...wrapper, layer: wrapper.layer === initial.layer ? undefined : wrapper.layer });
  }
  for (const id of selectedSpecIds(state.rogueInput)) note(id, state.specItemEdits[id]);
  for (const { id, userActive } of state.topicSpecItems) note(id, { userActive });
  return {
    ...input,
    stage: state.stageId,
    enemyName: state.enemyBase.id,
    dummy: dummyOf(state),
    // 换了关卡以后敌人清空了，词条还是上一个敌人的
    enemySpec: state.enemyData ? state.enemySpec?.value.map(({ key }) => key) : undefined,
    mechanics: state.topicSpecItems.map(({ id }) => id),
    edits,
  };
}

/**
 * 把现在的主题写进存档的内容里。
 * `partial` 是只恢复了一部分时的样子（`snapshotTopic` 的 JSON）：之后没动过就不写，返回 false。
 * 取不到关卡多半是网络不好，原来存的要留着，下次还能完整恢复
 */
export function writeTopic(localState: Pick<CalculatorLocalState, "topic" | "rougeTopic">, state: DCalculatorState, partial?: string): boolean {
  const saved = snapshotTopic(state);
  if (JSON.stringify(saved) === partial) return false;
  const { topic } = state.rogueInput;
  localState.topic = topic;
  Object.assign(localState.rougeTopic, { [topic]: saved });
  return true;
}

const strings = (value: unknown): string[] => (Array.isArray(value) ? [...new Set(value.filter((item) => typeof item === "string"))] : []);
const oneOf = <T>(value: unknown, options: T[], fallback: T): T => (options.includes(value as T) ? (value as T) : fallback);
const text = (value: unknown): string | undefined => (typeof value === "string" ? value : undefined);

/** 存档里还用得了的选择，没有的、用不了的是默认值。没见过的机制 id 不用管：列表里没有它，不会参与计算 */
export function usableInput(
  topic: RogueTopic,
  saved: SavedFields,
  { zones, stages, relicWrapperMap }: Pick<DCalculatorState, "zones" | "stages" | "relicWrapperMap">,
): RogueInput[RogueTopic] {
  const defaults = initialCalcGameDataState.rogueInput[topic];
  const wrappers = relicWrapperMap[topic] ?? {};
  const zone = getNavOfZone(topic, zones, stages[topic]).find(({ id }) => id === saved.zone)?.id;
  const common = {
    ...defaults,
    difficulty: oneOf(
      saved.difficulty,
      getDifficultyOptions(topic).map(({ value }) => value),
      defaults.difficulty,
    ),
    tech: oneOf(saved.tech, getTopicConfig(topic)?.techTree.map(({ label }) => label) ?? [], defaults.tech),
    // 区域没了，层数跟着退回默认
    zone: zone ?? defaults.zone,
    layer: oneOf(zone && saved.layer, getLayerOptions(topic).map(({ id }) => id), defaults.layer),
    relics: strings(saved.relics).filter((id) => wrappers[id] && !wrappers[id].disabled),
  };
  switch (topic) {
    case RogueTopic.ROGUE_4:
      return {
        ...common,
        thoughtLoad: oneOf(saved.thoughtLoad, ["NORMAL", "CONFUSION", "STAGNATION"], "NORMAL"),
        inspiration: text(saved.inspiration),
        disaster: text(saved.disaster),
      };
    case RogueTopic.ROGUE_5:
      return { ...common, wraths: strings(saved.wraths), coppers: strings(saved.coppers) };
    case RogueTopic.ROGUE_6:
      return { ...common, utopias: strings(saved.utopias), scraps: strings(saved.scraps) };
    default:
      return common;
  }
}

/**
 * 存的关卡还在这个区域的列表里就用它，不在就用第一关。
 * 黑流树海的结局关卡，列表里只有普通版；是不是加强版，看带没带对应的藏品
 */
export function usableStageId(saved: unknown, relics: string[], renderStages: StageData[], stages: StageOfRogue): string {
  const listed = (id: string) => renderStages.some((stage) => stage.id === id);
  const stageId = typeof saved === "string" && (listed(saved) || listed(getRogue6BossVariant(saved, false))) ? saved : renderStages[0].id;
  const variant = getRogue6BossVariant(stageId, relics.includes(getRogue6BossRelic(stageId) ?? ""));
  return stages[variant] ? variant : stageId;
}

/** 把存的数放回这一关的木桩上 */
export function usableDummy(enemy: EnemyData, saved: SavedDummy): { enemyData: EnemyData; enemyBase: EnemyInput } {
  const defined = <T>(m_value: T) => ({ m_defined: true, m_value });
  const enemyData = {
    ...enemy,
    levelType: defined(oneOf(saved.levelType, ["NORMAL", "ELITE", "BOSS"], "NORMAL")),
    enemyTags: defined(strings(saved.enemyTags)),
    applyWay: defined(text(saved.applyWay) ?? enemy.applyWay.m_value),
    rangeRadius: defined(Number.isFinite(saved.rangedRadius) ? saved.rangedRadius : enemy.rangeRadius.m_value),
    motion: defined(text(saved.motion) ?? enemy.motion.m_value),
  } as EnemyData;
  const enemyBase = parseEnemyData(enemyData);
  // 只认得名字、类型也对的才用。手填的上限可能改过，再夹一次
  const attributes = Object.fromEntries(
    Object.entries(enemyBase.attributes).map(([key, value]) => {
      const kept = (saved.attributes as unknown as Record<string, unknown> | undefined)?.[key];
      return [key, typeof kept === typeof value ? kept : value];
    }),
  ) as unknown as EnemyInput["attributes"];
  attributes.def = clampManual(attributes.def, MANUAL_LIMITS.enemyDef);
  attributes.magicResistance = clampManual(attributes.magicResistance, MANUAL_LIMITS.enemyMagicResistance);
  return { enemyData, enemyBase: { ...enemyBase, attributes } };
}

/** 通用面板选中的机制：按存的先后重新选一遍，现在选不了的、这个难度没有的跳过 */
export function usableMechanics(topic: RogueTopic, saved: SavedFields, difficulty: number): ITopicSpecItem[] {
  const groups = getTopicConfig(topic)?.mechanics ?? [];
  return strings(saved.mechanics)
    .reduce<ITopicSpecItem[]>((selected, id) => {
      const group = groups.find(({ items }) => items.some((item) => item.id === id));
      const item = group?.items.find((candidate) => candidate.id === id);
      return group && item && item.buffs.length > 0 && isMechanicAvailable(item, difficulty) ? toggleMechanic(selected, group, item) : selected;
    }, [])
    .map((item) => ({ ...item, userActive: saved.edits?.[item.id]?.userActive !== false }));
}
