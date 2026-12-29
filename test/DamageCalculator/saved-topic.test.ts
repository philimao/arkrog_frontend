/**
 * 刷新、离开再回来以后，选好的都还在：难度、关卡、敌人、藏品（连同层数、勾选、停用）、主题机制。最后一组是「重置」和它的「撤销」。
 * 用真实的 store 动作摆好，存一份，重开，读回来，再存一份，前后要逐字相同。
 * 什么时候存、什么时候读在 `calculator/CalcCenter.tsx` 里，那一段在页面上核对。
 */
import fs from "node:fs";
import { isDeepStrictEqual } from "node:util";
import { afterEach, beforeAll, beforeEach, describe, expect, test } from "vitest";
import type { ITopicSpecItem } from "~/modules/Tool/DamageCalculator/TopicSpecSection/TopicSpecSelector";
import { toggleMechanic } from "~/modules/Tool/DamageCalculator/TopicSpecSection/components/generic-topic-spec-items";
import { getTopicConfig, TOPIC_CONFIGS } from "~/modules/Tool/DamageCalculator/topics";
import type { DCalculatorActions, DCalculatorState } from "~/stores/damageCalculator/calcTypes";
import type { CalculatorLocalState, SavedTopic } from "~/stores/damageCalculator/localStorage";
import { RogueTopic, type EnemyData, type RelicDataExt, type StageData } from "~/types/gameData";
import fixture from "./data/relic-routing.json";
import { createCalculator, network, type Calculator } from "./engine/harness";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
const LEVELS = JSON.parse(fs.readFileSync("test/DamageCalculator/data/engine-validation/backend-levels.json", "utf8"));

let calculator: Calculator;
let store: () => DCalculatorState & DCalculatorActions;
let reopen: () => Promise<void>;
let gameData: Any;
let mountPanels: () => void;
let snapshot: () => SavedTopic;
let snapshotTopic: typeof import("~/stores/damageCalculator/calcUtils/savedTopic").snapshotTopic;
let writeTopic: typeof import("~/stores/damageCalculator/calcUtils/savedTopic").writeTopic;

/** 夹具里没有的几件，只写测试用得到的 */
const made = (id: string, buffs: Any[] = []) => ({ id, topic: id.slice(0, 7), name: id, usage: "", buffs });
const EXTRA = [
  made("rogue_4_relic_final_6"), // 带船的关卡自动带上的
  made("rogue_6_relic_final_7"), // 带着它，黑流树海的结局关卡换成加强版
  // 层数一起变的三件
  ...["146", "174", "175"].map((n) => made(`rogue_4_relic_legacy_${n}`, [{ key: "layer_char_attribute", blackboard: [] }])),
];

/** 通宝的列表由界园的面板建，这里照它的样子写几枚 */
const copper = (id: string, more: Partial<ITopicSpecItem> = {}): ITopicSpecItem => ({
  id,
  name: id,
  description: "",
  url: "",
  userActive: true,
  invert: 0,
  buffs: [],
  layer: 1,
  rows: 2,
  ...more,
});
const COPPERS = [copper("copper_layer", { hasLayer: true }), copper("copper_condition"), copper("copper_plain"), copper("copper_gone", { disabled: true })];

