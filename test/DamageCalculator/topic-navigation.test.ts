/**
 * 关卡导航（区域下拉、默认层数）的测试。
 *
 * 一、新旧对照：rogue_4 / 5 / 6 的分区归属、默认层数与配置化之前一致；
 *     有意改动的地方逐条写在用例里，其余差异一律算回归。
 * 二、全主题：每个关卡都能在某个分区里找到（登记过的例外除外），下拉里没有空分区。
 * 三、rogue_1 / 2 / 3 的归属与默认层。
 *
 * 夹具 data/topic-navigation.json 是六个主题的区域与关卡清单（80.2.0）。
 */
import { describe, expect, test } from "vitest";
import {
  getDefaultLayerForStage,
  getDefaultLayerForZone,
  getNavOfZone,
} from "~/modules/Tool/DamageCalculator/EnemySection/enemyUtils";
import { TOPIC_CONFIGS } from "~/modules/Tool/DamageCalculator/topics";
import { initialCalcGameDataState } from "~/stores/damageCalculator/calcConstants";
import type { RogueInput } from "~/stores/damageCalculator/calcTypes";
import type { RogueKey, StageData, ZoneOfRogue } from "~/types/gameData";
import {
  getDefaultLayerForStageLegacy,
  getDefaultLayerForZoneLegacy,
  getNavOfZoneLegacy,
} from "./legacy/enemyUtils.nav.legacy";
import fixture from "./data/topic-navigation.json";

const zones = fixture.zones as unknown as Record<string, ZoneOfRogue>;
const stages = fixture.stages as unknown as Record<RogueKey, Record<string, StageData>>;
const ALL_TOPICS = Object.keys(stages) as RogueKey[];
const LAYERS = ["layer_1", "layer_2", "layer_3", "layer_4", "layer_5", "layer_6", "layer_7"];

function rogueInputOf(topic: RogueKey, zone: string, layer: string): RogueInput {
  const input = JSON.parse(JSON.stringify(initialCalcGameDataState.rogueInput)) as RogueInput;
  input.topic = topic as RogueInput["topic"];
  input[input.topic].zone = zone;
  input[input.topic].layer = layer;
  return input;
}

/** 关卡 id → 命中它的分区 id 列表 */
function membership(nav: Array<{ id: string; filter: (stage: StageData) => boolean }>, topic: RogueKey) {
  const out: Record<string, string[]> = {};
  for (const stage of Object.values(stages[topic])) {
    out[stage.id] = nav.filter((zone) => zone.filter(stage)).map((zone) => zone.id);
  }
  return out;
}

/** 没有任何分区收录的关卡。登记在这里的才允许不出现在下拉里 */
const UNLISTED_STAGES: Record<string, string[]> = {
  // 没有名字的占位关
  rogue_4: ["ro4_b_9"],
};

/**
 * 相对旧实现有意改动的归属：关卡 id → 现在所在的分区。
 * rogue_5：旧的归层公式把录忆（b_8）算进了来去处，又漏掉了真正在来去处的止变（b_9）与定乾坤（b_10）。
 */
const INTENDED_MEMBERSHIP: Record<string, Record<string, string[]>> = {
  rogue_5: {
    ro5_b_8: ["zone_stashed_recruit"],
    ro5_b_9_a: ["zone_8"],
    ro5_b_9_b: ["zone_8"],
    ro5_b_9_c: ["zone_8"],
    ro5_b_9_d: ["zone_8"],
    ro5_b_9_e: ["zone_8"],
    ro5_b_10: ["zone_8"],
    ro5_b_10_b: ["zone_8"],
  },
};
/** 相对旧实现有意改动的分区名称 */
const INTENDED_ZONE_NAMES: Record<string, Record<string, string>> = {
  rogue_5: { zone_8: "VIII 来去处 · 朔" },
};

