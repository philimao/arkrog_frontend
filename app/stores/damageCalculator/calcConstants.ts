import {
  RogueTopic,
  type CharData,
  type EnemyData,
  type EnemyInput,
  type LevelData,
  type RelicDataExt,
  type RelicWrapper,
  type RogueKey,
  type StageData,
  type StageOfRogue,
  type ZoneOfRogue,
} from "~/types/gameData";
import type { CharInput, SlicedCalcRelicState } from "./calcTypes";
import type {
  DCalculatorState,
  SlicedCalcEnemyState,
  SlicedCalcGameDataState,
  SlicedCalcCharState,
  SlicedCalcUIState,
  SlicedCalculatorState,
} from "./calcTypes";
import { BuffContext, CalculatorHelper } from "~/modules/Tool/DamageCalculator/calculator";
import type { EnemySpec, EnemySpecConfig } from "~/modules/Tool/DamageCalculator/EnemySection/EnemySpecSelector";

export const dummy: EnemyInput = {
  id: "enemy_000_dummy",
  level: 0,
  name: "木桩",
  description: "木桩敌人，可以随意设置属性，面板不受收藏品影响",
  attributes: {
    maxHp: 0,
    atk: 0,
    def: 0,
    magicResistance: 0,
    blockCnt: 0,
    moveSpeed: 1.0,
    attackSpeed: 100.0,
    baseAttackTime: 1.0,
    epDamageResistance: 0,
    epResistance: 0,
    cost: 5,
    respawnTime: 5,
    hpRecoveryPerSec: 0,
    spRecoveryPerSec: 1,
    maxDeployCount: 1,
    massLevel: 0,
    baseForceLevel: 0,
    tauntLevel: 0,
    damageHitratePhysical: 0,
    damageHitrateMagical: 0,
    stunImmune: false,
    silenceImmune: false,
    sleepImmune: false,
    frozenImmune: false,
    levitateImmune: false,
    disarmedCombatImmune: false,
    fearedImmune: false,
    damageResistance: 0,
  },
  levelType: "NORMAL",
  rangedRadius: 0,
  applyWay: "MELEE",
  enemyTags: [],
};

export const initialCalcGameDataState: SlicedCalcGameDataState = {
  rogueInput: {
    topic: RogueTopic.ROGUE_6,
    // 默认取最高难度与点满的局外成长，与其它主题一致
    [RogueTopic.ROGUE_1]: {
      zone: "zone_1",
      layer: "layer_1",
      difficulty: 15,
      tech: "1.1",
      relics: [] as string[],
      stage: "",
      enemyName: "",
    },
    [RogueTopic.ROGUE_2]: {
      zone: "zone_1",
      layer: "layer_1",
      difficulty: 18,
      tech: "1.3",
      relics: [] as string[],
      stage: "",
      enemyName: "",
    },
    [RogueTopic.ROGUE_3]: {
      zone: "zone_1",
      layer: "layer_1",
      difficulty: 15,
      tech: "1.2",
      relics: [] as string[],
      stage: "",
      enemyName: "",
    },
    [RogueTopic.ROGUE_4]: {
      zone: "zone_5",
      layer: "layer_5",
      difficulty: 18,
      tech: "1.3",
      relics: [] as string[],
      stage: "",
      enemyName: "",
      thoughtLoad: "NORMAL",
    },
    [RogueTopic.ROGUE_5]: {
      zone: "zone_5",
      layer: "layer_5",
      // 界园【内容拓展·Ⅱ】后的最高难度与局外成长档位
      difficulty: 18,
      tech: "1.26",
      relics: [] as string[],
      stage: "",
      enemyName: "",
      wraths: [],
      coppers: [],
    },
    [RogueTopic.ROGUE_6]: {
      zone: "zone_1",
      layer: "layer_1",
      // 黑流树海 DLC1 默认难度与科技树加成
      difficulty: 16,
      tech: "1.2",
      relics: [] as string[],
      stage: "",
      enemyName: "",
      utopias: [] as string[],
      scraps: [] as string[],
    },
  },
  rogue4_disaster_spec_items: [],
  rogue4_inspiration_spec_items: [],
  rogue5_wrath_spec_items: [],
  rogue5_copper_spec_items: [],
  rogue6_utopia_spec_items: [],
  rogue6_scrap_spec_items: [],
  specItemEdits: {},
  topicSpecItems: [],
  skill_table: {},
  uniequip_table: {},
  zones: {} as Record<string, ZoneOfRogue>,
  stages: {} as Record<RogueKey, StageOfRogue>,
  levels: {},
  renderStages: [],
  stageId: "",
  stageData: undefined as unknown as StageData,
  levelData: undefined as unknown as LevelData,
};

export const initialCalculatorState: SlicedCalculatorState = {
  anyRelicContextMap: {} as Record<string, BuffContext>,
  relicAnalysisResult: CalculatorHelper.createAdditionContext(),
  globalAnalysisResult: CalculatorHelper.createAdditionContext(),
  panelAnalysis: {
    base: CalculatorHelper.createAdditionContext(),
    skill: CalculatorHelper.createAdditionContext(),
  },
  calcOutput: CalculatorHelper.createCalculatorOutput(),
  engineState: { status: "waiting", result: null, error: null },
  engineScenario: {},
  engineCatalog: null,
};

export const intialCalcCharState: SlicedCalcCharState = {
  activeCharName: "",
  charList: [],
  charsModifier: {},
  charData: undefined as unknown as CharData,
  charInput: undefined as unknown as CharInput,
  charSpecConfigs: [],
};

export const initialEnemyState: SlicedCalcEnemyState = {
  enemyBase: dummy,
  enemyData: undefined as unknown as EnemyData,
  enemySpec: undefined as unknown as EnemySpec,
  enemyIllust: undefined as unknown as React.ReactNode,
  enemyConfig: undefined as unknown as EnemySpecConfig,
  enemyExpression: {},
};

export const initialCalcUIState: SlicedCalcUIState = {
  showRelics: false,
  showTopicSpec: false,
  summaryTop: false,
  preferredMetric: "main",
  resultView: "simple",
  restored: false,
  baseline: null,
};

export const initialRelicState: SlicedCalcRelicState = {
  relicDataMap: {} as Record<RogueKey, Record<string, RelicDataExt>>,
  relicWrapperMap: {} as Record<RogueKey, Record<string, RelicWrapper>>,
};

export const initialState: DCalculatorState = {
  ...initialCalcGameDataState,
  ...initialCalculatorState,
  ...intialCalcCharState,
  ...initialEnemyState,
  ...initialRelicState,
  ...initialCalcUIState,
};
