import { BuffContext, CalculatorHelper } from "~/modules/Tool/DamageCalculator/calculator";
import type { SliceCreator, SlicedCalculatorActions, SlicedCalculatorState } from "../calcTypes";
import { initialCalculatorState } from "../calcConstants";
import { getRelicWrappers } from "../calcUtils/relicUtils";
import { getRelicsData } from "../calcUtils/relicUtils";
import { getStageList, handleUpdateStageId } from "../calcUtils/gameDataUtils";
import type { RelicDataExt, RelicWrapper, RogueKey } from "~/types/gameData";
import { applyAnyRelics } from "~/modules/Tool/DamageCalculator/calculator/debug/print-relics-info";
import { getDisabledRelicIds } from "~/modules/Tool/DamageCalculator/relics/availability";

export const createCalculaotrSlice: SliceCreator<SlicedCalculatorState & SlicedCalculatorActions> = (set, get) => {
  let initRequest = 0;
  return ({
  ...initialCalculatorState,
  initStore: async (gameDataStore) => {
    console.log("initStore", gameDataStore);
    const request = ++initRequest;
    const { character_table, skill_table, uniequip_table, topics, zones, stages } = gameDataStore;
    const { rogueInput } = get();
    // const allowCharNames = Object.keys(
    //   import.meta.glob("/app/modules/Tool/DamageCalculator/calculator/charImpl/**/*.ts"),
    // ).map((filename) => filename.split("/").pop()?.split(".")[0]);
    const allowCharNames = Object.values(character_table).map((charData) => charData.name);
    /** 有效干员列表 */
    const charList = Object.values(character_table).filter((charData) => {
      return !["TOKEN", "TRAP"].includes(charData.profession) && allowCharNames.includes(charData.name);
    });
    /** 初始化藏品数据 */
    const relicDataMap: Record<RogueKey, Record<string, RelicDataExt>> = {} as never;
    /** 初始化藏品状态 */
    const relicWrapperMap: Record<RogueKey, Record<string, RelicWrapper>> = {} as never;
    /** 应用所有藏品加成上下文 */
    const anyRelicContextMap: Record<string, BuffContext> = {} as never;
    /** 遍历肉鸽主题 */
    for (const topicId of Object.keys(topics)) {
      const relicsData = getRelicsData(gameDataStore.relics, gameDataStore.items, topicId as RogueKey);
      const relicWrappers = getRelicWrappers(relicsData);
      const relicList = Object.entries(relicWrappers).map(([id, relicWrapper]) => ({
        ...relicsData[id],
        ...relicWrapper,
      }));
      const anyRelicContext = applyAnyRelics(relicList);
      for (const id of getDisabledRelicIds(relicList, anyRelicContext)) relicWrappers[id].disabled = true;
      anyRelicContextMap[topicId as RogueKey] = anyRelicContext;
      relicDataMap[topicId as RogueKey] = relicsData;
      relicWrapperMap[topicId as RogueKey] = relicWrappers;
      if (import.meta.env.DEV && ["rogue_4", "rogue_5"].includes(topicId)) {
        CalculatorHelper.printAdditionContext(anyRelicContext, relicList);
      }
    }
    /** 渲染关卡列表 */
    const renderStages = getStageList(zones, stages, rogueInput);
    /** 初始化关卡 */
    const stageId = renderStages[0].id;
    const { stageData, levelData, levels, relics, enemyData, enemyBase } = await handleUpdateStageId({
      rogueInput,
      stages,
      levels: {},
      relics: [],
      stageId,
    });
    // 等关卡数据的时候又进了一次页面：以后一次为准
    if (request !== initRequest) return;
    set(
      (state) => {
        // 初始化干员列表
        state.charList = charList;
        // 初始化藏品列表
        state.relicDataMap = relicDataMap;
        // 初始化藏品映射
        state.relicWrapperMap = relicWrapperMap;
        // 初始化解包数据
        state.skill_table = skill_table; // 重复储存，方便后续使用，考虑是否需要优化
        state.uniequip_table = uniequip_table;
        // 初始化关卡
        state.zones = zones;
        state.stages = stages;
        state.renderStages = renderStages;
        state.stageId = stageId;
        state.stageData = stageData;
        state.levelData = levelData as never;
        state.levels = levels;
        state.rogueInput[rogueInput.topic].relics = relics;
        // 初始化敌人
        state.enemyData = enemyData as never;
        state.enemyBase = enemyBase;
      },
      undefined,
      "initStore",
    );
  },
  resetStore: () => {
    console.log("resetStore");
    // set(() => initialCalculatorState, undefined, "resetStore");
  },
  setRelicAnalysisResult: (relicAnalysisResult: BuffContext) =>
    set(
      (state) => {
        state.relicAnalysisResult = relicAnalysisResult;
      },
      undefined,
      "setRelicAnalysisResult",
    ),
  setPanelAnalysis: (analysis) => {
    set(
      (state) => {
        state.panelAnalysis = analysis;
      },
      undefined,
      "setPanelAnalysis",
    );
  },
  setGlobalAnalysisResult: (context) => {
    set(
      (state) => {
        state.globalAnalysisResult = context;
      },
      undefined,
      "setGlobalAnalysisResult",
    );
  },
  updateGlobalAnalysisResult: (input) => {
    const { stageData, enemyData, rogueInput } = get();
    const { charInput, charData, relics } = input;
    let globalContext = CalculatorHelper.createAdditionContext();
    // 干员养成加成
    if (charInput) {
      globalContext = CalculatorHelper.analyzeChar({
        charInput: input.charInput,
        charData: input.charData,
      });
    }
    // 藏品加成
    globalContext = CalculatorHelper.analyzeRelics(
      {
        charInput,
        charData,
        relics,
        enemyData: enemyData,
        stageData,
      },
      globalContext,
    );
    globalContext = CalculatorHelper.analyzeRogueDifficulty(
      {
        rogueInput,
        enemyData,
      },
      globalContext,
    );
    let panelContext = CalculatorHelper.createAdditionContext();
    panelContext = CalculatorHelper.analyzeRelics(
      {
        charInput,
        charData,
        relics,
        enemyData: enemyData,
        stageData,
      },
      panelContext,
    );
    panelContext = CalculatorHelper.analyzeRogueDifficulty(
      {
        rogueInput,
        enemyData,
      },
      panelContext,
    );
    console.log("globalContext", globalContext);
    console.log("panelContext", panelContext);
    set((state) => {
      state.globalAnalysisResult = globalContext;
      state.relicAnalysisResult = panelContext;
    });
    return globalContext;
  },
  setCalcOutput: (output) => {
    set(
      (state) => {
        state.calcOutput = output;
      },
      undefined,
      "setCalcOutput",
    );
  },
  setEngineState: (engineState) => {
    const { status, result, error } = get().engineState;
    // 版本不符只有刷新页面才能好，别的状态不能盖掉它
    if (status === "outdated") return;
    // 没有变化就不写：不支持的干员之间切换、连续改输入时会反复设成同一个状态
    if (engineState.status === status && engineState.result === result && engineState.error === error) return;
    set(
      (state) => {
        state.engineState = engineState;
      },
      undefined,
      "setEngineState",
    );
  },
  setEngineScenario: (scenario) => {
    set(
      (state) => {
        state.engineScenario = scenario;
      },
      undefined,
      "setEngineScenario",
    );
  },
  setEngineCatalog: (catalog) => {
    set(
      (state) => {
        state.engineCatalog = catalog;
      },
      undefined,
      "setEngineCatalog",
    );
  },
});
};