beforeAll(async () => {
  calculator = await createCalculator();
  const { useDamageCalculatorStore } = await import("~/stores/damageCalculatorStore");
  const { useGameDataStore } = await import("~/stores/gameDataStore");
  const { getRelicsData, getRelicWrappers } = await import("~/stores/damageCalculator/calcUtils/relicUtils");
  const { getStageFinalLevelId } = await import("~/stores/damageCalculator/calcUtils/gameDataUtils");
  ({ snapshotTopic, writeTopic } = await import("~/stores/damageCalculator/calcUtils/savedTopic"));
  const { getRogue4Disasters, getRogue4Inspirations } = await import("~/modules/Tool/DamageCalculator/TopicSpecSection/components/Rogue4Selector");
  const { getRogue5Wraths } = await import("~/modules/Tool/DamageCalculator/TopicSpecSection/components/use-rogue5-topic-spec-items");
  const { getRogue6Scraps, getRogue6Utopias, getRogue6Variations } = await import(
    "~/modules/Tool/DamageCalculator/TopicSpecSection/components/use-rogue6-topic-spec-items"
  );
  gameData = useGameDataStore.getState();
  store = useDamageCalculatorStore.getState;

  // 没有离线数据的关卡给个空的，切区域时会经过它们
  const levels = Object.fromEntries(
    Object.values(gameData.stages as Record<string, Record<string, StageData>>)
      .flatMap((stages) => Object.values(stages))
      .filter((stage) => !LEVELS[`/gamedata/level/${getStageFinalLevelId(stage).toLowerCase().replace(/\//g, "&&")}`])
      .map(({ id }) => [id, { enemies: [], runes: [] }]),
  );
  const relics = Object.fromEntries(
    (Object.keys(TOPIC_CONFIGS) as RogueTopic[]).map((topic) => {
      const own = Object.fromEntries(
        [...Object.values(fixture.relics), ...EXTRA]
          .filter((relic) => relic.topic === topic)
          .map((relic) => [relic.id, { ...relic, type: "RELIC", pinyin: "x", rarity: "RARE" }]),
      );
      return [topic, getRelicsData({ [topic]: own } as Any, { [topic]: own } as Any, topic)];
    }),
  ) as Record<RogueTopic, Record<string, RelicDataExt>>;

  // 重开：store 回到刚载入代码时的样子，再灌一遍游戏数据
  reopen = async () => {
    useDamageCalculatorStore.setState(useDamageCalculatorStore.getInitialState(), true);
    await store().initStore(gameData);
    useDamageCalculatorStore.setState({
      levels: { ...levels, ...store().levels } as Any,
      relicDataMap: relics,
      relicWrapperMap: Object.fromEntries(Object.entries(relics).map(([topic, data]) => [topic, getRelicWrappers(data)])) as Any,
    });
  };
  // 各主题的面板一挂上就建自己的列表，换难度时重建
  mountPanels = () => {
    const { rogueInput } = store();
    store().setRogue4InspirationSpecItems(getRogue4Inspirations);
    store().setRogue4DisasterSpecItems(() => getRogue4Disasters(rogueInput.rogue_4.difficulty));
    store().setRogue5WrathSpecItems(() => getRogue5Wraths(rogueInput.rogue_5.difficulty));
    store().setRogue5CopperSpecItems(() => COPPERS);
    store().setRogue6UtopiaSpecItems(() => [...getRogue6Utopias(rogueInput.rogue_6.difficulty), ...getRogue6Variations()]);
    store().setRogue6ScrapSpecItems(() => getRogue6Scraps());
  };
  // 存进浏览器就是一段 JSON
  snapshot = () => JSON.parse(JSON.stringify(snapshotTopic(store())));
}, 60_000);

beforeEach(() => reopen());
afterEach(() => void delete network.before);

const input = () => store().rogueInput[store().rogueInput.topic] as Any;
/** 送去计算的几样 */
const picture = () => {
  const s = store();
  const lists = [s.rogue4_inspiration_spec_items, s.rogue4_disaster_spec_items, s.rogue5_wrath_spec_items, s.rogue5_copper_spec_items, s.rogue6_utopia_spec_items, s.rogue6_scrap_spec_items];
  const selected = [input().inspiration, input().disaster, input().wraths, input().coppers, input().utopias, input().scraps].flat();
  return {
    rogueInput: input(),
    stageId: s.stageId,
    stageData: s.stageData,
    renderStages: s.renderStages.map(({ id }) => id),
    enemyBase: s.enemyBase,
    enemySpec: s.enemyData && s.enemySpec,
    relics: input().relics.map((id: string) => s.relicWrapperMap[s.rogueInput.topic][id]),
    mechanisms: [...lists.flat().filter(({ id }) => selected.includes(id)), ...s.topicSpecItems],
  };
};
const enter = async (topic: RogueTopic) => {
  await store().setRogueKey(topic);
  mountPanels();
};
const stage = async (zone: string, id: string, enemy?: number) => {
  await store().setRogueZone(zone);
  await store().setRogueStageId(id);
  expect(store().stageId).toBe(id);
  if (enemy !== undefined) store().setEnemyData(store().levelData.enemies[enemy]);
};
/** 在通用面板上点这几张卡片 */
const mechanics = (...ids: string[]) => {
  for (const id of ids)
    for (const group of getTopicConfig(store().rogueInput.topic)!.mechanics!)
      for (const item of group.items) if (item.id === id) store().setTopicSpecItems((items) => toggleMechanic(items, group, item));
  expect(store().topicSpecItems.map((item) => item.id)).toEqual(ids);
};

