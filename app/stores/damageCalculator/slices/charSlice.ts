import type { CharData } from "~/types/gameData";
import type { CharInput, SliceCreator, SlicedCalcCharActions, SlicedCalcCharState, SlicedCalculatorState } from "../calcTypes";
import { intialCalcCharState } from "../calcConstants";
import {
  getInitTraining,
  getSkills,
  getUniEquips,
  maxLevelOf,
  savedLevel,
  updateCharState,
  type TrainingWish,
} from "../calcUtils/charUtils";
import { getCharImpl } from "~/modules/Tool/DamageCalculator/calculator/impls";
import { usableCharSpec, usableModifier, usableScenario } from "../calcUtils/savedOperator";
import { calculatorStorage } from "../localStorage";
import { keepScenario, scenarioOptionsOf } from "~/modules/Tool/DamageCalculator/engine-client/scenario";

/** 带着这个技能、这个模组时，干员脚本给出哪些特殊配置 */
const charSpecConfigsOf = (charName: string) => (skillKey: string, uniEquipId: string) => {
  const configs = getCharImpl(charName).charSpecConfigs;
  return ["default", skillKey, uniEquipId].flatMap((key) => configs[key] ?? []);
};

/** 还是这名干员：场景选项里还适用的留着。清单没到时分不出来，先都留着，用的时候会再核对 */
const keptScenario = ({ engineCatalog, engineScenario }: Pick<SlicedCalculatorState, "engineCatalog" | "engineScenario">, charInput: { name: string; skillKey: string }) =>
  engineCatalog ? keepScenario(scenarioOptionsOf(engineCatalog, charInput), engineScenario) : engineScenario;

/** 改练度、技能、模组里的几样，其余的跟着联动（规则见 `updateCharState`）。技能、模组可能被换掉，所以特殊配置和场景选项每次都重算 */
function retrain(state: SlicedCalcCharState & Pick<SlicedCalculatorState, "engineCatalog" | "engineScenario">, change: Partial<TrainingWish>) {
  const { charInput, charData } = state;
  const { phaseLevel, level, skillKey, skillLevel, wantedUniEquipId, uniEquipLevel, potential } = charInput;
  const configsOf = charSpecConfigsOf(charInput.name);
  state.charInput = updateCharState(
    { charInput, charData, charSpecConfigsOf: configsOf },
    { phaseLevel, level, skillKey, skillLevel, uniEquipId: wantedUniEquipId, uniEquipLevel, potential, ...change },
  );
  state.charSpecConfigs = configsOf(state.charInput.skillKey, state.charInput.uniEquipId);
  if (state.charInput.skillKey !== skillKey) state.engineScenario = keptScenario(state, state.charInput);
}

