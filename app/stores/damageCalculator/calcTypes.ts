import type { ResultView } from "~/modules/Tool/DamageCalculator/OperatorSection/result-view";
import type { Scheme } from "~/modules/Tool/DamageCalculator/scheme/scheme";
import type { StateCreator } from "zustand";
import type { BuffContext } from "~/modules/Tool/DamageCalculator/calculator";
import type { EnemySpec, EnemySpecConfig } from "~/modules/Tool/DamageCalculator/EnemySection/EnemySpecSelector";
import type { ITopicSpecItem } from "~/modules/Tool/DamageCalculator/TopicSpecSection/TopicSpecSelector";
import type {
  CharAttributeModifier,
  CalculatorOutput,
  CharData,
  CharPhase,
  EnemyData,
  EnemyInput,
  LevelData,
  RelicDataExt,
  RelicWrapper,
  RogueKey,
  SkillData,
  SkillLevelData,
  StageData,
  StageOfRogue,
  UniEquipData,
  UniEquipPhaseData,
  BlackboardData,
  RogueTopic,
  ZoneOfRogue,
} from "~/types/gameData";
import type { GameDataState } from "../gameDataStore";
import type { CalculatorLocalState, SavedEdit, SavedTopic } from "./localStorage";
import type { ExpressionGroupNode } from "~/modules/Tool/DamageCalculator/calculator/ast";
import type { EngineCatalog, EnginePublicResult, ScenarioValue } from "~/modules/Tool/DamageCalculator/engine-api/types";
import type { PanelPhase } from "~/modules/Tool/DamageCalculator/relics/on-panel";

export type SliceCreator<T> = StateCreator<
  DCalculatorState & DCalculatorActions,
  [["zustand/devtools", never], ["zustand/immer", never]],
  [],
  T
>;

export type DCalculatorState = SlicedCalcGameDataState &
  SlicedCalcCharState &
  SlicedCalcEnemyState &
  SlicedCalculatorState &
  SlicedCalcUIState &
  SlicedCalcRelicState;

export type DCalculatorActions = SlicedCalcGameDataActions &
  SlicedCalcCharActions &
  SlicedCalcEnemyActions &
  SlicedCalculatorActions &
  SlicedCalcUIActions &
  SlicedCalcRelicActions;

export type RougeTopicInput = {
  /** 区域 */
  zone: string;
  /** 层数选择 */
  layer: string;
  /** 科技树 */
  tech: string;
  /** 肉鸽难度 */
  difficulty: number;
  /** 关卡id，但似乎从没更新过 */
  stage: string;
  /** 敌人名称 */
  enemyName: string;
  /** 藏品id列表 */
  relics: string[];
}

/** 肉鸽输入数据 */
export type RogueInput = {
  /** 肉鸽主题 */
  topic: RogueTopic;
  [RogueTopic.ROGUE_1]: RougeTopicInput,
  [RogueTopic.ROGUE_2]: RougeTopicInput,
  [RogueTopic.ROGUE_3]: RougeTopicInput,
  [RogueTopic.ROGUE_4]: {
    /** 区域 */
    zone: string;
    /** 层数选择 */
    layer: string;
    /** 科技树 */
    tech: string;
    /** 肉鸽难度 */
    difficulty: number;
    /** 关卡id，但似乎从没更新过 */
    stage: string;
    /** 敌人名称 */
    enemyName: string;
    /** 藏品id列表 */
    relics: string[];
    /** 思维负荷 清晰: NORMAL, 混乱: CONFUSION, 阻滞: STAGNATION */
    thoughtLoad: "NORMAL" | "CONFUSION" | "STAGNATION";
    /** 当前生效灵感 */
    inspiration?: string;
    /** 年代 */
    disaster?: string;
  },
  [RogueTopic.ROGUE_5]: {
    /** 区域 */
    zone: string;
    /** 层数选择 */
    layer: string;
    /** 科技树 */
    tech: string;
    /** 肉鸽难度 */
    difficulty: number;
    /** 关卡id，但似乎从没更新过 */
    stage: string;
    /** 敌人名称 */
    enemyName: string;
    /** 藏品id列表 */
    relics: string[];
    /** 岁时 */
    wraths: string[];
    /** 通宝 */
    coppers: string[];
  },
  [RogueTopic.ROGUE_6]: {
    /** 区域 */
    zone: string;
    /** 层数选择 */
    layer: string;
    /** 科技树 */
    tech: string;
    /** 肉鸽难度 */
    difficulty: number;
    /** 关卡id，但似乎从没更新过 */
    stage: string;
    /** 敌人名称 */
    enemyName: string;
    /** 藏品id列表 */
    relics: string[];
    /** 理想域（解包 weather 模块，难度描述中称「实托邦」） */
    utopias: string[];
    /** 零件（引擎配件，仅收录影响战斗数值的条目） */
    scraps: string[];
  },
}

