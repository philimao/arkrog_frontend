import { getRogue6BossVariant, getRogue6BossRelic } from "../calcUtils/rogue6Ending";
import type { SlicedCalcRelicActions, SlicedCalcRelicState } from "../calcTypes";
import { initialRelicState } from "../calcConstants";
import type { SliceCreator } from "../calcTypes";
import type { RelicWrapper } from "~/types/gameData";
import { parseRelicLayer } from "~/modules/Tool/DamageCalculator/manual-input";
import { relicLayerLimit } from "~/modules/Tool/DamageCalculator/relics/layer-limit";

import {
  assertions_layer_sync,
  baoleixieyi_layer_sync,
  gin_layer_sync,
  pohuaixieyi_layer_sync,
  sizhuke_layer_sync,
  thought_layer_sync,
  tujixieyi_layer_sync,
  yuanchengxieyi_layer_sync,
} from "~/modules/Tool/DamageCalculator/utils";

export const createRelicSlice: SliceCreator<SlicedCalcRelicState & SlicedCalcRelicActions> = (set, get) => ({
  ...initialRelicState,
  updateRelic: (id, key, value) =>
    set(
      (state) => {
        const rogueKey = state.rogueInput.topic;
        state.relicWrapperMap[rogueKey][id][key as keyof RelicWrapper] = value as never;
      },
      false,
      "updateRelic",
    ),
  updateRelics: (ids, key, value) =>
    set(
      (state) => {
        const rogueKey = state.rogueInput.topic;
        const relicWrappers = state.relicWrapperMap[rogueKey];
        Object.values(relicWrappers)
          .filter((relicWrapper) => ids.includes(relicWrapper.id))
          .forEach((relicWrapper) => {
            relicWrapper[key as keyof RelicWrapper] = value as never;
          });
      },
      false,
      "updateRelics",
    ),
  setRelicLayer: (id: string, layer: string) => {
    const relicData = get().relicDataMap[get().rogueInput.topic];
    // 同步的几件上限可以不一样（“岁花”15、飞驮客运 10），各按各的夹
    const layerOf = (relicId: string) => parseRelicLayer(layer, relicLayerLimit(relicData?.[relicId]));
    set(
      (state) => {
        const rogueKey = state.rogueInput.topic;
        const relicWrappers = state.relicWrapperMap[rogueKey];
        function updateLayers(ids: string[]) {
          Object.values(relicWrappers)
            .filter((relicWrapper) => ids.includes(relicWrapper.id))
            .forEach((relicWrapper) => {
              relicWrapper.layer = layerOf(relicWrapper.id);
            });
        }
        if (gin_layer_sync.includes(id)) {
          updateLayers(gin_layer_sync);
        } else if (thought_layer_sync.includes(id)) {
          updateLayers(thought_layer_sync);
        } else if (assertions_layer_sync.includes(id)) {
          updateLayers(assertions_layer_sync);
        } else if (tujixieyi_layer_sync.includes(id)) {
          updateLayers(tujixieyi_layer_sync);
        } else if (baoleixieyi_layer_sync.includes(id)) {
          updateLayers(baoleixieyi_layer_sync);
        } else if (yuanchengxieyi_layer_sync.includes(id)) {
          updateLayers(yuanchengxieyi_layer_sync);
        } else if (pohuaixieyi_layer_sync.includes(id)) {
          updateLayers(pohuaixieyi_layer_sync);
        } else if (sizhuke_layer_sync.includes(id)) {
          updateLayers(sizhuke_layer_sync);
        } else {
          state.relicWrapperMap[rogueKey][id].layer = layerOf(id);
        }
      },
      undefined,
      "setRelicLayer",
    );
    return layerOf(id).toString();
  },
  setSelectedIds: async (ids) => {
    set((state) => {
      state.rogueInput[state.rogueInput.topic].relics = [...ids];
      // 「干员当前生命」只在带了相关藏品时才显示；最后一件取消时忘掉选过的值，免得下次带上时按一个看不见的旧值算
      const relicWrappers = state.relicWrapperMap[state.rogueInput.topic] ?? {};
      if (!ids.some((id) => relicWrappers[id]?.hpState))
        Object.values(relicWrappers).forEach((relicWrapper) => {
          if (relicWrapper.hpState) relicWrapper.hpState = undefined;
        });
    }, undefined, "setSelectedIds");
    const state = get();
    if (state.rogueInput.topic === "rogue_6") {
      const target = getRogue6BossVariant(state.stageId, ids.includes(getRogue6BossRelic(state.stageId) ?? ""));
      if (target !== state.stageId && state.stages.rogue_6[target]) {
        await state.setRogueStageId(target);
      }
    }
  },
  selectRelic: (id) => {
    const state = get();
    return state.setSelectedIds([...new Set([...state.rogueInput[state.rogueInput.topic].relics, id])]);
  },
  unselectRelic: (id) => {
    const state = get();
    return state.setSelectedIds(state.rogueInput[state.rogueInput.topic].relics.filter(selected => selected !== id));
  },
  toggleRelicSelection: (id) => {
    const state = get();
    const selected = state.rogueInput[state.rogueInput.topic].relics;
    return state.setSelectedIds(selected.includes(id) ? selected.filter(key => key !== id) : [...selected, id]);
  },
});