describe("新旧对照：rogue_4 / 5 / 6 的导航与配置化之前一致", () => {
  const topics = ["rogue_4", "rogue_5", "rogue_6"] as RogueKey[];

  test.each(topics)("%s：每个关卡命中的分区不变（登记的改动除外）", (topic) => {
    expect(membership(getNavOfZone(topic, zones), topic)).toEqual({
      ...membership(getNavOfZoneLegacy(topic, zones), topic),
      ...INTENDED_MEMBERSHIP[topic],
    });
  });

  test.each(topics)("%s：分区的 id、名称、顺序不变（只去掉了空分区）", (topic) => {
    const legacy = getNavOfZoneLegacy(topic, zones);
    const stageList = Object.values(stages[topic]);
    const legacyNonEmpty = legacy.filter((zone) => stageList.some((stage) => zone.filter(stage)));
    const current = getNavOfZone(topic, zones, stages[topic]);
    expect(current.map((zone) => [zone.id, zone.name])).toEqual(
      legacyNonEmpty.map((zone) => [zone.id, INTENDED_ZONE_NAMES[topic]?.[zone.id] ?? zone.name]),
    );
    // 不传关卡清单时保留全部分区（与旧实现逐个对应）
    expect(getNavOfZone(topic, zones).map((zone) => zone.id)).toEqual(legacy.map((zone) => zone.id));
  });

  test("去掉的空分区：rogue_4 的指点迷津，rogue_6 的诡意行商、指点迷津", () => {
    const removed = (topic: RogueKey) => {
      const kept = new Set(getNavOfZone(topic, zones, stages[topic]).map((zone) => zone.id));
      return getNavOfZoneLegacy(topic, zones)
        .map((zone) => zone.id)
        .filter((id) => !kept.has(id));
    };
    expect(removed("rogue_4" as RogueKey)).toEqual(["zone_stashed_recruit"]);
    expect(removed("rogue_5" as RogueKey)).toEqual([]);
    expect(removed("rogue_6" as RogueKey)).toEqual(["zone_shop", "zone_stashed_recruit"]);
  });

  test.each(topics)("%s：选中关卡时的默认层不变（录忆改为第五层）", (topic) => {
    for (const stage of Object.values(stages[topic])) {
      for (const layer of LAYERS) {
        const input = rogueInputOf(topic, "zone_1", layer);
        const expected = stage.id === "ro5_b_8" ? "layer_5" : getDefaultLayerForStageLegacy(stage.id, input);
        expect(getDefaultLayerForStage(stage.id, input), `${stage.id} @ ${layer}`).toBe(expected);
      }
    }
  });

  test.each(topics)("%s：选中分区时的默认层——没登记默认层的关卡不变，登记了的以关卡为准", (topic) => {
    const stageLayer = TOPIC_CONFIGS[topic as keyof typeof TOPIC_CONFIGS].navigation.stageLayer ?? {};
    let compared = 0;
    for (const zone of getNavOfZone(topic, zones, stages[topic])) {
      for (const stage of Object.values(stages[topic]).filter((item) => zone.filter(item))) {
        for (const layer of LAYERS) {
          const input = rogueInputOf(topic, zone.id, layer);
          const current = getDefaultLayerForZone(stage.id, input, zones);
          if (stageLayer[stage.id]) {
            // 有意改动：旧实现只在「选中关卡」时用关卡默认层，「选中分区」时按分区规则，
            // 两者对同一个关卡可能给出不同的层（例：叙事要约在第五层选中诡意行商分区会落到第一层）。
            expect(current, `${zone.id}/${stage.id} @ ${layer}`).toBe(stageLayer[stage.id]);
          } else {
            expect(current, `${zone.id}/${stage.id} @ ${layer}`).toBe(getDefaultLayerForZoneLegacy(stage.id, input, zones));
            compared++;
          }
        }
      }
    }
    expect(compared).toBeGreaterThan(500);
  });
});