export interface SlicedCalcGameDataState {
  /** 肉鸽难度 */
  rogueInput: RogueInput;
  /** 萨卡兹主题 年代加成 */
  rogue4_disaster_spec_items: ITopicSpecItem[];
  /** 萨卡兹主题 灵感加成 */
  rogue4_inspiration_spec_items: ITopicSpecItem[];
  /** 界园主题 岁时加成列表 */
  rogue5_wrath_spec_items: ITopicSpecItem[];
  /** 界园主题 通宝加成列表 */
  rogue5_copper_spec_items: ITopicSpecItem[];
  /** 黑流树海理想域 */
  rogue6_utopia_spec_items: ITopicSpecItem[];
  /** 黑流树海零件 */
  rogue6_scrap_spec_items: ITopicSpecItem[];
  /** 上面几份列表里用户改过的，键是条目 id。列表会按难度重建，重建以后从这里补回来 */
  specItemEdits: Record<string, SavedEdit>;
  /** 通用主题机制面板里选中的条目（rogue_1 / 2 / 3）；rogue_4 / 5 / 6 用上面各自的列表 */
  topicSpecItems: ITopicSpecItem[];
  /** 技能解包数据 */
  skill_table: Record<string, SkillData>;
  /** 模组解包数据 */
  uniequip_table: Record<string, UniEquipData>;
  /** 区域数据 */
  zones: Record<string, ZoneOfRogue>;
  /** 关卡基础数据 */
  stages: Record<RogueKey, StageOfRogue>;
  /** 关卡详细解包数据 */
  levels: Record<string, LevelData>;
  /** 渲染关卡列表 */
  renderStages: StageData[];
  /** 当前选中的关卡 */
  stageId: string;
  /** 简略关卡数据 */
  stageData: StageData;
  /** 关卡详细解包数据 */
  levelData: LevelData;
}

