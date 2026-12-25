import type { CharData, RelicDataExt, RelicWrapper } from "~/types/gameData";
import { getRelicCondition } from "../../relics/conditions";

/**
 * 召唤物的面板：和干员一样按精英阶段、等级取关键帧。界面上选的是第几个关键帧（1 级或满级），召唤物用同一个。
 * 召唤物没有干员那么多阶段时取最后一个
 */
export function pickTokenFrame(token: CharData, phase: number, frameIndex: number) {
  const { phases } = token;
  const frames = phases[Math.min(phase, phases.length - 1)]?.attributesKeyFrames;
  return frames?.[Math.min(frameIndex, frames.length - 1)]?.data;
}

type Relic = RelicDataExt & RelicWrapper;

/**
 * 从召唤物的角度看一件藏品：职业写着 `token` 的本来就是给召唤物的，去掉这个选择器，之后和「所有我方单位」一样处理。
 * 干员那一侧的分类函数遇到 `token` 一律算不生效。
 * 带勾选项的效果去掉：用户勾的条件（「只阻挡着 1 名敌人」之类）说的是干员本人，召唤物未必满足
 */
export function asTokenRelic(relic: Relic): Relic {
  return {
    ...relic,
    buffs: relic.buffs.filter((buff) => !getRelicCondition({ buffs: [buff] })).map((buff) => ({
      ...buff,
      blackboard: buff.blackboard.filter(({ key, valueStr }) => !(key === "selector.profession" && valueStr?.toLowerCase().split("|").includes("token"))),
    })),
  };
}
