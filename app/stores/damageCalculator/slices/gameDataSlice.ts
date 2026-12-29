import { getRogue6BossVariant, syncRogue6BossRelics, getRogue6BossRelic } from "../calcUtils/rogue6Ending";
import type { DCalculatorState, RogueInput, SlicedCalcGameDataState } from "../calcTypes";
import type { SliceCreator, SlicedCalcGameDataActions } from "../calcTypes";
import { dummy, initialCalcGameDataState, initialEnemyState } from "../calcConstants";

import { getStageList, handleUpdateStageId } from "../calcUtils/gameDataUtils";
import { wrapRelicData } from "../calcUtils/relicUtils";
import { withoutInputs } from "../calcUtils/savedOperator";
import { cleanEdit, usableDummy, usableInput, usableMechanics, usableStageId } from "../calcUtils/savedTopic";
import { ALL_SPEC_LISTS, settleSpecItems, specListsOf, specListsWith, type SpecList } from "../calcUtils/specItems";
import { calculatorStorage } from "../localStorage";
import type { ITopicSpecItem } from "~/modules/Tool/DamageCalculator/TopicSpecSection/TopicSpecSelector";
import type { RogueKey, RogueTopic } from "~/types/gameData";
import {
  getDefaultLayerForStage,
  getDefaultLayerForZone,
} from "~/modules/Tool/DamageCalculator/EnemySection/enemyUtils";

/** 用户在页面上摆的一切，和跟着它们换的关卡、敌人数据。撤销重置时整份放回去 */
const INPUTS = [
  ...["activeCharName", "charData", "charInput", "charSpecConfigs", "charsModifier", "engineScenario"],
  ...["rogueInput", "renderStages", "stageId", "stageData", "levelData", "relicWrapperMap"],
  ...["enemyData", "enemyBase", "enemySpec", "enemyConfig", "enemyIllust"],
  ...["topicSpecItems", "specItemEdits", ...ALL_SPEC_LISTS],
] as (keyof DCalculatorState)[];