export interface SlicedCalcGameDataActions {
  setRogueInput: (rogueInput: RogueInput) => void;
  /** 设置肉鸽主题。带着存档的，用得了的部分换掉默认值。等关卡数据时又切了别的，这一次就作废，返回 false */
  setRogueKey: (rogueTopic: RogueTopic, saved?: SavedTopic) => Promise<boolean>;
  /** 从存档恢复主题。原样恢复了返回 true；有关卡数据取不到、只恢复了一部分的返回 false */
  restoreTopic: (rogueTopic: RogueTopic, saved?: SavedTopic) => Promise<boolean>;
  /**
   * 回到默认，存档也跟着清。主题、干员和练度、看哪一版结果不动。
   * 返回的函数把一切放回重置之前；没有重置成（等关卡数据时又切了别的）就没有返回
   */
  resetInputs: () => Promise<(() => void) | undefined>;
  /** 记下现在摆的一切。返回的函数把它们放回去 */
  captureInputs: () => () => void;
  /** 设置肉鸽难度 */
  setRogueDifficulty: (difficulty: number) => void;
  /** 设置肉鸽区域 */
  setRogueZone: (zone: string) => Promise<void>;
  /** 设置肉鸽层数 */
  setRogueLayer: (layer: string) => void;
  /** 设置肉鸽关卡 */
  setRogueStageId: (stageId: string) => Promise<void>;
  /** 设置肉鸽幕后加成 */
  setRogueTech: (tech: string) => void;
  /** 设置肉鸽思维负荷 */
  setRogueThoughtLoad: (thoughtLoad: RogueInput["rogue_4"]["thoughtLoad"]) => void;
  /** 设置肉鸽灵感 */
  setRogue4Inspiration: (inspiration?: string) => void;
  /** 设置肉鸽年代 */
  setRogue4Disaster: (disaster?: string) => void;
  /** 设置肉鸽岁时 */
  setRogue5Wraths: (wraths: string | string[]) => void;
  /** 设置肉鸽通宝 */
  setRogue5Coppers: (coppers: string | string[]) => void;
  /** 设置萨卡兹主题 年代加成列表 */
  setRogue4DisasterSpecItems: (callback: (disasters: ITopicSpecItem[]) => ITopicSpecItem[]) => void;
  /** 设置萨卡兹主题 灵感加成列表 */
  setRogue4InspirationSpecItems: (callback: (inspirations: ITopicSpecItem[]) => ITopicSpecItem[]) => void;
  /** 设置界园主题 岁时加成列表 */
  setRogue5WrathSpecItems: (callback: (wraths: ITopicSpecItem[]) => ITopicSpecItem[]) => void;
  /** 设置界园主题 通宝加成列表 */
  setRogue5CopperSpecItems: (callback: (coppers: ITopicSpecItem[]) => ITopicSpecItem[]) => void;
  /** 设置选中的理想域（传数组整体替换，传单个 id 则增删切换） */
  setRogue6Utopias: (utopias: string | string[]) => void;
  setRogue6UtopiaSpecItems: (callback: (utopias: ITopicSpecItem[]) => ITopicSpecItem[]) => void;
  setRogue6Scraps: (scraps: string | string[]) => void;
  setRogue6ScrapSpecItems: (callback: (scraps: ITopicSpecItem[]) => ITopicSpecItem[]) => void;
  /** 改一个机制的层数、勾选、停用（通用面板的除外） */
  editSpecItem: (id: string, edit: SavedEdit) => void;
  /** 设置肉鸽主题特殊效果列表 */
  setTopicSpecItems: (callback: (items: ITopicSpecItem[]) => ITopicSpecItem[]) => void;
}

export type CharSpecConfig = {
  /** 配置类型 */
  type: "switch" | "select";
  /** 配置名称（短） */
  label: string;
  /** 效果描述（长） */
  desc: string;
  /** 解锁条件 */
  unlockCondition: {
    phase: number;
    level: number;
  };
  /** 潜能要求 */
  requiredPotentialRank: number;
  /** 选项 */
  options: { key: string; value: number }[];
  /** 应用函数 */
  apply: (key: string, value: number, active: boolean) => CharSpec;
};

export type CharSpec = {
  active: boolean;
  label: string;
  key: string;
  value: number;
  blackboard: BlackboardData[];
};

export interface CharInput {
  /** 干员名称 */
  name: string;
  /** 干员精英化阶段选项 */
  phases: CharPhase[];
  /** 精英化等级 */
  phaseLevel: number;
  /** 干员精英化阶段 */
  phase: CharPhase;
  /** 干员等级，1 到当前阶段的满级。取白值用 `calcUtils/charUtils.ts` 的 `operatorAttributes` */
  level: number;
  /** 潜能 */
  potential: number;
  /** 技能键名 */
  skillKey: string;
  /** 技能选项 */
  skills: SkillData[];
  /** 技能等级选项 */
  skillLevels: { key: number; name: string }[];
  /** 技能等级 */
  skillLevel: number;
  /** 技能数据 */
  skill: SkillLevelData;
  /** 模组ID。练度不够、带不了的时候是「无模组」那一项 */
  uniEquipId: string;
  /** 用户选的模组。当前练度带不了也记着，回到可用的练度再带上 */
  wantedUniEquipId: string;
  /** 模组选项 */
  equips: UniEquipData[];
  /** 模组等级 */
  uniEquipLevel: number;
  /** 模组数据 */
  uniEquip?: UniEquipPhaseData;
  /** 模组名称 */
  uniEquipName: string;
  /** 干员属性额外修改 */
  attributeModifier: CharAttributeModifier;
  /** 是否为伺烛客 rogue_5限定 */
  candleHolder: boolean;
  /** 是否在化境地块上 */
  dygmnyTile: boolean;
  /** 干员特殊配置 */
  charSpec: CharSpec[];
}