const SCENES: [string, RogueTopic, () => Promise<void>][] = [
  [
    "傀影：难度、科技树、区域、层数都改过，两个机制停用了一个",
    RogueTopic.ROGUE_1,
    async () => {
      store().setRogueDifficulty(12);
      store().setRogueTech("1");
      await stage("zone_3", "ro1_n_3_6", 1);
      store().setRogueLayer("layer_5");
      await store().setSelectedIds(["rogue_1_relic_c07", "rogue_1_relic_n15"]);
      store().setRelicLayer("rogue_1_relic_c07", "3");
      mechanics("rogue_1_variation_7", "rogue_1_capsule_6");
      // 点底栏的节点停用
      store().setTopicSpecItems((items) => items.map((item) => (item.id === "rogue_1_capsule_6" ? { ...item, userActive: false } : item)));
    },
  ],
  [
    "水月：选了「干员当前生命」，停用了一件",
    RogueTopic.ROGUE_2,
    async () => {
      await stage("zone_4", "ro2_n_4_4", 1);
      await store().setSelectedIds(["rogue_2_relic_fight_141", "rogue_2_relic_fight_140", "rogue_2_relic_fight_134"]);
      store().updateRelics(["rogue_2_relic_fight_141", "rogue_2_relic_fight_140"], "hpState", "low");
      store().updateRelic("rogue_2_relic_fight_134", "userActive", false);
      mechanics("rogue_2_variation_2", "rogue_2_task_002");
    },
  ],
  [
    "萨米：层数改过又改回去",
    RogueTopic.ROGUE_3,
    async () => {
      await stage("zone_5", "ro3_n_5_8", 2);
      await store().setSelectedIds(["rogue_3_relic_legacy_136"]);
      const { layer } = store().relicWrapperMap.rogue_3.rogue_3_relic_legacy_136;
      store().setRelicLayer("rogue_3_relic_legacy_136", "2");
      store().setRelicLayer("rogue_3_relic_legacy_136", String(layer));
      mechanics("node_effect_R_E1_a");
    },
  ],
  [
    "萨卡兹：思绪混乱、灵感、停用的年代，敌人词条改过",
    RogueTopic.ROGUE_4,
    async () => {
      store().setRogueThoughtLoad("CONFUSION");
      store().setRogue4Inspiration(store().rogue4_inspiration_spec_items[2].id);
      store().setRogue4Disaster("rogue_4_disaster_2");
      store().editSpecItem("rogue_4_disaster_2", { userActive: false });
      await stage("zone_5", "ro4_b_4");
      store().setEnemyData(store().levelData.enemies.find(({ id }) => id === "enemy_2080_skzlwy")!);
      store().enemyConfig.selects.forEach((select, i) => store().updateEnemySpec(i, select.apply(String(select.options.at(-1)!.key))));
      await store().setSelectedIds(["rogue_4_relic_hand_1", "rogue_4_relic_hand_4"]);
      store().setRelicLayer("rogue_4_relic_hand_1", "2");
    },
  ],
  [
    "界园：通宝的投出次数、勾选、停用，藏品取消了勾选",
    RogueTopic.ROGUE_5,
    async () => {
      store().setRogue5Wraths("rogue_5_wrath_2");
      store().setRogue5Coppers(["copper_layer", "copper_condition", "copper_plain"]);
      store().editSpecItem("copper_layer", { layer: 4 });
      store().editSpecItem("copper_condition", { conditionOn: true });
      store().editSpecItem("copper_plain", { userActive: false });
      await stage("zone_5", "ro5_b_4");
      store().setEnemyData(store().levelData.enemies.find(({ id }) => id === "enemy_2106_dyremy")!);
      store().updateEnemySpec(0, store().enemyConfig.selects[0].apply("9"));
      await store().setSelectedIds(["rogue_5_relic_legacy_146", "rogue_5_relic_fight_2"]);
      store().updateRelic("rogue_5_relic_legacy_146", "conditionOn", false);
      store().setRelicLayer("rogue_5_relic_fight_2", "10");
    },
  ],
  [
    "黑流树海：加强版的结局关卡，难度改过",
    RogueTopic.ROGUE_6,
    async () => {
      store().setRogueDifficulty(9);
      mountPanels(); // 难度变了，理想域的列表重建
      const [utopia, variation] = store().rogue6_utopia_spec_items.filter(({ disabled }) => !disabled);
      store().setRogue6Utopias([utopia.id, variation.id]);
      store().editSpecItem(utopia.id, { userActive: false });
      store().setRogue6Scraps("rogue_6_scrap_P_04");
      await stage("zone_3", "ro6_b_1");
      await store().selectRelic("rogue_6_relic_final_7");
      expect(store().stageId).toBe("ro6_b_1_dlc1");
      await store().selectRelic("rogue_6_relic_legacy_125");
    },
  ],
];

describe("存一份，重开，读回来，和原来一样", () => {
  test.each(SCENES)("%s", async (_name, topic, arrange) => {
    await enter(topic);
    await arrange();
    const saved = snapshot();
    const before = picture();

    await reopen();
    expect(picture()).not.toEqual(before);
    // 页面先按默认的主题画出来，面板的列表已经建好一遍；读回来换了主题，面板再挂上来
    mountPanels();
    await store().setRogueKey(topic, saved);
    mountPanels();
    expect(picture()).toEqual(before);
    expect(snapshot()).toEqual(saved);
  });

  test("旧存档没有后来加的几项，照样读得进来", async () => {
    await enter(RogueTopic.ROGUE_5);
    await SCENES[4][2]();
    const old = snapshot();
    expect(old).toMatchObject({ enemySpec: ["9"], mechanics: [], edits: expect.anything() });
    for (const key of ["dummy", "enemySpec", "mechanics", "edits"] as const) delete old[key];
    await reopen();
    await store().setRogueKey(RogueTopic.ROGUE_5, old);
    mountPanels();
    expect(input()).toMatchObject({ coppers: (old as Any).coppers, wraths: ["rogue_5_wrath_2"], relics: old.relics });
    expect(store().enemyBase.name).toBe("怪葫芦");
    // 层数、勾选是默认的
    expect(store().relicWrapperMap.rogue_5.rogue_5_relic_fight_2.layer).toBe(40);
    expect(snapshot().edits).toEqual({});
  });
});

