import { getRogue6BossVariant, syncRogue6BossRelics, getRogue6BossRelic } from "../calcUtils/rogue6Ending";
import type { RogueInput, SlicedCalcGameDataState } from "../calcTypes";
import type { SliceCreator, SlicedCalcGameDataActions } from "../calcTypes";
import { initialCalcGameDataState } from "../calcConstants";

import { getStageList, handleUpdateStageId } from "../calcUtils/gameDataUtils";
import { RogueTopic, type RogueKey } from "~/types/gameData";
import {
  getDefaultLayerForStage,
  getDefaultLayerForZone,
} from "~/modules/Tool/DamageCalculator/EnemySection/enemyUtils";

export const createGameDataSlice: SliceCreator<SlicedCalcGameDataState & SlicedCalcGameDataActions> = (set, get) => {
  let stageRequest = 0;
  return ({
  ...initialCalcGameDataState,
  setRogue4DisasterSpecItems: (callback) =>
    set(
      (state) => {
        state.rogue4_disaster_spec_items = callback(state.rogue4_disaster_spec_items);
      },
      undefined,
      "setRogue4DisasterSpecItems",
    ),
  setRogue4InspirationSpecItems: (callback) =>
    set(
      (state) => {
        state.rogue4_inspiration_spec_items = callback(state.rogue4_inspiration_spec_items);
      },
      undefined,
      "setRogue4InspirationSpecItems",
    ),
  setRogue5WrathSpecItems: (callback) =>
    set(
      (state) => {
        state.rogue5_wrath_spec_items = callback(state.rogue5_wrath_spec_items);
      },
      undefined,
      "setRogue5WrathSpecItems",
    ),
  setRogue6UtopiaSpecItems: (callback) =>
    set(
      (state) => {
        state.rogue6_utopia_spec_items = callback(state.rogue6_utopia_spec_items);
      },
      undefined,
      "setRogue6UtopiaSpecItems",
    ),
  setRogue6ScrapSpecItems: (callback) =>
    set(
      (state) => {
        state.rogue6_scrap_spec_items = callback(state.rogue6_scrap_spec_items);
      },
      undefined,
      "setRogue6ScrapSpecItems",
    ),
  setRogue5CopperSpecItems: (callback) =>
    set(
      (state) => {
        state.rogue5_copper_spec_items = callback(state.rogue5_copper_spec_items);
      },
      undefined,
      "setRogue5CopperSpecItems",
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
  setRogueKey: async (rogueTopic: RogueTopic) => {
    const request = ++stageRequest;
    const state = get();
    const rogueInput = JSON.parse(JSON.stringify(state.rogueInput));
    rogueInput.topic = rogueTopic;

    // 切换主题时使用默认值，不使用本地存储
    const defaultValues = initialCalcGameDataState.rogueInput;

    const topicDefaults = defaultValues[rogueTopic];
    rogueInput[rogueTopic].zone = topicDefaults.zone;
    rogueInput[rogueTopic].layer = topicDefaults.layer;
    rogueInput[rogueTopic].difficulty = topicDefaults.difficulty;
    rogueInput[rogueTopic].tech = topicDefaults.tech;
    rogueInput[rogueTopic].relics = topicDefaults.relics;

    // 设置主题特定属性
    // 注意：默认值必须在收窄后的分支内重新索引 defaultValues[rogueTopic]——
    // 分支外取的 topicDefaults 类型是「所有主题形状的联合」，TS 不会因后续收窄而回头重算它
    if (rogueTopic === RogueTopic.ROGUE_4) {
      const ro4Defaults = defaultValues[rogueTopic];
      rogueInput[rogueTopic].thoughtLoad = ro4Defaults.thoughtLoad;
      rogueInput[rogueTopic].inspiration = ro4Defaults.inspiration;
      rogueInput[rogueTopic].disaster = ro4Defaults.disaster;
    } else if (rogueTopic === RogueTopic.ROGUE_5) {
      const ro5Defaults = defaultValues[rogueTopic];
      rogueInput[rogueTopic].wraths = ro5Defaults.wraths;
      rogueInput[rogueTopic].coppers = ro5Defaults.coppers;
    } else if (rogueTopic === RogueTopic.ROGUE_6) {
      const ro6Defaults = defaultValues[rogueTopic];
      rogueInput[rogueTopic].utopias = ro6Defaults.utopias;
      rogueInput[rogueTopic].scraps = ro6Defaults.scraps;
    }

    const renderStages = getStageList(state.zones, state.stages, rogueInput);
    const stageId = renderStages[0].id;
    const { stageData, levelData, levels, enemyData, enemyBase } = await handleUpdateStageId({
      rogueInput,
      stages: state.stages,
      levels: state.levels,
      relics: topicDefaults.relics,
      stageId,
    });
    if (request !== stageRequest) return;
    set(
      (state) => {
        state.rogueInput.topic = rogueTopic;
        state.rogueInput[rogueTopic].difficulty = topicDefaults.difficulty!;
        state.rogueInput[rogueTopic].zone = topicDefaults.zone!;
        state.rogueInput[rogueTopic].layer = topicDefaults.layer;
        state.rogueInput[rogueTopic].tech = topicDefaults.tech;
        state.rogueInput[rogueTopic].relics = topicDefaults.relics;
        state.renderStages = renderStages;
        state.stageId = stageId;
        state.stageData = stageData;
        state.levelData = levelData as never;
        state.levels = levels;
        state.enemyData = enemyData as never;
        state.enemyBase = enemyBase;
        // 通用面板选中的主题机制属于上一个主题，切换时清掉
        state.topicSpecItems = [];

        // 设置主题特定属性（同上：默认值需在收窄分支内重新索引）
        if (rogueTopic === RogueTopic.ROGUE_4) {
          const ro4Defaults = defaultValues[rogueTopic];
          state.rogueInput[rogueTopic].thoughtLoad = ro4Defaults.thoughtLoad;
          state.rogueInput[rogueTopic].inspiration = ro4Defaults.inspiration;
          state.rogueInput[rogueTopic].disaster = ro4Defaults.disaster;
        } else if (rogueTopic === RogueTopic.ROGUE_5) {
          const ro5Defaults = defaultValues[rogueTopic];
          state.rogueInput[rogueTopic].wraths = ro5Defaults.wraths;
          state.rogueInput[rogueTopic].coppers = ro5Defaults.coppers;
        } else if (rogueTopic === RogueTopic.ROGUE_6) {
          const ro6Defaults = defaultValues[rogueTopic];
          state.rogueInput[rogueTopic].utopias = ro6Defaults.utopias;
          state.rogueInput[rogueTopic].scraps = ro6Defaults.scraps;
        }
      },
      undefined,
      "setRogueKey",
    );
  },
  setRogueDifficulty: (difficulty) => {
    return set(
      (state) => {
        state.rogueInput[get().rogueInput.topic].difficulty = difficulty;

        // 当难度低于14时，为年代之刺与饮泣之刺取消年代印痕减伤
        // ⚠️ enemyData / enemySpec 初始均为 undefined（handleUpdateStageId 恒返回 enemyData: undefined，
        // 敌人须由用户手动选择），未选敌人就点难度选择器会 NPE，故必须判空
        const currentEnemyId = state.enemyData?.id;
        if (currentEnemyId && state.enemySpec?.value && ["trap_760_skztzs", "enemy_2073_skzrck"].includes(currentEnemyId)) {
          if (difficulty < 14) {
            state.enemySpec.value[0] = {
              label: "年代印痕减伤",
              key: "0",
              blackboard: [{ bbKey: "enemy_damage_resistance", value: 0 }],
            };
          } else {
            state.enemySpec.value[0] = {
              label: "年代印痕减伤",
              key: "0.5",
              blackboard: [{ bbKey: "enemy_damage_resistance", value: 0.5 }],
            };
          }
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
        state.enemyData = enemyData as never;
        state.enemyBase = enemyBase;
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
        state.enemyData = enemyData as never;
        state.enemyBase = enemyBase;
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
