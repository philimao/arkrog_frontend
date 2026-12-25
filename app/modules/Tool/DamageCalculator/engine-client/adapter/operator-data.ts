import type { BlackboardData, CharData, CharTalentData, CharTraitData, UniEquipPhaseData } from "~/types/gameData";
import type { Blackboard, EngineNotice, TalentInput } from "../../engine-api/types";

/** 选候选项要看的练度 */
export interface Training {
  /** 精英化阶段，0～2 */
  phase: number;
  /** 当前阶段的等级 */
  level: number;
  /** 0～5 */
  potential: number;
}

type Candidate = Pick<CharTalentData | CharTraitData, "unlockCondition" | "requiredPotentialRank" | "blackboard">;
/** 解包里有、`CharTalentData` 类型没写的字段 */
type TalentCandidate = CharTalentData & { prefabKey: string | null; talentIndex?: number };

/** 数值条目 → 键值表。只有字符串的条目（选择器）不要 */
export function toBlackboard(blackboard: BlackboardData[]): Blackboard {
  const result: Blackboard = {};
  for (const { key, value, valueStr } of blackboard) if (!valueStr) result[key] = value;
  return result;
}

/** 最后一个解锁条件和潜能都满足的候选 */
export function pickCandidate<T extends Candidate>(candidates: T[] | null | undefined, training: Training): T | undefined {
  return (candidates ?? []).findLast((c) => {
    const phase = Number(c.unlockCondition.phase.replace("PHASE_", ""));
    const unlocked = training.phase > phase || (training.phase === phase && training.level >= c.unlockCondition.level);
    return unlocked && c.requiredPotentialRank <= training.potential;
  });
}

/** 当前练度和模组下的特性、天赋。模组可以覆盖特性、覆盖原有天赋、追加隐藏天赋 */
export function resolveOperatorData(
  charData: CharData,
  equip: UniEquipPhaseData | undefined,
  training: Training,
): { trait: Blackboard; talents: TalentInput[]; unsupported: EngineNotice[] } {
  const unsupported: EngineNotice[] = [];
  // `CharData` 类型没有 trait，数据里有；没有数值的特性是 null
  const traitData = (charData as CharData & { trait: { candidates: CharTraitData[] } | null }).trait;
  const trait = toBlackboard(pickCandidate(traitData?.candidates, training)?.blackboard ?? []);

  const talents = new Map<string, TalentInput>();
  charData.talents.forEach((talent, index) => {
    const picked = pickCandidate(talent.candidates as TalentCandidate[], training);
    if (!picked) return;
    const prefabKey = picked.prefabKey ?? `${index + 1}`;
    talents.set(prefabKey, { prefabKey, blackboard: toBlackboard(picked.blackboard) });
  });

  for (const part of equip?.parts ?? []) {
    // 召唤物的加成
    if (part.isToken) {
      unsupported.push({ scope: "equip", id: part.resKey ?? part.target, message: "模组对召唤物的加成没有算进结果" });
      continue;
    }
    const override = pickCandidate(part.overrideTraitDataBundle?.candidates, training);
    // 模组的特性黑板里带着原有的键，以模组的为准
    if (override) Object.assign(trait, toBlackboard(override.blackboard));
    const picked = pickCandidate(part.addOrOverrideTalentDataBundle?.candidates as TalentCandidate[] | null, training);
    if (!picked) continue;
    // 同一个 prefabKey 是覆盖，不同的是追加。不能按 talentIndex 认：空弦 Y 模组的追加效果也写着 0
    const prefabKey = picked.prefabKey ?? `${(picked.talentIndex ?? -1) + 1}`;
    talents.set(prefabKey, { prefabKey, blackboard: toBlackboard(picked.blackboard) });
  }
  return { trait, talents: [...talents.values()], unsupported };
}