describe("木桩", () => {
  const typed = async () => {
    await enter(RogueTopic.ROGUE_5);
    await stage("zone_5", "ro5_b_4", 0);
    const { enemyBase } = store();
    expect(enemyBase.name).toBe("木桩");
    // 面板上的输入框失去焦点时就是这样写回去的
    store().setEnemyBase({ ...enemyBase, attributes: { ...enemyBase.attributes, def: 800, magicResistance: 30, damageResistance: 0.2 } });
  };
  const restore = async (patch: Any = {}) => {
    const saved = snapshot() as Any;
    await reopen();
    await store().setRogueKey(RogueTopic.ROGUE_5, { ...saved, ...patch });
  };

  test("自己填的防御、法抗、减伤都在", async () => {
    await typed();
    const before = picture();
    await restore();
    expect(picture()).toEqual(before);
    expect(store().enemyBase.attributes).toMatchObject({ def: 800, magicResistance: 30, damageResistance: 0.2 });
  });

  test("从别的敌人复制来的：等级、种类、飞行也在，送去计算的一样", async () => {
    await enter(RogueTopic.ROGUE_5);
    await stage("zone_5", "ro5_b_4");
    const source: EnemyData = { ...store().levelData.enemies.find(({ id }) => id === "enemy_2105_dyrnge")!, motion: { m_value: "FLY", m_defined: true } };
    // 「复制到木桩」按钮做的事
    store().setEnemyData(source);
    const { enemyBase } = store();
    store().setEnemyData({ ...source, id: "enemy_000_dummy", name: { m_value: "木桩", m_defined: true } });
    store().setEnemyBase({ ...enemyBase, id: "enemy_000_dummy", name: "木桩", attributes: { ...enemyBase.attributes, def: 1234.5 } });
    const tables = (await import("~/stores/gameDataStore")).useGameDataStore.getState() as Any;
    const sent = () => {
      store().setActiveCharName("银灰", tables.skill_table, tables.uniequip_table);
      return calculator.build();
    };
    const before = sent();
    expect(before.enemy).toMatchObject({ id: "enemy_000_dummy", def: 1234.5, levelType: "ELITE", flying: true });
    await restore();
    expect(sent()).toEqual(before);
    expect(store().enemyBase.enemyTags).toEqual(["animated"]);
  });

  test("没选敌人的还是没选；存的数用不了的退回木桩自己的", async () => {
    await enter(RogueTopic.ROGUE_5);
    await stage("zone_5", "ro5_b_4");
    await restore();
    expect([store().enemyData, store().enemyBase.name]).toEqual([undefined, "木桩"]);
    expect(store().enemySpec).toBeUndefined();
    expect(store().enemyConfig).toBeUndefined();

    await typed();
    await restore({ dummy: { levelType: "?", enemyTags: 3, attributes: { def: "800", magicResistance: 999, 没见过: 1 } } });
    expect(store().enemyBase).toMatchObject({ levelType: "NORMAL", enemyTags: [], attributes: { def: 0, magicResistance: 100 } });
    expect(store().enemyBase.attributes).not.toHaveProperty("没见过");
  });
});

describe("只记改过的", () => {
  test("没动过的藏品、改了又改回去的、停用又恢复的都不记", async () => {
    await enter(RogueTopic.ROGUE_5);
    await store().setSelectedIds(["rogue_5_relic_legacy_146", "rogue_5_relic_fight_2"]);
    store().setRogue5Coppers(["copper_plain"]);
    expect(snapshot().edits).toEqual({});

    store().setRelicLayer("rogue_5_relic_fight_2", "10");
    store().updateRelic("rogue_5_relic_legacy_146", "userActive", false);
    store().editSpecItem("copper_plain", { userActive: false });
    expect(snapshot().edits).toEqual({
      rogue_5_relic_fight_2: { layer: 10 },
      rogue_5_relic_legacy_146: { userActive: false },
      copper_plain: { userActive: false },
    });

    store().setRelicLayer("rogue_5_relic_fight_2", "40");
    store().updateRelic("rogue_5_relic_legacy_146", "userActive", true);
    store().editSpecItem("copper_plain", { userActive: true });
    expect(snapshot().edits).toEqual({});
  });

  test("取消选择的不记；没有选敌人时不记词条", async () => {
    await enter(RogueTopic.ROGUE_5);
    store().setRogue5Coppers(["copper_layer"]);
    store().editSpecItem("copper_layer", { layer: 7 });
    store().setRogue5Coppers("copper_layer");
    expect(snapshot()).toMatchObject({ coppers: [], edits: {}, enemyName: "enemy_000_dummy" });
    expect(snapshot()).not.toHaveProperty("enemySpec");
  });
});