export const createGameDataSlice: SliceCreator<SlicedCalcGameDataState & SlicedCalcGameDataActions> = (set, get) => {
  let stageRequest = 0;
  /** 面板建好时的样子，用户还没改过 */
  const built: Partial<Record<SpecList, ITopicSpecItem[]>> = {};
  /** 从建好时的样子起，把用户改过的补上去。改过的清掉以后，这样才回得到默认 */
  const settleList = (state: DCalculatorState, list: SpecList) => {
    state[list] = built[list] ?? state[list];
    settleSpecItems(state, list);
  };
  /** 面板重建自己那份列表 */
  const rebuildList = (list: SpecList, action: string) => (callback: (items: ITopicSpecItem[]) => ITopicSpecItem[]) => {
    built[list] = callback(get()[list]);
    set((state) => settleList(state, list), undefined, action);
  };
  /** 把用户摆的一切换回那时候的样子。正在等的关卡数据作废 */
  const putBack = (before: DCalculatorState) => {
    ++stageRequest;
    set((state) => void Object.assign(state, Object.fromEntries(INPUTS.map((key) => [key, before[key]]))), undefined, "putBackInputs");
  };
  return ({
  ...initialCalcGameDataState,
  setRogue4DisasterSpecItems: rebuildList("rogue4_disaster_spec_items", "setRogue4DisasterSpecItems"),
  setRogue4InspirationSpecItems: rebuildList("rogue4_inspiration_spec_items", "setRogue4InspirationSpecItems"),
  setRogue5WrathSpecItems: rebuildList("rogue5_wrath_spec_items", "setRogue5WrathSpecItems"),
  setRogue6UtopiaSpecItems: rebuildList("rogue6_utopia_spec_items", "setRogue6UtopiaSpecItems"),
  setRogue6ScrapSpecItems: rebuildList("rogue6_scrap_spec_items", "setRogue6ScrapSpecItems"),
  setRogue5CopperSpecItems: rebuildList("rogue5_copper_spec_items", "setRogue5CopperSpecItems"),
  editSpecItem: (id, patch) =>
    set(
      (state) => {
        state.specItemEdits[id] = { ...state.specItemEdits[id], ...patch };
        for (const list of specListsWith(state, id)) settleList(state, list);
      },
      undefined,
      "editSpecItem",
    ),
  setTopicSpecItems: (callback) =>
    set(
      (state) => {
        state.topicSpecItems = callback(state.topicSpecItems);
      },
      undefined,
      "setTopicSpecItems",
    ),
  setRogueInput: (rogueInput: RogueInput) => {
    ++stageRequest;
    set(
      (state) => {
        state.rogueInput = rogueInput;
      },
      undefined,
      "setRogueInput",
    );
  },
  setRogueKey: async (rogueTopic: RogueTopic, saved) => {
    const request = ++stageRequest;
    const state = get();
    // 切换主题时使用默认值，不使用本地存储。进页面时才带着存档来
    const input = saved ? usableInput(rogueTopic, saved, state) : { ...initialCalcGameDataState.rogueInput[rogueTopic] };
    const rogueInput = { ...state.rogueInput, topic: rogueTopic, [rogueTopic]: input } as RogueInput;
    const renderStages = getStageList(state.zones, state.stages, rogueInput);
    const stageId = saved ? usableStageId(saved.stage, input.relics, renderStages, state.stages[rogueTopic]) : renderStages[0].id;
    const { stageData, levelData, levels, enemyData, enemyBase } = await handleUpdateStageId({
      rogueInput,
      stages: state.stages,
      levels: state.levels,
      relics: input.relics,
      stageId,
    });
    if (request !== stageRequest) return false;
    set(
      (state) => {
        state.rogueInput.topic = rogueTopic;
        // 整份换掉：主题专属的几项也要重置，不然上次的选择会继续参与计算
        Object.assign(state.rogueInput, { [rogueTopic]: input });
        state.renderStages = renderStages;
        state.stageId = stageId;
        state.stageData = stageData;
        state.levelData = levelData as never;
        state.levels = levels;
        // 换关先清掉上一名敌人的词条和插图，重新选中时再按新关卡填入。
        Object.assign(state, initialEnemyState, { enemyData, enemyBase });
        // 选中的主题机制和改过的地方属于上一个主题，切换时清掉
        state.topicSpecItems = saved ? usableMechanics(rogueTopic, saved, input.difficulty) : [];
        state.specItemEdits = Object.fromEntries(Object.entries(saved?.edits ?? {}).map(([id, edit]) => [id, cleanEdit(edit)]));
        for (const list of specListsOf(rogueTopic)) settleList(state, list);
      },
      undefined,
      "setRogueKey",
    );
    if (!saved) return true;

    const { relicWrapperMap, setRelicLayer, updateRelic, setEnemyData, setEnemyBase } = get();
    for (const id of input.relics) {
      const { layer, ...rest } = cleanEdit(saved.edits?.[id]);
      if (layer !== undefined && relicWrapperMap[rogueTopic][id].hasLayer) setRelicLayer(id, String(layer));
      for (const [key, value] of Object.entries(rest)) updateRelic(id, key, value);
    }
    const enemy = levelData?.enemies.find(({ id }) => id === saved.enemyName);
    if (!enemy) return true;
    if (enemy.id !== dummy.id) setEnemyData(enemy);
    else {
      // 没选敌人时存的也是木桩的 id，靠有没有这一项分清
      if (!saved.dummy) return true;
      const custom = usableDummy(enemy, saved.dummy);
      setEnemyData(custom.enemyData);
      setEnemyBase(custom.enemyBase);
    }
    get().enemyConfig.selects.forEach((select, index) => {
      const key = saved.enemySpec?.[index];
      if (key !== undefined && select.options.some((option) => String(option.key) === key)) get().updateEnemySpec(index, select.apply(key));
    });
    return true;
  },
  restoreTopic: async (rogueTopic, saved) => {
    // 存的那一关取不到，先换成这个区域的第一关，别的照样恢复；还不行就用默认的
    for (const attempt of [saved, saved && { ...saved, stage: "" }, undefined]) {
      try {
        await get().setRogueKey(rogueTopic, attempt);
        return attempt === saved;
      } catch (error) {
        console.error(error);
      }
    }
    return false;
  },
  resetInputs: async () => {
    const before = get();
    const { topic } = before.rogueInput;
    const saved = calculatorStorage.read();
    // 先换主题这一侧：取不到关卡会抛错，这时什么都还没动
    if (!(await before.setRogueKey(topic))) return;
    if (saved) calculatorStorage.write(withoutInputs(saved, topic));
    // 层数、勾选、停用记在每件藏品上，没选着的也要回到默认
    const relicWrapperMap = Object.fromEntries(
      Object.entries(before.relicWrapperMap).map(([key, wrappers]) => [
        key,
        Object.fromEntries(
          Object.entries(wrappers).map(([id, { disabled }]) => [id, { ...wrapRelicData(before.relicDataMap[key as RogueKey][id]), disabled }]),
        ),
      ]),
    );
    set((state) => void Object.assign(state, { relicWrapperMap }), undefined, "resetInputs");
    get().resetOperator();
    return () => {
      if (saved) calculatorStorage.write(saved);
      putBack(before);
    };
  },
  captureInputs: () => {
    const now = get();
    return () => putBack(now);
  },
  setRogueDifficulty: (difficulty) => {
    return set(
      (state) => {
        state.rogueInput[get().rogueInput.topic].difficulty = difficulty;

        // 当难度低于14时，为年代之刺与饮泣之刺取消年代印痕减伤
        // ⚠️ enemyData / enemySpec 初始均为 undefined（handleUpdateStageId 恒返回 enemyData: undefined，
        // 敌人须由用户手动选择），未选敌人就点难度选择器会 NPE，故必须判空
        const currentEnemyId = state.enemyData?.id;
        // 它们只有年代印痕这一条词条。不从 EnemySpecSelector 导入：它又导入 store，会绕成一圈
        const mark = state.enemyConfig?.selects[0];
        if (mark && currentEnemyId && state.enemySpec?.value && ["trap_760_skztzs", "enemy_2073_skzrck"].includes(currentEnemyId)) {
          state.enemySpec.value[0] = mark.apply(difficulty < 14 ? "0" : "0.5");
        }
      },
      undefined,
      "setRogueDifficulty",
    );
  },
  setRogueZone: async (zone) => {
    const request = ++stageRequest;
    const state = get();
    const rogueInput = JSON.parse(JSON.stringify(state.rogueInput));
    const rogueKey = rogueInput.topic as RogueKey;

    rogueInput[rogueKey].zone = zone;

    const renderStages = getStageList(state.zones, state.stages, rogueInput);
    const firstStage = renderStages[0].id;
    const variant = rogueKey === "rogue_6"
      ? getRogue6BossVariant(firstStage, rogueInput.rogue_6.relics.includes(getRogue6BossRelic(firstStage) ?? ""))
      : firstStage;
    const stageId = state.stages[rogueKey][variant] ? variant : firstStage;

    // 根据区域更新难度层数
    const newLayer = getDefaultLayerForZone(stageId, rogueInput, state.zones);
    rogueInput[rogueKey].layer = newLayer;

    const { stageData, levelData, levels, relics, enemyData, enemyBase } = await handleUpdateStageId({
      rogueInput,
      stages: state.stages,
      levels: state.levels,
      relics: state.rogueInput[rogueKey].relics,
      stageId,
    });
    if (request !== stageRequest) return;
    set(
      (state) => {
        state.rogueInput[rogueKey].zone = zone;
        state.rogueInput[rogueKey].layer = newLayer;
        state.renderStages = renderStages;
        state.stageId = stageId;
        state.stageData = stageData;
        state.levelData = levelData as never;
        state.levels = levels;
        state.rogueInput[rogueKey].relics = relics;
        // 换关先清掉上一名敌人的词条和插图，重新选中时再按新关卡填入。
        Object.assign(state, initialEnemyState, { enemyData, enemyBase });
      },
      undefined,
      "setRogueZone",
    );
  },
  setRogueLayer: (layer) => {
    const state = get();
    const rogueKey = state.rogueInput.topic as RogueKey;
    return set(
      (state) => {
        state.rogueInput[rogueKey].layer = layer;
      },
      undefined,
      "setRogueLayer",
    );
  },
  setRogueStageId: async (stageId) => {
    const request = ++stageRequest;
    const state = get();
    const rogueKey = state.rogueInput.topic as RogueKey;
    const bossRelic = rogueKey === "rogue_6" ? getRogue6BossRelic(stageId) : undefined;
    const { stageData, levelData, levels, relics, enemyData, enemyBase } = await handleUpdateStageId({
      rogueInput: state.rogueInput,
      stages: state.stages,
      levels: state.levels,
      relics: state.rogueInput[rogueKey].relics,
      stageId,
    });

    // 只让更新的导航或结局藏品选择取消请求；普通藏品变化不应丢掉关卡切换。
    const current = get();
    if (request !== stageRequest || get().rogueInput.topic !== rogueKey
      || get().stageId !== state.stageId
      || (bossRelic && current.rogueInput[rogueKey].relics.includes(bossRelic)
        !== state.rogueInput[rogueKey].relics.includes(bossRelic))) return;

    // 根据关卡更新难度层数
    const newLayer = getDefaultLayerForStage(stageId, current.rogueInput);
    const selectedEnemyId = current.enemyData?.id;
    const addedRelics = relics.filter(id => !state.rogueInput[rogueKey].relics.includes(id));

    set(
      (state) => {
        state.stageId = stageId;
        state.stageData = stageData;
        state.levelData = levelData as never;
        state.levels = levels;
        state.rogueInput[rogueKey].relics = rogueKey === "rogue_6"
          ? syncRogue6BossRelics(stageId, state.rogueInput[rogueKey].relics)
          : [...new Set([...state.rogueInput[rogueKey].relics, ...addedRelics])];
        // 换关先清掉上一名敌人的词条和插图，重新选中时再按新关卡填入。
        Object.assign(state, initialEnemyState, { enemyData, enemyBase });
        state.rogueInput[rogueKey].layer = newLayer;
      },
      undefined,
      "setRogueStageId",
    );
    const selectedEnemy = levelData?.enemies.find(enemy => enemy.id === selectedEnemyId);
    if (selectedEnemy) get().setEnemyData(selectedEnemy);
  },
  setRogueTech: (tech) =>
    set(
      (state) => {
        const rogueKey = state.rogueInput.topic;
        state.rogueInput[rogueKey].tech = tech;
      },
      undefined,
      "setRogueTech",
    ),
  setRogueThoughtLoad: (thoughtLoad: RogueInput["rogue_4"]["thoughtLoad"]) =>
    set(
      (state) => {
        state.rogueInput.rogue_4.thoughtLoad = thoughtLoad;
      },
      undefined,
      "setRogueThoughtLoad",
    ),
  setRogue4Inspiration: (inspiration) =>
    set(
      (state) => {
        state.rogueInput.rogue_4.inspiration = inspiration;
      },
      undefined,
      "setRogue4Inspiration",
    ),
  setRogue4Disaster: (disaster) =>
    set(
      (state) => {
        state.rogueInput.rogue_4.disaster = disaster;
      },
      undefined,
      "setRogue4Disaster",
    ),
  setRogue5Wraths: (wraths) =>
    set(
      (state) => {
        if (Array.isArray(wraths)) {
          state.rogueInput.rogue_5.wraths = wraths;
        } else {
          const updated = [...state.rogueInput.rogue_5.wraths];
          if (updated.includes(wraths)) updated.splice(updated.indexOf(wraths), 1);
          else updated.unshift(wraths);
          state.rogueInput.rogue_5.wraths = updated;
        }
      },
      undefined,
      "setRogueWraths",
    ),
  setRogue5Coppers: (coppers) =>
    set(
      (state) => {
        if (Array.isArray(coppers)) {
          state.rogueInput.rogue_5.coppers = coppers;
        } else {
          const updated = [...state.rogueInput.rogue_5.coppers];
          if (updated.includes(coppers)) updated.splice(updated.indexOf(coppers), 1);
          else updated.unshift(coppers);
          state.rogueInput.rogue_5.coppers = updated;
        }
      },
      undefined,
      "setRogueCoppers",
    ),
  setRogue6Utopias: (utopias) =>
    set(
      (state) => {
        if (Array.isArray(utopias)) {
          state.rogueInput.rogue_6.utopias = utopias;
        } else {
          const updated = [...state.rogueInput.rogue_6.utopias];
          if (updated.includes(utopias)) updated.splice(updated.indexOf(utopias), 1);
          else updated.unshift(utopias);
          state.rogueInput.rogue_6.utopias = updated;
        }
      },
      undefined,
      "setRogue6Utopias",
    ),
  setRogue6Scraps: (scraps) =>
    set(
      (state) => {
        if (Array.isArray(scraps)) {
          state.rogueInput.rogue_6.scraps = scraps;
        } else {
          const updated = [...state.rogueInput.rogue_6.scraps];
          if (updated.includes(scraps)) updated.splice(updated.indexOf(scraps), 1);
          else updated.unshift(scraps);
          state.rogueInput.rogue_6.scraps = updated;
        }
      },
      undefined,
      "setRogue6Scraps",
    ),
});
};
