import type { RelicBuff, RelicWrapper } from "~/types/gameData";

/**
 * 藏品图标右下角的勾选项：「这个条件现在成不成立」。
 *
 * 带条件的藏品，公式一直按「最佳情况一直生效」算（ADR-0007）。登记在这里的，由用户决定条件算不算成立。默认按成立算，用户可以取消，没勾就不算。
 * 按效果键（buff 黑板里 `key` 那一项的 valueStr）登记，不按藏品名：同一个效果在几个主题里往往有好几件同名藏品。
 * 怎么登记一件新的，见 docs/03-relic-adaptation-guide.md 第 5.2 节。
 */
export interface RelicCondition {
  /** 条件的文案，接在「条件：」后面 */
  label: string;
  /** 默认勾不勾。现在都是 true：能勾的先按最高档算 */
  defaultOn: boolean;
  /** 公式路径不算这个效果（伤害倍率归逐帧引擎）时写明原因，界面上会显示 */
  notComputed?: string;
}

export const RELIC_CONDITIONS: Record<string, RelicCondition> = {
  // 溃决之手（萨米）：对目标的伤害随目标生命从 100% 降到 20%，由 +0% 升到 +50%，20% 以下直接击败。
  // +50% 只在击败前一瞬间达到；默认按条件成立算，用户可以取消
  rogue_3_dmgScaleViaTargetHpRatio: {
    label: "目标只剩约 20% 生命（伤害 +50%）",
    defaultOn: true,
    notComputed: "这是伤害倍率，还没有接进计算结果，勾不勾结果都一样",
  },
  // 荣耀绶带：攻击力 +100%
  "AtkUp[BlockJustOne]": { label: "只阻挡着 1 名敌人", defaultOn: true },
  // 锈刃-遗世独立（萨卡兹）：特种攻击力 +70%
  "AtkUp[NoAllyInRange]": { label: "周围 4 格没有其他友方", defaultOn: true },
  // “见衡”（界园）：敌人防御、法抗 -30%，每次失衡只持续 10 秒；默认按条件成立算，用户可以取消
  "rogue_5_attri_down[unbalance]": { label: "敌人处于失衡后的 10 秒内", defaultOn: true },
};

const conditionOf = (buff: RelicBuff): RelicCondition | undefined => {
  const key = buff.blackboard.find((bb) => bb.key === "key")?.valueStr;
  return key && Object.hasOwn(RELIC_CONDITIONS, key) ? RELIC_CONDITIONS[key] : undefined;
};

/** 这件藏品的勾选项；没有登记的返回 undefined。一件藏品只有一个勾选框，登记时不要让同一件带上两个条件 */
export function getRelicCondition(relic: { buffs: RelicBuff[] }): RelicCondition | undefined {
  for (const buff of relic.buffs) {
    const condition = conditionOf(buff);
    if (condition) return condition;
  }
}

/** 这条效果的条件成不成立。没有登记条件的恒为 true；藏品上没有 `conditionOn`（测试夹具、通宝）时取默认值 */
export function isRelicConditionMet(buff: RelicBuff, relic: Partial<Pick<RelicWrapper, "conditionOn">>): boolean {
  const condition = conditionOf(buff);
  return !condition || (relic.conditionOn ?? condition.defaultOn);
}