describe("读回来时和原来的规矩一致", () => {
  test("带船的关卡自动带上的藏品，拿掉以后不会再加回来", async () => {
    await enter(RogueTopic.ROGUE_4);
    await stage("zone_5", "ro4_b_4_c");
    expect(input().relics).toEqual(["rogue_4_relic_final_6"]);
    await store().unselectRelic("rogue_4_relic_final_6");
    const saved = snapshot();
    await reopen();
    await store().setRogueKey(RogueTopic.ROGUE_4, saved);
    expect([store().stageId, input().relics]).toEqual(["ro4_b_4_c", []]);
  });

  test("层数一起变的几件，没选的也跟着", async () => {
    await enter(RogueTopic.ROGUE_4);
    await store().setSelectedIds(["rogue_4_relic_legacy_146"]);
    store().setRelicLayer("rogue_4_relic_legacy_146", "20");
    const saved = snapshot();
    await reopen();
    await store().setRogueKey(RogueTopic.ROGUE_4, saved);
    expect(["146", "174", "175"].map((n) => store().relicWrapperMap.rogue_4[`rogue_4_relic_legacy_${n}`].layer)).toEqual([20, 20, 20]);
  });

  test("在页面里换主题还是用默认值，改过的地方也清掉", async () => {
    await enter(RogueTopic.ROGUE_5);
    await SCENES[4][2]();
    await enter(RogueTopic.ROGUE_6);
    await enter(RogueTopic.ROGUE_5);
    expect(input()).toMatchObject({ relics: [], coppers: [], wraths: [] });
    expect(store().rogue5_copper_spec_items).toEqual(COPPERS);
    expect(store().enemyData).toBeUndefined();

    await enter(RogueTopic.ROGUE_1);
    mechanics("rogue_1_variation_7");
    await enter(RogueTopic.ROGUE_2);
    expect(store().topicSpecItems).toEqual([]);
  });

  test("换难度会重建列表，停用、投出次数还在", async () => {
    await enter(RogueTopic.ROGUE_5);
    store().editSpecItem("rogue_5_wrath_2", { userActive: false });
    store().editSpecItem("copper_layer", { layer: 4 });
    store().setRogueDifficulty(3);
    mountPanels();
    expect(store().rogue5_wrath_spec_items.find(({ id }) => id === "rogue_5_wrath_2")!.userActive).toBe(false);
    expect(store().rogue5_copper_spec_items.find(({ id }) => id === "copper_layer")!.layer).toBe(4);
  });
});

