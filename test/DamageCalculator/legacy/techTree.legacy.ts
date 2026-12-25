/**
 * 冻结副本：主题配置化之前的 ALL_TOPIC_TECHTREE_BUFF（取自 utils.ts@cc5d81b）。只供新旧对照测试使用。
 */
import { RogueTopic } from "~/types/gameData";

export const ALL_TOPIC_TECHTREE_BUFF_LEGACY: Record<
  RogueTopic,
  Array<{ label: string; buff: { def: number; atk: number; max_hp: number } }>
> = {
  [RogueTopic.ROGUE_1]: [{ label: "1", buff: { def: 1, atk: 1, max_hp: 1 } }],
  [RogueTopic.ROGUE_2]: [
    { label: "1", buff: { def: 1, atk: 1, max_hp: 1 } },
    { label: "1.2", buff: { def: 1.2, atk: 1.2, max_hp: 1.2 } },
  ],
  [RogueTopic.ROGUE_3]: [
    { label: "1", buff: { def: 1, atk: 1, max_hp: 1 } },
    { label: "1.23", buff: { def: 1.23, atk: 1.23, max_hp: 1.23 } },
  ],
  [RogueTopic.ROGUE_4]: [
    { label: "1", buff: { def: 1, atk: 1, max_hp: 1 } },
    { label: "1.2", buff: { def: 1.2, atk: 1.2, max_hp: 1.2 } },
    { label: "1.3", buff: { def: 1.3, atk: 1.3, max_hp: 1.3 } },
  ],
  [RogueTopic.ROGUE_5]: [
    { label: "1", buff: { def: 1, atk: 1, max_hp: 1 } },
    { label: "1.2", buff: { def: 1.2, atk: 1.2, max_hp: 1.24 } },
  ],
  [RogueTopic.ROGUE_6]: [
    { label: "1", buff: { def: 1, atk: 1, max_hp: 1 } },
    // label 仅是展示文案与查表键，def/atk/max_hp 三项各自独立取值——
    // ro6 生命加成实为 1.25（同类先例：rogue_5 的 max_hp 是 1.24 而 atk/def 为 1.2）
    { label: "1.2", buff: { def: 1.2, atk: 1.2, max_hp: 1.25 } },
  ],
};
