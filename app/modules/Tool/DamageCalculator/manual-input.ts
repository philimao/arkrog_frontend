/**
 * 用户手填的数：能填多大，输入框里的字怎么变成数。
 *
 * 不夹住的话，填得太大（或者 `1e999` 这种变成无穷大的）会被引擎接口的输入校验整个拒掉，用户只看到「没有算出结果」。
 * 所以失去焦点时夹到范围里，再把夹过的数写回输入框，让人看得见。
 *
 * 引擎接口查的是**合计**（手填的 + 藏品 + 主题机制）。放宽这里的上限要重跑扫描（docs/13-engine-client.md 第 6.3 节），
 * 确认和全部藏品叠在一起仍然过得了校验。
 */
import type { CharInput } from "~/stores/damageCalculator/calcTypes";

export interface ManualLimit {
  min: number;
  max: number;
}

export const MANUAL_LIMITS = {
  /** 攻击力变化百分比，局内、局外都是。-100% 就是没有攻击力 */
  atkPercent: { min: -100, max: 10000 },
  atkFinal: { min: -1_000_000, max: 1_000_000 },
  /** 游戏里总攻速只在 20～600 之间起作用 */
  attackSpeed: { min: -1000, max: 1000 },
  /** 藏品层数。999 是解包里各藏品写的上限中最大的一个；数据里写着自己上限的按自己的（relics/layer-limit.ts） */
  relicLayer: { min: 0, max: 999 },
  /** 通宝投出的次数：选中就至少投出了一次。上限同样先看它自己的 */
  copperLayer: { min: 1, max: 999 },
  enemyDef: { min: 0, max: 1_000_000 },
  /** 游戏里法抗的值域 */
  enemyMagicResistance: { min: 0, max: 100 },
} as const satisfies Record<string, ManualLimit>;

/** 夹到范围里。不是数字的按 0 算，再夹 */
export const clampManual = (value: number, { min, max }: Partial<ManualLimit>): number =>
  Math.min(Math.max(value || 0, min ?? -Infinity), max ?? Infinity);

/** 输入框的提示 */
export const manualRangeText = ({ min, max }: ManualLimit): string => `可填 ${min}～${max}`;

/** 「攻击力变化百分比」等四个输入框里的字 → 手填加成 */
export function parseCharModifier(text: Record<keyof CharInput["attributeModifier"], string>): CharInput["attributeModifier"] {
  return {
    atkOutPercent: clampManual(parseFloat(text.atkOutPercent), MANUAL_LIMITS.atkPercent),
    atkInPercent: clampManual(parseFloat(text.atkInPercent), MANUAL_LIMITS.atkPercent),
    atkFinal: clampManual(parseFloat(text.atkFinal), MANUAL_LIMITS.atkFinal),
    atkSpd: clampManual(parseInt(text.atkSpd), MANUAL_LIMITS.attackSpeed),
  };
}

/** 干员等级：1 到当前阶段的满级 */
export const levelLimit = (max: number): ManualLimit => ({ min: 1, max });
/** 清空了、填的不是数字：还是原来的等级。别的输入框这时按 0 算，等级没有 0，按 0 算就成了 1 级 */
export const parseLevel = (text: string, limit: ManualLimit, current: number): number => {
  const level = parseInt(text);
  return clampManual(Number.isNaN(level) ? current : level, limit);
};

export const parseRelicLayer = (text: string, limit: ManualLimit = MANUAL_LIMITS.relicLayer): number => clampManual(parseInt(text), limit);
export const parseCopperLayer = (text: string, limit: ManualLimit = MANUAL_LIMITS.copperLayer): number =>
  clampManual(Math.trunc(Number(text)), limit);