describe("存档里用不了的退回默认，别的照样恢复", () => {
  const good = async (topic: RogueTopic) => {
    await enter(topic);
    await SCENES.find(([, t]) => t === topic)![2]();
    const saved = snapshot();
    await reopen();
    return saved as Any;
  };

  test.each<[string, Any, Any]>([
    ["难度超出范围", { difficulty: 99 }, { difficulty: 15 }],
    ["难度是字串", { difficulty: "12" }, { difficulty: 15 }],
    ["科技树没有这一档", { tech: "9" }, { tech: "1.1" }],
    ["层数没有这一层", { layer: "layer_99" }, { layer: "layer_1" }],
    ["藏品不是数组", { relics: "rogue_1_relic_c07" }, { relics: [] }],
    ["藏品有不认得的、有重复的", { relics: ["x", null, "rogue_1_relic_n15", "rogue_1_relic_n15"] }, { relics: ["rogue_1_relic_n15"] }],
  ])("%s", async (_name, patch, expected) => {
    const saved = await good(RogueTopic.ROGUE_1);
    await store().setRogueKey(RogueTopic.ROGUE_1, { ...saved, ...patch });
    const { tech, zone, difficulty, layer, relics } = saved;
    expect(input()).toMatchObject({ tech, zone, difficulty, layer, relics, ...expected });
    expect(store().stageId).toBe("ro1_n_3_6");
  });

  test("关卡没有了：用这个区域的第一关；区域没有了：区域、关卡、层数都用默认的", async () => {
    const saved = await good(RogueTopic.ROGUE_1);
    await store().setRogueKey(RogueTopic.ROGUE_1, { ...saved, stage: "ro1_n_9_9" });
    expect(input().zone).toBe("zone_3");
    expect(store().stageId).toBe(store().renderStages[0].id);
    expect(store().enemyData).toBeUndefined();

    // 关卡还在，但不属于这个区域，也不能用
    await store().setRogueKey(RogueTopic.ROGUE_1, { ...saved, stage: "ro1_n_1_1" });
    expect(store().stageId).toBe(store().renderStages[0].id);

    await store().setRogueKey(RogueTopic.ROGUE_1, { ...saved, zone: "zone_99" });
    expect(input()).toMatchObject({ zone: "zone_1", layer: "layer_1", difficulty: 12, relics: saved.relics });
    expect(store().stageId).toBe("ro1_n_1_1");
  });

  test("黑流树海的结局关卡：是不是加强版跟着藏品走，退到第一关时也一样", async () => {
    const at = async (stage: string, ...relics: string[]) => {
      await store().setRogueKey(RogueTopic.ROGUE_6, { zone: "zone_3", stage, relics } as Any);
      return [store().stageId, input().relics.length];
    };
    expect(await at("ro6_b_2_dlc1", "rogue_6_relic_final_7")).toEqual(["ro6_b_2_dlc1", 1]);
    expect(await at("ro6_b_2_dlc1")).toEqual(["ro6_b_2", 0]);
    expect(await at("没有了", "rogue_6_relic_final_7")).toEqual(["ro6_b_1_dlc1", 1]);
    expect(await at("没有了")).toEqual(["ro6_b_1", 0]);
  });

  test("藏品现在不能选了：去掉；没有层数框了：存的层数不用", async () => {
    const saved = await good(RogueTopic.ROGUE_1);
    const { useDamageCalculatorStore } = await import("~/stores/damageCalculatorStore");
    useDamageCalculatorStore.setState((state: Any) => {
      state.relicWrapperMap.rogue_1.rogue_1_relic_n15.disabled = true;
      state.relicWrapperMap.rogue_1.rogue_1_relic_c07.hasLayer = false;
    });
    await store().setRogueKey(RogueTopic.ROGUE_1, saved);
    expect(input().relics).toEqual(["rogue_1_relic_c07"]);
    expect(store().relicWrapperMap.rogue_1.rogue_1_relic_c07.layer).toBe(0);
  });

  test("机制现在不能选了：去掉，不然卡片点不动、取消不掉；没见过的不参与计算", async () => {
    await store().setRogueKey(RogueTopic.ROGUE_5, { coppers: ["copper_gone", "copper_plain", "没见过"], wraths: 3 } as Any);
    mountPanels();
    expect(input()).toMatchObject({ coppers: ["copper_plain", "没见过"], wraths: [] });
    expect(picture().mechanisms.map(({ id }) => id)).toEqual(["copper_plain"]);
  });

  test("通用面板的机制：选不了的、这个难度没有的跳过，超出上限的挤掉最早的", async () => {
    const pick = async (difficulty: number, ...ids: string[]) => {
      await store().setRogueKey(RogueTopic.ROGUE_1, { difficulty, mechanics: ids } as Any);
      return store().topicSpecItems.map(({ id }) => id);
    };
    expect(await pick(15, "x", "rogue_1_variation_7", "rogue_1_variation_10")).toEqual(["rogue_1_variation_7", "rogue_1_variation_10"]);
    expect(await pick(2, "rogue_1_variation_7", "rogue_1_variation_10")).toEqual(["rogue_1_variation_7"]);
    expect(await pick(15, "rogue_1_capsule_6", "rogue_1_capsule_8")).toEqual(["rogue_1_capsule_8"]);
  });

  test("敌人、词条的选项没有了：木桩、默认的那一项", async () => {
    const saved = await good(RogueTopic.ROGUE_5);
    await store().setRogueKey(RogueTopic.ROGUE_5, { ...saved, enemySpec: ["不存在"] });
    expect(store().enemySpec.value.map(({ key }) => key)).toEqual(["0"]);
    await store().setRogueKey(RogueTopic.ROGUE_5, { ...saved, enemyName: "enemy_x" });
    expect([store().enemyData, store().enemyBase.name]).toEqual([undefined, "木桩"]);
    expect(store().enemySpec).toBeUndefined();
    expect(store().enemyConfig).toBeUndefined();
  });

  test("空的一份等于默认", async () => {
    await enter(RogueTopic.ROGUE_6);
    const before = picture();
    await store().setRogueKey(RogueTopic.ROGUE_6, {} as Any);
    expect(picture()).toEqual(before);
  });
});

