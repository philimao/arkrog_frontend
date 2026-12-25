import { useMemo, useEffect } from "react";
import { useDamageCalculatorStore } from "~/stores/damageCalculatorStore";
import { RogueTopic, type CalculatorInput } from "~/types/gameData";
import { calculator } from "./calculator";
// import { printRelicsInfo } from "./debug/print-relics-info";
import { CalculatorHelper } from "./helper";
import { ExpressionUtil } from "./expression-util";
import { calculatorStorage, createBaseState } from "~/stores/damageCalculator/localStorage";
import type { EngineState } from "~/stores/damageCalculator/calcTypes";
import { useShallow } from "zustand/react/shallow";
import { useGameDataStore } from "~/stores/gameDataStore";
import type { ITopicSpecItem } from "../TopicSpecSection/TopicSpecSelector";
import { getTopicConfig } from "../topics";
import { hasFormula } from "../skill-status";
import { panelRelics, type PanelPhase } from "../relics/on-panel";
import { buildEngineInput, findCharId } from "../engine-client/adapter";
import { cancelEngineRun, EngineRequestError, loadEngineCatalog, runEngineLatest } from "../engine-client/client";
import { resolveScenario, scenarioOptionsOf } from "../engine-client/scenario";
let localStateInited = false;

/** 引擎出错时放进 `engineState` 的内容 */
function engineFailure(error: unknown, status: "error" | "catalogError"): EngineState {
  if (!(error instanceof EngineRequestError)) return { status, result: null, error: "这次算不出来" };
  return { status: error.isVersionMismatch ? "outdated" : status, result: null, error: error.message };
}

