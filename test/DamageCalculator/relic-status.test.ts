/**
 * 选中的藏品算没算进结果：停用、整件没有计入、只计入一部分。
 * 干员、关卡、敌人用真实的 store 摆，藏品用解包数据的夹具；拿适配层真正报出来的「没有算」对一遍，不能有哪件报了却哪里都看不到。
 */
import { beforeAll, expect, test } from "vitest";
import type { RelicDataExt, RelicWrapper } from "~/types/gameData";
import fixture from "./data/relic-routing.json";
import { createCalculator } from "./engine/harness";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
type Relic = RelicDataExt & RelicWrapper;
let context: Any;
/** 某个主题里能选的全部藏品 */
let relicsOf: (topic: string) => Relic[];
let selectedRelicStatuses: typeof import("~/modules/Tool/DamageCalculator/relics/status").selectedRelicStatuses;
let filterRelics: typeof import("~/modules/Tool/DamageCalculator/engine-client/adapter/effects").filterRelics;
let getRelicNotes: typeof import("~/modules/Tool/DamageCalculator/relics/notes").getRelicNotes;

beforeAll(async () => {
  await createCalculator();
  const { useDamageCalculatorStore } = await import("~/stores/damageCalculatorStore");
  const { useGameDataStore } = await import("~/stores/gameDataStore");
  const { getRelicsData, getRelicWrappers } = await import("~/stores/damageCalculator/calcUtils/relicUtils");
  const { getDisabledRelicIds } = await import("~/modules/Tool/DamageCalculator/relics/availability");
  ({ selectedRelicStatuses } = await import("~/modules/Tool/DamageCalculator/relics/status"));
  ({ filterRelics } = await import("~/modules/Tool/DamageCalculator/engine-client/adapter/effects"));
  ({ getRelicNotes } = await import("~/modules/Tool/DamageCalculator/relics/notes"));
  const { skill_table, uniequip_table } = useGameDataStore.getState() as Any;
  const store = useDamageCalculatorStore.getState as Any;
  store().setActiveCharName("银灰", skill_table, uniequip_table);
  const { charData, charInput, enemyData, stageData } = store();
  context = { charData, charInput, enemyData, stageData };
  relicsOf = (topic) => {
    const own = Object.fromEntries(Object.values(fixture.relics).filter((relic) => relic.topic === topic).map((relic) => [relic.id, { ...relic, type: "RELIC", pinyin: "x", rarity: "RARE" }]));
    const data = getRelicsData({ [topic]: own } as Any, { [topic]: own } as Any, topic as Any);
    const wrappers = getRelicWrappers(data);
    const all = Object.keys(data).map((id) => ({ ...data[id], ...wrappers[id] })) as Relic[];
    const disabled = new Set(getDisabledRelicIds(all));
    return all.filter(({ id }) => !disabled.has(id));
  };
}, 60_000);

test("适配层说没有算的，每一件都有状态：一样都没用上的是「未计入」，还有别的在算的是「部分计入」；没说的、自己也没登记的没有状态", () => {
  const seen = { excluded: 0, partial: 0 };
  for (const topic of ["rogue_1", "rogue_2", "rogue_3", "rogue_4", "rogue_5", "rogue_6"]) {
    const relics = relicsOf(topic);
    const statuses = selectedRelicStatuses(relics, relics, context);
    for (const relic of relics) {
      const { used, unsupported } = filterRelics("relic", [relic], { ...context, relics });
      const notes = getRelicNotes(relic);
      const expected = notes.includes("") || (unsupported.length > 0 && used.length === 0) ? "excluded" : unsupported.length + notes.length > 0 ? "partial" : undefined;
      const status = statuses.get(relic.id);
      expect(status?.state, `${topic} ${relic.name}`).toBe(expected);
      if (expected) seen[expected]++;
      // 只算了一部分的说得出是哪一样
      if (expected === "partial") expect(status!.reasons.join(), relic.name).not.toBe("");
    }
  }
  expect(seen.excluded).toBeGreaterThan(0);
  expect(seen.partial).toBeGreaterThan(0);
});

test("停用的盖过别的状态，恢复以后照旧；没选干员时只看它自己登记的", () => {
  const relics = relicsOf("rogue_5");
  const partial = relics.find(({ id }) => id === "rogue_5_relic_return_25")!; // 国王的延伸：回复生命没有算
  const paused = { ...partial, userActive: false };
  expect(selectedRelicStatuses([paused], [], context).get(partial.id)).toEqual({ state: "paused", reasons: [] });
  expect(selectedRelicStatuses([partial], [partial], context).get(partial.id)).toMatchObject({ state: "partial", reasons: expect.arrayContaining(["回复生命"]) });
  expect(selectedRelicStatuses([partial], [partial]).get(partial.id)).toEqual({ state: "partial", reasons: ["回复生命"] });
});

test("页面自己查不出来、这次结果里才说的，也要标出来；别的来源、没选的不管", () => {
  const relics = relicsOf("rogue_5");
  const plain = relics.filter((relic) => selectedRelicStatuses([relic], [relic], context).size === 0).slice(0, 2);
  const report = (scope: string, id: string, message: string) => ({ scope, id, message });
  const reported = [report("relic", plain[0].name, "触发闪避后的几秒里才有，没有算进结果"), report("relic", plain[1].name, "整件的效果没有算进结果"), report("topic", plain[0].name, "不是藏品"), report("relic", "没有选的", "没有算")];
  expect([...selectedRelicStatuses(plain, plain, context, reported)]).toEqual([
    [plain[0].id, { state: "partial", reasons: ["触发闪避后的几秒里才有"] }],
    [plain[1].id, { state: "excluded", reasons: [] }],
  ]);
});