describe("重置", () => {
  /** 整个 store，除了动作、取过的关卡。手填的加成都是 0 的和没填过一样 */
  const everything = () => ({
    ...Object.fromEntries(Object.entries(store()).filter(([key, value]) => typeof value !== "function" && key !== "levels")),
    charsModifier: Object.fromEntries(Object.entries(store().charsModifier).filter(([, modifier]) => Object.values(modifier).some(Boolean))),
  }) as Any;
  /** 点「重置」。难度变了的，面板会重建自己的列表；没变的不会 */
  const resetPage = async () => {
    const { difficulty } = input();
    const undo = await store().resetInputs();
    if (input().difficulty !== difficulty) mountPanels();
    return undo;
  };
  const select = async (name: string, picked?: CalculatorLocalState) => {
    const tables = (await import("~/stores/gameDataStore")).useGameDataStore.getState() as Any;
    store().setActiveCharName(name, tables.skill_table, tables.uniequip_table, picked);
  };
  /** 页面每次有变化都会存 */
  const save = async () => {
    const { calculatorStorage, createBaseState } = await import("~/stores/damageCalculator/localStorage");
    const { writeOperator } = await import("~/stores/damageCalculator/calcUtils/savedOperator");
    const local = calculatorStorage.read() ?? createBaseState();
    writeOperator(local, store());
    writeTopic(local, store());
    calculatorStorage.write(local);
    return calculatorStorage.read()!;
  };
  const read = async () => (await import("~/stores/damageCalculator/localStorage")).calculatorStorage.read();
  /** 干员两名都改过，别的主题的藏品也改过，再按 `scene` 摆好 */
  const arrange = async ([, topic, scene]: (typeof SCENES)[number]) => {
    (await import("~/stores/damageCalculator/localStorage")).calculatorStorage.clear();
    await enter(topic === RogueTopic.ROGUE_1 ? RogueTopic.ROGUE_2 : RogueTopic.ROGUE_1);
    const other = Object.keys(store().relicWrapperMap[store().rogueInput.topic])[0];
    store().updateRelic(other, "userActive", false);
    for (const name of ["银灰", "司霆惊蛰"]) {
      await select(name);
      store().setLevel(60);
      store().setPotential("2");
      store().setCandleHolder(true);
      store().setDygmnyTile(true);
      store().setCharsModifier(name, { atkOutPercent: 10, atkInPercent: 50, atkFinal: 200, atkSpd: 15 });
      store().setEngineScenario({ blocking: false });
      await save();
    }
    store().setCharSpec("单次攻击电流判定数", "10次", 0);
    await enter(topic);
    await scene();
    await save();
  };
  /** 只留着主题、干员和练度，重新打开页面 */
  const fresh = async (topic: RogueTopic) => {
    const { calculatorStorage } = await import("~/stores/damageCalculator/localStorage");
    const training = (name: string) => ({ ...(({ phaseLevel, level, skillKey, skillLevel, potential, uniEquipId, uniEquipLevel }) => ({ name, phaseLevel, level, skillKey, skillLevel, potential, uniEquipId, uniEquipLevel }))(saved.charStates[name]!), candleHolder: false, dygmnyTile: false });
    const saved = (await read())!;
    calculatorStorage.write({ charStates: { 银灰: training("银灰"), 司霆惊蛰: training("司霆惊蛰") }, rougeTopic: {} });
    await reopen();
    mountPanels();
    await store().setRogueKey(topic);
    mountPanels();
    await select("司霆惊蛰");
  };

  /** 两个样子里哪几项不一样 */
  const changed = (a: Any, b: Any) => Object.keys({ ...a, ...b }).filter((key) => !isDeepStrictEqual(JSON.parse(JSON.stringify([a[key]])), JSON.parse(JSON.stringify([b[key]]))));

  test.each(SCENES)("%s：重置以后和只留着练度、重新打开页面一样，撤销以后和重置前一样", async (...scene) => {
    const topic = scene[1];
    await arrange(scene);
    const [before, saved] = [everything(), await read()];

    const undo = await resetPage();
    const reset = everything();
    expect(changed(before, reset)).toEqual(expect.arrayContaining(["charInput", "rogueInput", "relicWrapperMap"]));
    expect(reset.charInput).toMatchObject({ name: "司霆惊蛰", level: 60, potential: 2 });
    // 撤销：页面和存档都回到原来的
    undo!();
    expect(changed(everything(), before)).toEqual([]);
    expect(await read()).toEqual(saved);

    // 再重置一次，存一份
    await resetPage();
    expect(changed(everything(), reset)).toEqual([]);
    const kept = await save();

    await fresh(topic);
    const expected = everything();
    expect(changed(reset, expected)).toEqual([]);

    // 刷新，还是默认的
    (await import("~/stores/damageCalculator/localStorage")).calculatorStorage.write(kept);
    await reopen();
    mountPanels();
    await store().restoreTopic(topic, kept.rougeTopic[topic]);
    mountPanels();
    await select("司霆惊蛰", kept);
    expect(changed(everything(), expected)).toEqual([]);
    // 另一名干员手填的也没有了，练度还在
    await select("银灰");
    expect(store().charInput).toMatchObject({ level: 60, candleHolder: false, attributeModifier: { atkOutPercent: 0, atkInPercent: 0, atkFinal: 0, atkSpd: 0 } });
  });

  test("没选干员也能重置", async () => {
    await arrange(SCENES[4]);
    store().removeActiveCharName();
    await store().resetInputs();
    expect([store().charInput, input().relics]).toEqual([undefined, []]);
  });

  test("取不到关卡：报错，页面和存档都没动", async () => {
    await arrange(SCENES[4]);
    const { useDamageCalculatorStore } = await import("~/stores/damageCalculatorStore");
    useDamageCalculatorStore.setState({ levels: {} });
    const [before, saved] = [everything(), await read()];
    network.before = () => {
      throw new TypeError("Failed to fetch");
    };
    await expect(store().resetInputs()).rejects.toThrow("Failed to fetch");
    expect(everything()).toEqual(before);
    expect(await read()).toEqual(saved);
  });

  test("等关卡的时候又换了主题：不重置，存档没动", async () => {
    await arrange(SCENES[4]);
    const saved = await read();
    const resetting = store().resetInputs();
    await store().setRogueKey(RogueTopic.ROGUE_1);
    expect(await resetting).toBeUndefined();
    expect(store().rogueInput.topic).toBe(RogueTopic.ROGUE_1);
    expect(store().charInput.attributeModifier.atkInPercent).toBe(50);
    expect(await read()).toEqual(saved);
  });
});

