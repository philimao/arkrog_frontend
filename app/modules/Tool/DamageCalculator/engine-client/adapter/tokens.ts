import type { CharData, RelicDataExt, RelicWrapper } from "~/types/gameData";
import { attributesAt } from "~/stores/damageCalculator/calcUtils/charUtils";
import { getRelicCondition } from "../../relics/conditions";

/**
 * 召唤物的面板：阶段、等级和干员相同，插值也相同。召唤物没有干员那么多阶段时取最后一个，等级超出它自己的范围时夹住
 */
export function pickTokenFrame({ phases }: CharData, phaseLevel: number, level: number) {
  const phase = phases[Math.min(phaseLevel, phases.length - 1)];
  return phase?.attributesKeyFrames.length ? attributesAt(phase, level) : undefined;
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