export interface SlicedCalcCharState {
  /** 干员列表 */
  charList: CharData[];
  /** 当前选中的角色 */
  activeCharName: string;
  /** 干员解包数据 */
  charData: CharData;
  /** 干员属性额外修改 @deprecated */
  charsModifier: Record<string, CharAttributeModifier>;
  /** 干员特殊配置 */
  charSpecConfigs: CharSpecConfig[];
  /** 干员输入数据 */
  charInput: CharInput;
}

export interface SlicedCalcCharActions {
  addCharData: () => void;
  setCharData: (charData: CharData, i: number) => void;
  removeCharData: (i: number) => void;
  /** 设置当前选中的干员。`picked` 只在进页面时给：上次给这名干员选的场景选项和特殊配置 */
  setActiveCharName: (
    charName: string,
    skill_table: Record<string, SkillData>,
    uniequip_table: Record<string, UniEquipData>,
    picked?: Pick<CalculatorLocalState, "scenario" | "charSpec">,
  ) => void;
  /** 除了练度，都回到默认：手填的加成（每名干员的）、场景选项、特殊配置、伺烛客和化境地块 */
  resetOperator: () => void;
  /** 移除当前选中的干员 */
  removeActiveCharName: () => void;
  /** 设置干员属性额外修改 */
  setCharsModifier: (charName: string, modifier: CharAttributeModifier) => void;
  /** 设置精英化等级 */
  setPhaseLevel: (phaseLevel: string) => void;
  /** 设置干员等级，超出当前阶段范围的夹住 */
  setLevel: (level: number) => void;
  /** 设置潜能 */
  setPotential: (potential: string) => void;
  /** 设置技能键名 */
  setSkillKey: (skillKey: string) => void;
  /** 设置技能等级 */
  setSkillLevel: (skillLevel: string) => void;
  /** 设置模组ID */
  setUniEquipId: (uniEquipId: string) => void;
  /** 设置模组等级 */
  setUniEquipLevel: (uniEquipLevel: string) => void;
  /** 设置干员特殊配置 */
  setCharSpec: (label: string, key: string, value: number) => void;
  /** 设置是否为伺烛客 rogue_5限定 */
  setCandleHolder: (candleHolder: boolean) => void;
  /** 设置是否在化境地块上 */
  setDygmnyTile: (dygmnyTile: boolean) => void;
}

export interface SlicedCalcEnemyState {
  /** 敌人解包数据 */
  enemyData: EnemyData;
  /** 敌人基础面板 */
  enemyBase: EnemyInput;
  /** 敌人特殊配置 */
  enemyConfig: EnemySpecConfig;
  /** 敌人特殊配置数据 */
  enemySpec: EnemySpec;
  /** 敌人示意图 */
  enemyIllust: React.ReactNode;
  /** 敌人属性表达式 */
  enemyExpression: Record<string, ExpressionGroupNode>;
}

export interface SlicedCalcEnemyActions {
  /** 设置敌人解包数据，进行完成敌人数据计算与更新 */
  setEnemyData: (enemyData: EnemyData) => void;
  /** 直接设置敌人基础面板（仅木桩使用） */
  setEnemyBase: (enemyBase: EnemyInput) => void;
  /** 用户修改敌人特殊配置选项 */
  updateEnemySpec: (
    index: number,
    result: { label: string; key: string; blackboard: { bbKey: string; value: number }[] },
  ) => void;
  /** 设置敌人属性表达式，在多个显示敌人面板的组件中使用 */
  setEnemyExpression: (expression: Record<string, ExpressionGroupNode>) => void;
}

export interface SlicedCalcRelicState {
  /** 肉鸽藏品列表 */
  relicDataMap: Record<RogueKey, Record<string, RelicDataExt>>;
  /** 预处理后的藏品列表 */
  relicWrapperMap: Record<RogueKey, Record<string, RelicWrapper>>;
}

export interface SlicedCalcRelicActions {
  setRelicLayer: (id: string, layer: string) => string;
  updateRelic: (id: string, key: string, value: number | string | boolean) => void;
  updateRelics: (ids: string[], key: string, value: number | string | boolean) => void;
  setSelectedIds: (ids: string[]) => void;
  toggleRelicSelection: (id: string) => void;
  selectRelic: (id: string) => void;
  unselectRelic: (id: string) => void;
}

export type PanelAnalysis = Record<PanelPhase, BuffContext>;

