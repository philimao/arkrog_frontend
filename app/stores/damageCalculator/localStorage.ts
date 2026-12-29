import { VersionLocalStorage } from "~/components/VersionLocalStoarge";
import type { CharAttributeModifier, EnemyInput, OperatorHp, RogueTopic } from "~/types/gameData";
import type { ScenarioValues } from "~/modules/Tool/DamageCalculator/engine-client/scenario";
import type { CharSpec, ResultViewMode, RogueInput } from "./calcTypes";

/** 选中的一件藏品、一个机制上，用户改过的。没改过的不记：以后默认值变了，才跟得上 */
export interface SavedEdit {
  /** 层数、人数、投出次数 */
  layer?: number;
  /** 勾选项 */
  conditionOn?: boolean;
  /** 停用：选着，但不算 */
  userActive?: boolean;
  /** 干员当前生命。只有藏品有 */
  hpState?: OperatorHp;
}

/** 木桩身上自己填的、从别的敌人那里复制来的 */
export interface SavedDummy extends Pick<EnemyInput, "levelType" | "enemyTags" | "applyWay" | "rangedRadius" | "attributes"> {
  /** 地面还是飞行 */
  motion?: string;
}

/** 不在 `rogueInput` 里的几样。都是后加的，旧存档没有 */
export interface SavedDetails {
  /** 选了木桩才有。没选敌人时 `enemyName` 也是木桩的 id，靠这一项分清 */
  dummy?: SavedDummy;
  /** 敌人词条各选了哪一项 */
  enemySpec?: string[];
  /** 通用面板选中的机制 */
  mechanics?: string[];
  /** 改过的，键是藏品、机制的 id */
  edits?: Record<string, SavedEdit>;
}

/**
 * 一个主题存的：`rogueInput` 里它的那一份，`stage`、`enemyName` 换成现在的关卡 id、敌人 id，再加上 `SavedDetails`。
 * 怎么存、怎么读回来见 `calcUtils/savedTopic.ts`
 */
export type SavedTopic<T extends RogueTopic = RogueTopic> = RogueInput[T] & SavedDetails;

/**
 * 计算器本地状态
 * 将存储计算器相关的输入数据，恢复到上次计算状态，避免重复输入
 */
export interface CalculatorLocalState {
  /** 当前选中干员 */
  charName?: string;
  /** 给 `charName` 选的场景选项，只有改过的。换干员就回到默认，所以不放进 `charStates` */
  scenario?: ScenarioValues;
  /** 给 `charName` 选的特殊配置，只有改过的。同上 */
  charSpec?: Pick<CharSpec, "label" | "key">[];
  /** 当前选中主题 */
  topic?: RogueTopic;
  /** 伤害结果看哪一版。以前没有这一项，没有的当成简洁版 */
  resultView?: ResultViewMode;
  summaryTop?: boolean;
  /** 最近选过的干员，新的在前。以前没有这一项 */
  recent?: string[];
  /** 每件藏品带上过几次，键是藏品 id。以前没有这一项 */
  relicUse?: Record<string, { count: number; at: number }>;
  /** 干员状态 */
  charStates: Partial<
    Record<
      string,
      {
        /** 干员名称 */
        name: string;
        /** 精英化阶段 */
        phaseLevel: number;
        /** 等级 */
        level?: number;
        /** 以前存的是第几个关键帧。只读不写，换算见 `calcUtils/charUtils.ts` 的 `savedLevel` */
        frameIndex?: number;
        /** 技能 */
        skillKey: string;
        /** 技能等级 */
        skillLevel: number;
        /** 潜能 */
        potential: number;
        /** 模组ID */
        uniEquipId?: string;
        /** 模组等级 */
        uniEquipLevel?: number;
        // ...不同肉鸽主题扩展状态
        /** 是否为伺烛客 rogue_5限定 */
        candleHolder: boolean;
        /** 是否在化境地块上 */
        dygmnyTile: boolean;
        /** 手填的加成。都是 0 的不记 */
        attributeModifier?: CharAttributeModifier;
      }
    >
  >;
  /** 主题状态 */
  rougeTopic: { [T in RogueTopic]?: SavedTopic<T> };
}

export function createBaseState(): CalculatorLocalState {
  return {
    charName: "",
    topic: undefined,
    charStates: {},
    rougeTopic: {},
  };
}

// v2：新增黑流树海的理想域。CalculatorLocalState 结构变更需 bump，
// 版本不一致时 VersionLocalStorage 会清空存储——这是有意的取舍。
// 干员状态里的 `level`、`attributeModifier`，最外层的 `resultView`、`scenario`、`charSpec`、`recent`、`relicUse`，`SavedDetails` 里的几项是后加的可选字段，旧存档仍然读得进来，所以没有升版本。
export const calculatorStorage = new VersionLocalStorage<CalculatorLocalState>("calculator-local-state", 2);