describe("取关卡数据的时候", () => {
  test("又换了主题：读回来的作废，后换的算数", async () => {
    await enter(RogueTopic.ROGUE_5);
    await SCENES[4][2]();
    const saved = snapshot();
    await reopen();
    const restoring = store().setRogueKey(RogueTopic.ROGUE_5, saved);
    await Promise.all([store().setRogueKey(RogueTopic.ROGUE_1), restoring]);
    expect(store().rogueInput.topic).toBe(RogueTopic.ROGUE_1);
    expect(store().rogueInput.rogue_5.relics).toEqual([]);
    expect([store().specItemEdits, store().enemyData]).toEqual([{}, undefined]);
    expect(store().relicWrapperMap.rogue_5.rogue_5_relic_fight_2.layer).toBe(40);
  });

  test("取不到：报错，什么都不改，之后还能用默认的进来", async () => {
    await enter(RogueTopic.ROGUE_5);
    await stage("zone_4", "ro5_n_4_1");
    const saved = snapshot();
    await reopen();
    network.before = () => {
      throw new Error("断网");
    };
    const before = store().rogueInput;
    await expect(store().setRogueKey(RogueTopic.ROGUE_5, saved)).rejects.toThrow("断网");
    expect(store().rogueInput).toBe(before);
    delete network.before;
    await store().setRogueKey(RogueTopic.ROGUE_5);
    expect([store().rogueInput.topic, store().stageId]).toEqual([RogueTopic.ROGUE_5, "ro5_b_4"]);
  });

  const offline = (block: (url: string) => boolean) => {
    network.before = (url) => {
      if (block(url)) throw new TypeError("Failed to fetch");
    };
  };
  const custom = async () => {
    await enter(RogueTopic.ROGUE_5);
    store().setRogueDifficulty(9);
    await stage("zone_4", "ro5_n_4_2", 1);
    await store().setSelectedIds(["rogue_5_relic_fight_2"]);
    store().setRelicLayer("rogue_5_relic_fight_2", "10");
    const local = { topic: undefined, rougeTopic: {} } as Pick<CalculatorLocalState, "topic" | "rougeTopic">;
    expect(writeTopic(local, store())).toBe(true);
    await reopen();
    return JSON.parse(JSON.stringify(local)) as typeof local;
  };

  test.each<[string, (url: string) => boolean, Any]>([
    ["只有存的那一关取不到：换成这个区域的第一关，别的照样恢复", (url) => url.includes("5_4-2"), { topic: "rogue_5", difficulty: 9, zone: "zone_4", relics: ["rogue_5_relic_fight_2"] }],
    ["一个都取不到：停在原来的主题上", () => true, { topic: "rogue_6", difficulty: 16, zone: "zone_1", relics: [] }],
  ])("%s；没再动过就不改存档，动了才改", async (_name, block, expected) => {
    const local = await custom();
    const kept = JSON.stringify(local);
    // 除了存的那一关，区域里别的关卡用的是空数据，不用联网
    offline(block);
    expect(await store().restoreTopic(RogueTopic.ROGUE_5, local.rougeTopic.rogue_5)).toBe(false);
    expect({ topic: store().rogueInput.topic, ...input() }).toMatchObject(expected);
    expect(store().stageId).toBe(store().renderStages[0].id);
    const partial = JSON.stringify(snapshotTopic(store()));

    expect(writeTopic(local, store(), partial)).toBe(false);
    expect(JSON.stringify(local)).toBe(kept);

    // 网络好了，原来存的还能完整恢复
    delete network.before;
    expect(await store().restoreTopic(RogueTopic.ROGUE_5, local.rougeTopic.rogue_5)).toBe(true);
    expect([store().stageId, store().relicWrapperMap.rogue_5.rogue_5_relic_fight_2.layer]).toEqual(["ro5_n_4_2", 10]);

    store().setRogueDifficulty(3);
    expect(writeTopic(local, store(), partial)).toBe(true);
    expect(local.rougeTopic.rogue_5).toMatchObject({ difficulty: 3, stage: "ro5_n_4_2" });
  });

  test("进页面时灌数据的一遍卡住了，离开再进来恢复好了它才到：不能把恢复好的清掉", async () => {
    await enter(RogueTopic.ROGUE_5);
    await SCENES[4][2]();
    const saved = snapshot();
    const before = picture();

    let arrive = () => {};
    network.before = () => new Promise((resolve) => (arrive = resolve));
    const late = store().initStore(gameData);
    delete network.before;
    await reopen();
    await store().setRogueKey(RogueTopic.ROGUE_5, saved);
    mountPanels();
    arrive();
    await late;
    expect(picture()).toEqual(before);
  });
});
