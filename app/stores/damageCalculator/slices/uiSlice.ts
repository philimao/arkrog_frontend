import type { ResultViewMode, SliceCreator, SlicedCalcUIActions, SlicedCalcUIState } from "../calcTypes";

export const createUISlice: SliceCreator<SlicedCalcUIState & SlicedCalcUIActions> = (set) => ({
  restored: false as boolean,
  setRestored: (restored) => set({ restored }, undefined, "setRestored"),
  baseline: null as SlicedCalcUIState["baseline"],
  setBaseline: (baseline) => set({ baseline }, undefined, "setBaseline"),
  showRelics: false as boolean,
  toggleShowRelics: () =>
    set(
      (state) => {
        if (!state.showRelics && state.showTopicSpec) {
          state.showTopicSpec = false;
        }
        state.showRelics = !state.showRelics;
      },
      undefined,
      "toggleShowRelics",
    ),
  showTopicSpec: false as boolean,
  toggleShowTopicSpec: () =>
    set(
      (state) => {
        if (!state.showTopicSpec && state.showRelics) {
          state.showRelics = false;
        }
        state.showTopicSpec = !state.showTopicSpec;
      },
      undefined,
      "toggleShowTopicSpec",
    ),
  preferredMetric: "main" as SlicedCalcUIState["preferredMetric"],
  setPreferredMetric: (preferredMetric) => set({ preferredMetric }, undefined, "setPreferredMetric"),
  summaryTop: false as boolean,
  setSummaryTop: (summaryTop) => set({ summaryTop }, undefined, "setSummaryTop"),
  resultView: "simple" as ResultViewMode,
  setResultView: (view) => set({ resultView: view }, undefined, "setResultView"),
});
