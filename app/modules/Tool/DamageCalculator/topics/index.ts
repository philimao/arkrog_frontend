import { RogueTopic } from "~/types/gameData";
import type { TopicConfig } from "./types";
import { rogue_1 } from "./rogue_1";
import { rogue_2 } from "./rogue_2";
import { rogue_3 } from "./rogue_3";
import { rogue_4 } from "./rogue_4";
import { rogue_5 } from "./rogue_5";
import { rogue_6 } from "./rogue_6";

export type * from "./types";
export { applyTopicDifficulty, applyTopicTechTree, getPerLayerCount } from "./difficulty";

/**
 * 全部主题的配置。这是不带断言的 `Record<RogueTopic, …>` 字面量：
 * 给 `RogueTopic` 加成员而没在这里登记会编译失败——新主题接入时的保险丝。
 */
export const TOPIC_CONFIGS: Record<RogueTopic, TopicConfig> = {
  [RogueTopic.ROGUE_1]: rogue_1,
  [RogueTopic.ROGUE_2]: rogue_2,
  [RogueTopic.ROGUE_3]: rogue_3,
  [RogueTopic.ROGUE_4]: rogue_4,
  [RogueTopic.ROGUE_5]: rogue_5,
  [RogueTopic.ROGUE_6]: rogue_6,
};

export function getTopicConfig(topic: string): TopicConfig | undefined {
  return (TOPIC_CONFIGS as Record<string, TopicConfig | undefined>)[topic];
}

/** 层数下拉的选项：第一层 ~ 主题的最高层（没有逐层增幅的主题按六层） */
export function getLayerOptions(topic: string): Array<{ id: string; name: string }> {
  const names = ["第一层", "第二层", "第三层", "第四层", "第五层", "第六层", "第七层"];
  const max = getTopicConfig(topic)?.difficulty.perLayer?.maxLayer ?? 6;
  return names.slice(0, max).map((name, i) => ({ id: `layer_${i + 1}`, name }));
}

/** 难度下拉的选项：N0 ~ N{max} */
export function getDifficultyOptions(topic: string): Array<{ label: string; value: number }> {
  const max = getTopicConfig(topic)?.difficulty.max ?? 15;
  return Array.from({ length: max + 1 }, (_, i) => ({ label: "N" + i, value: i }));
}