export default function CalcCenter() {
  const { skill_table, uniequip_table, character_table, token_table } = useGameDataStore();
  const {
    stageId,
    charData,
    charInput,
    rogue4_inspiration_spec_items,
    rogue4_disaster_spec_items,
    rogue5_wrath_spec_items,
    rogue5_copper_spec_items,
    rogue6_utopia_spec_items,
    rogue6_scrap_spec_items,
    topicSpecItems: genericTopicSpecItems,
    stageData,
    rogueInput,
    enemyBase,
    enemyData,
    levelData,
    enemySpec,
    globalAnalysisResult,
    engineScenario,
    engineCatalog,
    resultView,
    setResultView,
    setEngineCatalog,
    setEngineState,
    setRogueKey,
    setRelicAnalysisResult,
    setCalcOutput,
    setGlobalAnalysisResult,
    setPanelAnalysis,
    setEnemyExpression,
    setActiveCharName,
  } = useDamageCalculatorStore();
  const selectedIds = useDamageCalculatorStore(useShallow((state) => state.rogueInput[state.rogueInput.topic].relics));
  const relicWrappers = useDamageCalculatorStore((state) => state.relicWrapperMap[state.rogueInput.topic]);
  const relicData = useDamageCalculatorStore((state) => state.relicDataMap[state.rogueInput.topic]);

  /** 选择的藏品 */
  const selectedRelics = useMemo(() => {
    return selectedIds
      .map((id) => relicWrappers[id])
      .filter((r) => r?.userActive)
      .map((relicWrapper) => ({
        ...relicData[relicWrapper.id],
        ...relicWrapper,
      }));
  }, [relicData, relicWrappers, selectedIds]);

  /** 主题加成列表 */
  const topicSpecItems = useMemo(() => {
    if (rogueInput.topic === RogueTopic.ROGUE_5) {
      const wraths = rogueInput.rogue_5.wraths.map((id) => rogue5_wrath_spec_items.find((item) => item.id === id)!);
      const coppers = rogueInput.rogue_5.coppers.map((id) => rogue5_copper_spec_items.find((item) => item.id === id)!);
      return [...wraths, ...coppers].filter((item) => item?.userActive) as ITopicSpecItem[];
    }
    if (rogueInput.topic === RogueTopic.ROGUE_4) {
      const inspiration = rogue4_inspiration_spec_items.find((item) => item.id === rogueInput.rogue_4.inspiration);
      const disaster = rogue4_disaster_spec_items.find((item) => item.id === rogueInput.rogue_4.disaster);
      return [inspiration, disaster].filter((item) => item?.userActive) as ITopicSpecItem[];
    }
    if (rogueInput.topic === RogueTopic.ROGUE_6) {
      const utopias = rogueInput.rogue_6.utopias.map(
        (id) => rogue6_utopia_spec_items.find((item) => item.id === id)!,
      );
      const scraps = rogueInput.rogue_6.scraps.map((id) => rogue6_scrap_spec_items.find((item) => item.id === id)!);
      return [...utopias, ...scraps].filter((item) => item?.userActive) as ITopicSpecItem[];
    }
    // 其余主题用通用面板：选中的条目直接存在 topicSpecItems 里
    if (getTopicConfig(rogueInput.topic)?.mechanics) {
      return genericTopicSpecItems.filter((item) => item.userActive);
    }
    return [];
  }, [
    genericTopicSpecItems,
    rogue4_disaster_spec_items,
    rogue4_inspiration_spec_items,
    rogue5_copper_spec_items,
    rogue5_wrath_spec_items,
    rogue6_utopia_spec_items,
    rogue6_scrap_spec_items,
    rogueInput,
  ]);

  /** 计算全局Buff上下文 */
  useEffect(() => {
    const analyze = (relics: typeof selectedRelics, mechanics: ITopicSpecItem[]) => {
      let buffContext;
      // 干员养成加成
      if (charInput) {
        buffContext = CalculatorHelper.analyzeChar({
          charInput,
          charData: charData,
        });
      }
      // 藏品加成
      buffContext = CalculatorHelper.analyzeRelics(
        {
          charInput: charInput,
          charData,
          relics,
          enemyData: enemyData,
          stageData,
        },
        buffContext,
      );
      // 肉鸽难度加成
      buffContext = CalculatorHelper.analyzeRogueDifficulty({ rogueInput, enemyData }, buffContext);
      // 肉鸽主题加成（年代、灵感、密文板）
      buffContext = CalculatorHelper.analyzeTopicSpec(
        { topicSpecItems: mechanics, enemyData: enemyData, charData, charInput, stageData },
        buffContext,
      );
      // 敌人特殊配置加成
      return CalculatorHelper.analyzeEnemySpec({ enemySpec, enemyData, stageData, levelData }, buffContext);
    };
    setGlobalAnalysisResult(analyze(selectedRelics, topicSpecItems));
    // 面板只算刚部署完就有的，要等触发的不算
    const mechanics = topicSpecItems as unknown as typeof selectedRelics;
    const panelOf = (phase: PanelPhase) =>
      analyze(panelRelics(selectedRelics, phase), panelRelics(mechanics, phase) as unknown as ITopicSpecItem[]);
    setPanelAnalysis({ base: panelOf("base"), skill: panelOf("skill") });
  }, [
    charData,
    charInput,
    enemyData,
    enemySpec,
    levelData,
    rogueInput,
    selectedRelics,
    setGlobalAnalysisResult,
    setPanelAnalysis,
    stageData,
    topicSpecItems,
  ]);

  /** 用于展示Buff一览的加成, 区别在于不包含干员养成加成 */
  useEffect(() => {
    let buffPanelContext = CalculatorHelper.analyzeRelics({
      charInput: charInput,
      charData,
      relics: selectedRelics,
      enemyData: enemyData,
      stageData,
    });
    buffPanelContext = CalculatorHelper.analyzeRogueDifficulty({ rogueInput, enemyData }, buffPanelContext);
    buffPanelContext = CalculatorHelper.analyzeTopicSpec(
      { topicSpecItems: topicSpecItems, enemyData: enemyData, charData, charInput, stageData },
      buffPanelContext,
    );
    buffPanelContext = CalculatorHelper.analyzeEnemySpec({ enemySpec }, buffPanelContext);

    setRelicAnalysisResult(buffPanelContext);
  }, [
    charData,
    charInput,
    enemyData,
    enemySpec,
    rogueInput,
    selectedRelics,
    setRelicAnalysisResult,
    stageData,
    topicSpecItems,
  ]);

  /** 当敌人数据或buff上下文变化时，计算敌人属性表达式 */
  useEffect(() => {
    if (!globalAnalysisResult) return;
    let expression;
    if (enemyBase.name === "木桩") {
      expression = {};
    } else {
      expression = {
        moveSpeed: ExpressionUtil.enemy_final_move_speed({ enemyBase, context: globalAnalysisResult }),
        maxHp: ExpressionUtil.enemy_final_max_hp({ enemyBase, context: globalAnalysisResult }),
        atk: ExpressionUtil.enemy_final_atk({ enemyBase, context: globalAnalysisResult }),
        def: ExpressionUtil.enemy_final_def({ enemyBase, context: globalAnalysisResult }),
        magicResistance: ExpressionUtil.enemy_final_magic_resistance({ enemyBase, context: globalAnalysisResult }),
        epResistance: ExpressionUtil.enemy_final_ep_resistance({ enemyBase, context: globalAnalysisResult }),
        epDamageResistance: ExpressionUtil.enemy_final_ep_damage_resistance({
          enemyBase,
          context: globalAnalysisResult,
        }),
        damageResistance: ExpressionUtil.enemy_final_physical_magic_resistance({
          enemyBase,
          context: globalAnalysisResult,
        }),
      };
    }
    setEnemyExpression(expression);
  }, [enemyBase, globalAnalysisResult, setEnemyExpression]);

  /** 计算敌人属性，仅在当前计算组件中计算与使用，不储存到store中 */
  const enemyInput = useMemo(() => {
    if (!globalAnalysisResult) return;
    return CalculatorHelper.calculateEnemyAttr({
      enemyBase,
      context: globalAnalysisResult,
    });
  }, [enemyBase, globalAnalysisResult]);

  /** 计算器核心计算 */
  useEffect(() => {
    if (!charInput || !globalAnalysisResult || !enemyInput) return;
    const buffContext = globalAnalysisResult;
    const input: CalculatorInput = {
      charInput: {
        ...charInput,
        // 局外面板
        attribute: CalculatorHelper.calculateOutsidePanel({ charInput: charInput, context: buffContext }),
      },
      enemyInput,
      charData: charData, // 干员解包原始数据
      enemyData: enemyData, // 敌人解包原始数据
      relics: selectedRelics, // 有效藏品列表
      rogueInput,
      buffContext,
    };
    // 公式路径没有实现的技能（`black-list.ts`）不跑脚本，给全 0：脚本里这些分支有的是空的，有的会落进别的技能的分支（维什戴尔 1），
    // 有的是照搬别的干员的（莱伊 3），算出来的数没有意义。全是 0 的，页面上不显示公式估算
    const calcResult = hasFormula(charData.name, charInput.skillKey) ? calculator(input) : CalculatorHelper.createCalculatorOutput();
    // 标准打印
    CalculatorHelper.print(input, calcResult);
    // printRelicsInfo({
    //   charInput: {
    //     ...charInput,
    //     // 局外面板
    //     attribute: CalculatorHelper.calculateOutsidePanel({ charInput: charInput, context: buffContext }),
    //   },
    //   enemyInput: enemyInput,
    //   charData: charData, // 干员解包原始数据
    //   enemyData: enemyData, // 敌人解包原始数据
    //   relics: selectedRelics, // 有效藏品列表
    //   rogueInput,
    //   buffContext,
    // });
    // 计算结果
    setCalcOutput(calcResult);
  }, [charData, charInput, enemyData, enemyInput, globalAnalysisResult, rogueInput, selectedRelics, setCalcOutput]);

  /** 取引擎的清单：接了哪些技能、各有哪些场景选项。取过就不再取；失败后不自动再取，界面上的「重试」把状态改回 waiting */
  const needCatalog = useDamageCalculatorStore((state) => !state.engineCatalog && state.engineState.status === "waiting");
  useEffect(() => {
    if (!needCatalog) return;
    let stale = false;
    loadEngineCatalog().then(
      (catalog) => {
        if (!stale) setEngineCatalog(catalog);
      },
      (error: unknown) => {
        if (stale) return;
        console.error("取不到逐帧引擎的清单", error);
        setEngineState(engineFailure(error, "catalogError"));
      },
    );
    return () => {
      stale = true;
    };
  }, [needCatalog, setEngineCatalog, setEngineState]);

  /**
   * 请求后端计算伤害，是页面上的主结果；给不出数时才摆公式的。两边各算各的。
   * 没有接入的干员、适配或计算出错，都只影响引擎那一栏，不能连累公式计算：这时要靠它给个估算。
   */
  useEffect(() => {
    // 清单还没到，不知道接没接入，等到了再判断；版本不符的，刷新页面之前不用再算
    if (!engineCatalog || useDamageCalculatorStore.getState().engineState.status === "outdated") return;
    // 干员数据还没到，说不上接没接入
    if (!charInput || !charData) {
      setEngineState({ status: "waiting", result: null, error: null });
      return;
    }
    const charId = findCharId(character_table, charData);
    // 先判断这个技能接没接入，再取数：适配层只在接入的干员上验证过
    // 敌人是木桩时 enemyData 为空，公式路径也是这样传的
    const engineOperator = engineCatalog.operators.find(({ id }) => id === charId);
    if (!charId || !engineOperator?.skills.some(({ id }) => id === charInput.skillKey)) {
      setEngineState({ status: "unsupported", result: null, error: null });
      return;
    }
    if (!stageData || !levelData) {
      setEngineState({ status: "waiting", result: null, error: null });
      return;
    }
    // 输入变了或组件卸载后，还在路上的结果作废，不能把旧数盖回来
    let stale = false;
    const fail = (error: unknown) => {
      if (stale) return;
      console.error("逐帧引擎出错", error);
      setEngineState(engineFailure(error, "error"));
    };
    try {
      const input = buildEngineInput({
        charId,
        charInput,
        charData,
        enemyData,
        enemyBase,
        stageData,
        levelData,
        rogueInput,
        enemySpec,
        relics: selectedRelics,
        topicSpecItems,
        dataVersion: "",
        tokenTable: token_table,
        skillTable: skill_table,
        tokenIds: engineOperator.tokenIds,
        scenario: resolveScenario(scenarioOptionsOf(engineCatalog, charInput.skillKey), engineScenario, charData.position),
      });
      // 先留着上一次的结果或原因，免得每改一次输入就闪一下
      const { result, error } = useDamageCalculatorStore.getState().engineState;
      setEngineState({ status: "computing", result, error });
      runEngineLatest(input).then((result) => {
        if (!stale && result) setEngineState({ status: "ok", result, error: null });
      }, fail);
    } catch (error) {
      fail(error);
    }
    return () => {
      stale = true;
      cancelEngineRun();
    };
  }, [
    character_table,
    charData,
    charInput,
    enemyBase,
    enemyData,
    enemySpec,
    engineCatalog,
    engineScenario,
    levelData,
    rogueInput,
    selectedRelics,
    setEngineState,
    skill_table,
    stageData,
    token_table,
    topicSpecItems,
  ]);

  /** 保存状态到本地 */
  useEffect(() => {
    if (!localStateInited) return;
    // console.log("setRogueTopic", rogueInput);
    const localState = calculatorStorage.read() || createBaseState();
    localState.charName = charInput?.name;

    // 保存当前干员状态
    if (charInput) {
      localState.charStates[charInput.name] = {
        name: charInput.name,
        phaseLevel: charInput.phaseLevel,
        level: charInput.level,
        skillKey: charInput.skillKey,
        skillLevel: charInput.skillLevel,
        potential: charInput.potential,
        uniEquipId: charInput.wantedUniEquipId,
        uniEquipLevel: charInput.uniEquipLevel,
        candleHolder: charInput.candleHolder,
        dygmnyTile: charInput.dygmnyTile,
      };
    }

    localState.resultView = resultView;
    localState.topic = rogueInput.topic as RogueTopic;
    // 保存萨卡兹肉鸽主题状态
    if (localState.topic === RogueTopic.ROGUE_4) {
      localState.rougeTopic[RogueTopic.ROGUE_4] = {
        tech: rogueInput[localState.topic].tech,
        difficulty: rogueInput[localState.topic].difficulty,
        zone: rogueInput[localState.topic].zone,
        stage: stageId,
        enemyName: enemyBase.id,
        relics: selectedIds,
        thoughtLoad: rogueInput[localState.topic].thoughtLoad,
        inspiration: rogueInput[localState.topic].inspiration,
        disaster: rogueInput[localState.topic].disaster,
        layer: rogueInput[localState.topic].layer,
      };
    }
    // 保存界园肉鸽主题状态
    if (localState.topic === RogueTopic.ROGUE_5) {
      localState.rougeTopic[RogueTopic.ROGUE_5] = {
        tech: rogueInput[localState.topic].tech,
        difficulty: rogueInput[localState.topic].difficulty,
        zone: rogueInput[localState.topic].zone,
        stage: stageId,
        enemyName: enemyBase.id,
        relics: selectedIds,
        wraths: rogueInput[localState.topic].wraths,
        coppers: rogueInput[localState.topic].coppers,
        layer: rogueInput[localState.topic].layer,
      };
    }
    // 保存傀影 / 水月 / 萨米主题状态（没有主题专属字段）
    if (
      localState.topic === RogueTopic.ROGUE_1 ||
      localState.topic === RogueTopic.ROGUE_2 ||
      localState.topic === RogueTopic.ROGUE_3
    ) {
      localState.rougeTopic[localState.topic] = {
        tech: rogueInput[localState.topic].tech,
        difficulty: rogueInput[localState.topic].difficulty,
        zone: rogueInput[localState.topic].zone,
        stage: stageId,
        enemyName: enemyBase.id,
        relics: selectedIds,
        layer: rogueInput[localState.topic].layer,
      };
    }
    // 保存黑流树海肉鸽主题状态
    if (localState.topic === RogueTopic.ROGUE_6) {
      localState.rougeTopic[RogueTopic.ROGUE_6] = {
        tech: rogueInput[localState.topic].tech,
        difficulty: rogueInput[localState.topic].difficulty,
        zone: rogueInput[localState.topic].zone,
        stage: stageId,
        enemyName: enemyBase.id,
        relics: selectedIds,
        utopias: rogueInput[localState.topic].utopias,
        scraps: rogueInput[localState.topic].scraps,
        layer: rogueInput[localState.topic].layer,
      };
    }
    calculatorStorage.write(localState);
  }, [charInput, enemyBase, resultView, rogueInput, stageId, selectedIds]);

  /** 初始化从本地恢复状态 */
  useEffect(() => {
    if (localStateInited) return;
    // 主题异步操作等待
    async function init() {
      const localState = calculatorStorage.read();
      // 要在下面开始保存之前读回来，不然会被默认的盖掉
      if (localState?.resultView === "detail") setResultView("detail");
      // 如果本地有保存的主题，则设置为当前主题
      if (localState && localState.topic) {
        await setRogueKey(localState.topic);
      }
      // 如果本地有保存的干员，则设置为当前干员
      if (localState && localState.charName) {
        setActiveCharName(localState.charName, skill_table, uniequip_table);
      }
      localStateInited = true;
    }
    init().then();
  }, []);

  return null;
}
