import type { StageData } from "~/types/gameData";
import { getRogue6BossRelic, getRogue6BossVariant } from "~/stores/damageCalculator/calcUtils/rogue6Ending";

type Stage = Pick<StageData, "id" | "name" | "isElite">;

/** 一关叫什么。名字前面的「普通 ·」「紧急 ·」不写：页面上另有「普通 / 紧急」 */
export const stageLabel = (stage: Pick<StageData, "stageName" | "name">): string => (stage.stageName || stage.name).replace(/^(普通|紧急) *· */, "");

/** 同一关的另一种难度：普通的找紧急的，紧急的找普通的 */
const counterpart = <S extends Stage>(stages: S[], stage: Stage): S | undefined =>
  stages.find(({ name, isElite }) => name === stage.name && isElite !== stage.isElite);

/** 「关卡」下拉里列哪些：有普通版的紧急作战不单独列，旁边有「普通 / 紧急」 */
export const listedStages = <S extends Stage>(stages: S[]): S[] => stages.filter((stage) => !stage.isElite || !counterpart(stages, stage));

export interface StageChoice<S extends Stage> {
  listed: S[];
  /** 下拉里选中的那一项 */
  current: S | undefined;
  /** 普通、紧急各是哪一关。只有一种的没有 */
  difficulty: { normal: string; elite: string } | null;
  /** 黑流树海的领袖：普通、加强各是哪一关。没有加强版的没有 */
  boss: { normal: string; enhanced: string } | null;
}

/** 现在这一关在几个控件里各是什么。`stage` 可能是加强版，它不在列表里 */
export function stageChoice<S extends Stage>(renderStages: S[], stage: Stage, exists: (id: string) => boolean): StageChoice<S> {
  const listed = listedStages(renderStages);
  const normal = getRogue6BossVariant(stage.id, false);
  const enhanced = getRogue6BossVariant(stage.id, true);
  const other = counterpart(renderStages, stage);
  return {
    listed,
    current: listed.find(({ id }) => id === stage.id || id === normal) ?? listed.find(({ name }) => name === stage.name),
    difficulty: other ? (stage.isElite ? { normal: other.id, elite: stage.id } : { normal: stage.id, elite: other.id }) : null,
    boss: enhanced !== normal && exists(enhanced) ? { normal, enhanced } : null,
  };
}

/** 换到下拉里的另一关：打着紧急的还打紧急；带着领袖加强的藏品就直接是加强版 */
export function stageToOpen<S extends Stage>(renderStages: S[], picked: S, { isElite }: Stage, relics: string[], exists: (id: string) => boolean): string {
  const target = (isElite && !picked.isElite && counterpart(renderStages, picked)) || picked;
  const variant = getRogue6BossVariant(target.id, relics.includes(getRogue6BossRelic(target.id) ?? ""));
  return exists(variant) ? variant : target.id;
}
