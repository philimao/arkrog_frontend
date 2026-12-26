import { RogueTopic } from "~/types/gameData";
import { parseCopperLayer } from "~/modules/Tool/DamageCalculator/manual-input";
import { copperLayerLimit } from "~/modules/Tool/DamageCalculator/relics/layer-limit";
import type { DCalculatorState, RogueInput } from "../calcTypes";

/**
 * 有专门面板的主题机制：列表放在 store 的哪一项，选中的 id 记在 `rogueInput` 的哪一项。
 * 前三个主题用通用面板，选中的条目直接放在 `topicSpecItems`，不在这里。
 */
const SPEC_LISTS = [
  { list: "rogue4_inspiration_spec_items", topic: RogueTopic.ROGUE_4, field: "inspiration" },
  { list: "rogue4_disaster_spec_items", topic: RogueTopic.ROGUE_4, field: "disaster" },
  { list: "rogue5_wrath_spec_items", topic: RogueTopic.ROGUE_5, field: "wraths" },
  { list: "rogue5_copper_spec_items", topic: RogueTopic.ROGUE_5, field: "coppers" },
  { list: "rogue6_utopia_spec_items", topic: RogueTopic.ROGUE_6, field: "utopias" },
  { list: "rogue6_scrap_spec_items", topic: RogueTopic.ROGUE_6, field: "scraps" },
] as const;

export type SpecList = (typeof SPEC_LISTS)[number]["list"];
export const ALL_SPEC_LISTS: SpecList[] = SPEC_LISTS.map(({ list }) => list);

const selectedOf = (input: RogueInput[RogueTopic], field: string) => (input as unknown as Record<string, string | string[] | undefined>)[field];

/** 现在这个主题选中了哪些机制 */
export const selectedSpecIds = (rogueInput: RogueInput): string[] =>
  SPEC_LISTS.filter(({ topic }) => topic === rogueInput.topic).flatMap(({ topic, field }) => selectedOf(rogueInput[topic], field) ?? []);

/** 这个机制在哪几份列表里 */
export const specListsWith = (state: DCalculatorState, id: string): SpecList[] =>
  SPEC_LISTS.map(({ list }) => list).filter((list) => state[list].some((item) => item.id === id));

/** 某个主题的几份列表 */
export const specListsOf = (rogueTopic: RogueTopic): SpecList[] => SPEC_LISTS.filter(({ topic }) => topic === rogueTopic).map(({ list }) => list);

/**
 * 列表重建（换难度、重新进页面）、读回存档以后都要过一遍，直接改传进来的 state：
 * - 用户改过的层数、勾选、停用补回列表上；
 * - 选着、但现在已经不能选的，从已选里去掉。这只会来自旧存档，而不能选的卡片点不动，留着就取消不掉了。
 */
export function settleSpecItems(state: DCalculatorState, list: SpecList) {
  state[list] = state[list].map((item) => {
    const edit = state.specItemEdits[item.id];
    if (!edit) return item;
    const layer = item.hasLayer && edit.layer !== undefined ? parseCopperLayer(String(edit.layer), copperLayerLimit(item)) : item.layer;
    return { ...item, ...edit, layer };
  });
  const { topic, field } = SPEC_LISTS.find((spec) => spec.list === list)!;
  const selected = selectedOf(state.rogueInput[topic], field);
  const disabled = new Set(state[list].filter((item) => item.disabled).map(({ id }) => id));
  if (Array.isArray(selected) && selected.some((id) => disabled.has(id)))
    Object.assign(state.rogueInput[topic], { [field]: selected.filter((id) => !disabled.has(id)) });
}