export interface SlicedCalculatorState {
  /** 应用所有藏品加成上下文 */
  anyRelicContextMap: Record<RogueKey, BuffContext>;
  /** 全局加成上下文 */
  globalAnalysisResult: BuffContext;
  /** 仅有藏品的加成上下文 */
  relicAnalysisResult: BuffContext;
  /** 面板用的加成上下文，局内面板、技能面板各一份：要等触发的不在里面（`relics/on-panel.ts`） */
  panelAnalysis: PanelAnalysis;
  /** 计算结果 */
  calcOutput: CalculatorOutput;
  /** 后端计算伤害的状态。与公式的估算互不影响 */
  engineState: EngineState;
  /** 逐帧引擎的场景选项，**只记用户改过的**：键 → 值，换干员时清空。没改过的跟着清单的默认值走，完整的一份用 `resolveScenario` 算 */
  engineScenario: Record<string, ScenarioValue>;
  /** 逐帧引擎的清单：接了哪些技能、各有哪些场景选项。还没取到时是 null */
  engineCatalog: EngineCatalog | null;
}

/** 逐帧引擎的状态 */
export interface EngineState {
  /**
   * - waiting：还不能算。清单还没取到，或者干员、关卡的数据还没到
   * - catalogError：清单取不到，原因在 `error`。改回 waiting 就会重新取
   * - unsupported：这名干员的这个技能还没有接入
   * - computing：正在算。`result`、`error` 留着上一次的，等得久了界面才换掉
   * - ok：有结果
   * - error：这一次没有算出来，原因在 `error`
   * - outdated：页面版本和服务器不一致。进了这个状态就不再变，直到页面刷新
   */
  status: "waiting" | "catalogError" | "unsupported" | "computing" | "ok" | "error" | "outdated";
  result: EnginePublicResult | null;
  /** 给用户看的原因 */
  error: string | null;
}

export interface SlicedCalculatorActions {
  initStore: (gameDataStore: GameDataState) => void;
  setGlobalAnalysisResult: (context: BuffContext) => void;
  setRelicAnalysisResult: (relicAnalysisResult: BuffContext) => void;
  setPanelAnalysis: (analysis: PanelAnalysis) => void;
  setCalcOutput: (output: CalculatorOutput) => void;
  setEngineState: (engineState: EngineState) => void;
  setEngineScenario: (scenario: Record<string, ScenarioValue>) => void;
  setEngineCatalog: (catalog: EngineCatalog) => void;
  /** 更新全局加成上下文 */
  updateGlobalAnalysisResult: (input: {
    charInput: CharInput;
    charData: CharData;
    relics: (RelicDataExt & RelicWrapper)[];
  }) => BuffContext;
  resetStore: () => void;
}

export interface SlicedCalcUIState {
  /** 是否显示藏品选择器页面 */
  showRelics: boolean;
  /** 是否显示肉鸽主题特殊效果选择器页面 */
  showTopicSpec: boolean;
  /** 伤害结果看哪一版。用户选过的存在本地 */
  summaryTop: boolean;
  /** 手机上希望突出的一项，不改动计算输入 */
  preferredMetric: import("~/modules/Tool/DamageCalculator/scheme/metrics").Metric["key"];
  resultView: ResultViewMode;
  /** 上次存在本地的都放回来了。没放完之前不知道有没有选过干员，先不摆选干员的列表 */
  restored: boolean;
  /** 锁定对比的基准。没有锁定的是 null */
  baseline: Baseline | null;
}

/** 锁定时的一套方案和它的结果。结果不再重新算 */
export interface Baseline {
  scheme: Scheme;
  view: ResultView;
  /** 是公式估算的 */
  formula: boolean;
  /** 把页面上摆的换回这一套 */
  restore: () => void;
}

/** 伤害结果的两版：简洁、详细 */
export type ResultViewMode = "simple" | "detail";

export interface SlicedCalcUIActions {
  toggleShowRelics: () => void;
  toggleShowTopicSpec: () => void;
  setSummaryTop: (top: boolean) => void;
  setPreferredMetric: (key: SlicedCalcUIState["preferredMetric"]) => void;
  setResultView: (view: ResultViewMode) => void;
  setRestored: (restored: boolean) => void;
  setBaseline: (baseline: Baseline | null) => void;
}