describe("全主题：关卡收录与空分区", () => {
  test.each(ALL_TOPICS)("%s：每个关卡都被某个分区收录（登记的例外除外）", (topic) => {
    const m = membership(getNavOfZone(topic, zones, stages[topic]), topic);
    const unlisted = Object.keys(m).filter((id) => m[id].length === 0);
    expect(unlisted.sort()).toEqual([...(UNLISTED_STAGES[topic] ?? [])].sort());
  });

  test.each(ALL_TOPICS)("%s：只有狭路相逢会出现在多个分区（三至五层）", (topic) => {
    const m = membership(getNavOfZone(topic, zones, stages[topic]), topic);
    for (const [id, ids] of Object.entries(m)) {
      if (id.split("_")[1] === "duel") expect(ids, id).toEqual(["zone_3", "zone_4", "zone_5"]);
      else expect(ids.length, id).toBeLessThanOrEqual(1);
    }
  });

  test.each(ALL_TOPICS)("%s：下拉里没有空分区，分区 id 不重复", (topic) => {
    const nav = getNavOfZone(topic, zones, stages[topic]);
    const stageList = Object.values(stages[topic]);
    for (const zone of nav) expect(stageList.some((stage) => zone.filter(stage)), zone.id).toBe(true);
    expect(new Set(nav.map((zone) => zone.id)).size).toBe(nav.length);
  });

  test.each(ALL_TOPICS)("%s：配置里登记的区域、关卡都真实存在", (topic) => {
    const nav = TOPIC_CONFIGS[topic as keyof typeof TOPIC_CONFIGS].navigation;
    const zoneIds = Object.keys(zones[topic]);
    const stageIds = Object.keys(stages[topic]);
    for (const zoneId of [
      ...Object.keys(nav.bossZones),
      ...Object.keys(nav.bossSuffix ?? {}),
      ...Object.keys(nav.zoneLayer ?? {}),
      ...Object.keys(nav.zoneDisplayLayer ?? {}),
    ]) {
      expect(zoneIds, zoneId).toContain(zoneId);
    }
    for (const stageId of [...Object.keys(nav.stageLayer ?? {}), ...(nav.shopStages ?? [])]) {
      expect(stageIds, stageId).toContain(stageId);
    }
    // 险路恶敌的序号都对得上真实关卡，且同一个序号不会登记到两个区域
    const prefix = TOPIC_CONFIGS[topic as keyof typeof TOPIC_CONFIGS].stagePrefix;
    const seen = new Set<number>();
    for (const numbers of Object.values(nav.bossZones)) {
      for (const n of numbers) {
        expect(stageIds.some((id) => id === `${prefix}_b_${n}` || id.startsWith(`${prefix}_b_${n}_`)), `${prefix}_b_${n}`).toBe(true);
        expect(seen.has(n), `${prefix}_b_${n} 重复登记`).toBe(false);
        seen.add(n);
      }
    }
  });
});