export const createCharSlice: SliceCreator<SlicedCalcCharState & SlicedCalcCharActions> = (set, get) => ({
  ...intialCalcCharState,
  addCharData: () =>
    set(
      (state) => {
        state.charList = [...state.charList, undefined] as CharData[];
      },
      undefined,
      "addCharData",
    ),
  setCharData: (charData: CharData, i: number) =>
    set(
      (state) => {
        const charList = state.charList;
        charList[i] = charData;
      },
      undefined,
      "setCharData",
    ),
  setActiveCharName: (charName, skill_table, uniequip_table, picked) => {
    // TODO 缓存
    const state = get();
    const { charList } = state;
    const charData = charList.find((charData) => charData?.name === charName);
    if (!charData) throw new Error(`${charName} Not Found`);

    /** 重新选中同一名干员不算换干员 */
    const sameChar = state.charData?.name === charName;

    // 本地存过这名干员的练度就接着用，没存过的取最高。存的练度用不了的（数据更新、旧状态）由 updateCharState 换成可用的
    const saved = calculatorStorage.read()?.charStates[charName];
    const equips = getUniEquips(charData, uniequip_table);
    const init = getInitTraining(charData, equips);
    const wish: TrainingWish = {
      phaseLevel: saved?.phaseLevel ?? init.phaseLevel,
      level: savedLevel(saved, charData.phases) ?? init.level,
      skillKey: saved?.skillKey ?? init.skillKey,
      skillLevel: saved?.skillLevel ?? init.skillLevel,
      potential: saved?.potential ?? init.potential,
      uniEquipId: saved?.uniEquipId ?? init.uniEquipId,
      uniEquipLevel: saved?.uniEquipLevel ?? init.uniEquipLevel,
    };

    // 手填的加成。这次打开页面以后填过的在 store 里，以前填的在存档里
    const charModifier = state.charsModifier[charName] ?? usableModifier(saved?.attributeModifier);

    const configsOf = charSpecConfigsOf(charName);
    const charInput = updateCharState(
      {
        charInput: {
          skills: getSkills(charData, skill_table),
          equips,
          attributeModifier: charModifier,
          candleHolder: saved?.candleHolder ?? false,
          dygmnyTile: saved?.dygmnyTile ?? false,
          charSpec: usableCharSpec(picked?.charSpec),
        },
        charData,
        charSpecConfigsOf: configsOf,
      },
      wish,
    );
    const { skillKey, uniEquipId } = charInput;

    set(
      (state) => {
        state.activeCharName = charName;
        state.charData = charData;
        state.charsModifier[charName] = charModifier;
        state.charSpecConfigs = configsOf(skillKey, uniEquipId);
        state.charInput = charInput;
        // 换了干员，上一名干员选的场景选项一个都不带过来
        if (!sameChar) state.engineScenario = {};
        state.engineScenario = picked ? usableScenario(picked.scenario) : keptScenario(state, charInput);
      },
      undefined,
      "setActiveCharName",
    );
  },
  removeActiveCharName: () => {
    set(
      (state) => {
        state.activeCharName = "";
        state.charsModifier = {};
        state.charData = undefined as unknown as CharData;
        state.charInput = undefined as unknown as CharInput;
        state.charSpecConfigs = [];
      },
      undefined,
      "removeActiveCharName",
    );
  },
  resetOperator: () => {
    set(
      (state) => {
        state.charsModifier = {};
        state.engineScenario = {};
        if (!state.charInput) return;
        Object.assign(state.charInput, { attributeModifier: usableModifier(undefined), candleHolder: false, dygmnyTile: false, charSpec: [] });
        retrain(state, {});
      },
      undefined,
      "resetOperator",
    );
  },
  removeCharData: (i) =>
    set(
      (state) => {
        const charList = state.charList;
        let activeCharName = state.activeCharName;
        const charName = charList[i]!.name;
        charList.splice(i, 1);
        if (!charList.length) {
          if (activeCharName === charName) activeCharName = "";
        } else {
          activeCharName = charList[0]!.name;
        }
      },
      undefined,
      "removeCharData",
    ),
  setCharsModifier: (charName, modifier) => {
    set(
      (state) => {
        state.charsModifier[charName] = modifier;
        state.charInput.attributeModifier = modifier;
      },
      undefined,
      "setCharsModifier",
    );
  },
  /** 换阶段时等级重置成新阶段的满级 */
  setPhaseLevel: (phaseLevel: string) => {
    set(
      (state) => {
        const phaseLevelInt = parseInt(phaseLevel);
        const phase = state.charData.phases[phaseLevelInt];
        if (!phase) throw new Error("Invalid phase level");
        if (phaseLevelInt === state.charInput.phaseLevel) return;
        retrain(state, { phaseLevel: phaseLevelInt, level: maxLevelOf(phase) });
      },
      undefined,
      "setPhaseLevel",
    );
  },
  setLevel: (level: number) => {
    set((state) => retrain(state, { level }), undefined, "setLevel");
  },
  /** 设置潜能 */
  setPotential: (potential: string) => {
    set(
      (state) => {
        const potentialInt = parseInt(potential);
        if (isNaN(potentialInt) || potentialInt < 0 || potentialInt > 5) throw new Error("Invalid potential");
        retrain(state, { potential: potentialInt });
      },
      undefined,
      "setPotential",
    );
  },
  /** 设置技能键名 */
  setSkillKey: (skillKey: string) => {
    set((state) => retrain(state, { skillKey }), undefined, "setSkillKey");
  },
  /** 设置技能等级 */
  setSkillLevel: (skillLevel: string) => {
    set(
      (state) => {
        const skillLevelInt = parseInt(skillLevel);
        if (!state.charInput.skillLevels.some(({ key }) => key === skillLevelInt)) throw new Error("Invalid skill level");
        retrain(state, { skillLevel: skillLevelInt });
      },
      undefined,
      "setSkillLevel",
    );
  },
  /** 设置模组ID */
  setUniEquipId: (uniEquipId: string) => {
    set(
      (state) => {
        if (!state.charInput.equips.some((equip) => equip.uniEquipId === uniEquipId)) throw new Error("Invalid uniEquipId");
        retrain(state, { uniEquipId });
      },
      undefined,
      "setUniEquipId",
    );
  },
  /** 设置模组等级 */
  setUniEquipLevel: (uniEquipLevel: string) => {
    set(
      (state) => {
        const uniEquipLevelInt = parseInt(uniEquipLevel);
        if (isNaN(uniEquipLevelInt) || uniEquipLevelInt < 0 || uniEquipLevelInt > 2)
          throw new Error("Invalid uniEquipLevel");
        retrain(state, { uniEquipLevel: uniEquipLevelInt });
      },
      undefined,
      "setUniEquipLevel",
    );
  },
  setCandleHolder: (candleHolder: boolean) => {
    set((state) => void (state.charInput.candleHolder = candleHolder), undefined, "setCandleHolder");
  },
  setDygmnyTile: (dygmnyTile: boolean) => {
    set((state) => void (state.charInput.dygmnyTile = dygmnyTile), undefined, "setDygmnyTile");
  },
  setCharSpec: (label: string, key: string) => {
    set(
      (state) => {
        const spec = state.charInput.charSpec.find((item) => item.label === label);
        if (spec) spec.key = key;
        retrain(state, {});
      },
      undefined,
      "setCharSpec",
    );
  },
});