describe("rogue_1 / 2 / 3 的归属与默认层", () => {
  const topics = ["rogue_1", "rogue_2", "rogue_3"] as RogueKey[];
  const zoneOf = (topic: RogueKey) => membership(getNavOfZone(topic, zones, stages[topic]), topic);

  test.each(topics)("%s：每个关卡恰好属于一个分区", (topic) => {
    const multi = Object.entries(zoneOf(topic)).filter(([, ids]) => ids.length !== 1);
    expect(multi).toEqual([]);
  });

  test("rogue_1：五层、六层各两个结局关；事件战全部归不期而遇", () => {
    const m = zoneOf("rogue_1" as RogueKey);
    for (const n of [1, 2, 3, 4, 5]) expect(m[`ro1_b_${n}`]).toEqual(["zone_3"]);
    expect(m.ro1_b_6).toEqual(["zone_5"]);
    expect(m.ro1_b_7).toEqual(["zone_5"]);
    expect(m.ro1_b_8).toEqual(["zone_6"]);
    expect(m.ro1_b_9).toEqual(["zone_6"]);
    for (const n of [1, 2, 3, 4, 5]) expect(m[`ro1_ev_${n}`]).toEqual(["zone_incident"]);
    const names = getNavOfZone("rogue_1" as RogueKey, zones, stages.rogue_1).map((zone) => zone.name);
    expect(names).toEqual([
      "I 迷雾歧途",
      "II 落阳庭院",
      "III 故土残躯",
      "IV 噩梦之始",
      "V 血月长廊",
      "VI 渴欲大厅 · “剧团喉舌” / “剧作家”",
      "不期而遇",
    ]);
  });

  test("rogue_2：两个六层结局关在幽海丛林，隐藏层绀碧摇篮收录三个特殊险路恶敌", () => {
    const m = zoneOf("rogue_2" as RogueKey);
    expect(m.ro2_b_6).toEqual(["zone_6"]);
    expect(m.ro2_b_7).toEqual(["zone_6"]);
    for (const n of [8, 9, 10]) expect(m[`ro2_b_${n}`]).toEqual(["zone_7"]);
    expect(m.ro2_b_1_b).toEqual(["zone_3"]);
    // 行商战只有竭泽而渔、图穷匕见
    expect(m.ro2_ev_4).toEqual(["zone_shop"]);
    expect(m.ro2_ev_5).toEqual(["zone_shop"]);
    for (const n of [1, 2, 3]) expect(m[`ro2_ev_${n}`]).toEqual(["zone_incident"]);
    const nav = getNavOfZone("rogue_2" as RogueKey, zones, stages.rogue_2);
    // 隐藏层不编号
    expect(nav.find((zone) => zone.id === "zone_7")!.name).toBe("绀碧摇篮");
    expect(nav.find((zone) => zone.id === "zone_6")!.name).toBe("VI 幽海丛林 · 伊莎玛拉 / 伊祖米克");
    // 进入绀碧摇篮默认按第四层（继承进入前的层，用户可改）
    expect(getDefaultLayerForZone("ro2_b_8", rogueInputOf("rogue_2" as RogueKey, "zone_7", "layer_6"), zones)).toBe("layer_4");
  });

  test("rogue_3：深埋迷境不进下拉；永恒之尘默认按第六层（通过第 5 层后进入）", () => {
    const nav = getNavOfZone("rogue_3" as RogueKey, zones, stages.rogue_3);
    expect(nav.map((zone) => zone.id)).toEqual([
      "zone_1",
      "zone_2",
      "zone_3",
      "zone_4",
      "zone_5",
      "zone_6",
      "zone_7",
      "zone_incident",
      "zone_shop",
    ]);
    const m = zoneOf("rogue_3" as RogueKey);
    expect(m.ro3_b_6_b).toEqual(["zone_6"]);
    expect(m.ro3_b_7).toEqual(["zone_7"]);
    expect(m.ro3_ev_6).toEqual(["zone_shop"]);
    expect(m.ro3_ev_9).toEqual(["zone_incident"]);
    expect(getDefaultLayerForZone("ro3_b_7", rogueInputOf("rogue_3" as RogueKey, "zone_7", "layer_2"), zones)).toBe("layer_6");
    expect(getDefaultLayerForZone("ro3_b_6", rogueInputOf("rogue_3" as RogueKey, "zone_6", "layer_2"), zones)).toBe("layer_6");
  });

  test("没有固有层数的关卡：选中分区或选中关卡都落到登记的默认层", () => {
    const input = rogueInputOf("rogue_3" as RogueKey, "zone_incident", "layer_1");
    expect(getDefaultLayerForStage("ro3_ev_9", input)).toBe("layer_6");
    expect(getDefaultLayerForZone("ro3_ev_9", input, zones)).toBe("layer_6");
    // 没登记的关卡保持当前层
    expect(getDefaultLayerForStage("ro3_n_2_1", rogueInputOf("rogue_3" as RogueKey, "zone_2", "layer_2"))).toBe("layer_2");
  });
});
