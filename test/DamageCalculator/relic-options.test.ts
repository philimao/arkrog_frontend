/**
 * 藏品能不能选、选了之后的说明，以及两种「条件选项」：藏品上的勾选项、干员当前生命。
 *
 * 藏品取自 data/relic-routing.json（解包原文），经页面同一套 `getRelicsData` → `getRelicWrappers` 处理。
 */
import { beforeAll, describe, expect, test } from "vitest";
import { createStore } from "zustand/vanilla";
import { devtools } from "zustand/middleware";
import { immer } from "zustand/middleware/immer";
import { CalculatorHelper } from "~/modules/Tool/DamageCalculator/calculator";
import { getDisabledRelicIds, isKingSuitRelic } from "~/modules/Tool/DamageCalculator/relics/availability";
import { getRelicCondition, isConditionOn, RELIC_CONDITIONS, settleConditions, type ConditionSituation } from "~/modules/Tool/DamageCalculator/relics/conditions";
import { shownLayerCap } from "~/modules/Tool/DamageCalculator/relics/layer-limit";
import { getRelicNotes, UNCOUNTED_EFFECTS } from "~/modules/Tool/DamageCalculator/relics/notes";
import { bestOperatorHp, isInactiveAtOperatorHp, resolveOperatorHp } from "~/modules/Tool/DamageCalculator/relics/operator-hp";
import { disallowedValueStrs } from "~/modules/Tool/DamageCalculator/utils";
import { initialState } from "~/stores/damageCalculator/calcConstants";
import type { DCalculatorActions, DCalculatorState } from "~/stores/damageCalculator/calcTypes";
import { getRelicsData, getRelicWrappers } from "~/stores/damageCalculator/calcUtils/relicUtils";
import { createRelicSlice } from "~/stores/damageCalculator/slices/relicSlice";
import { RogueTopic, type CharData, type EnemyData, type RelicDataExt, type RelicWrapper } from "~/types/gameData";
import fixture from "./data/relic-routing.json";

beforeAll(() => {
  const noop = () => {};
  console.log = noop;
  console.group = noop;
  console.groupCollapsed = noop;
  console.groupEnd = noop;
});

type Relic = RelicDataExt & RelicWrapper;
const raw = Object.fromEntries(
  Object.entries(fixture.relics).map(([id, relic]) => [id, { ...relic, type: "RELIC", pinyin: "x", rarity: "RARE" }]),
);
const topicOf = (topic: string) => {
  const own = Object.fromEntries(Object.entries(raw).filter(([, relic]) => relic.topic === topic));
  const data = getRelicsData({ [topic]: own } as never, { [topic]: own } as never, topic as never);
  return { data, wrappers: getRelicWrappers(data) };
};
const TOPICS = Object.fromEntries(["rogue_1", "rogue_2", "rogue_3", "rogue_4", "rogue_5", "rogue_6"].map((t) => [t, topicOf(t)]));
const relicOf = (id: string, patch: Partial<RelicWrapper> = {}): Relic => {
  const { data, wrappers } = TOPICS[id.slice(0, 7)];
  return { ...data[id], ...wrappers[id], ...patch };
};
const topicRelics = (topic: string) => Object.keys(TOPICS[topic].data).map((id) => relicOf(id));

const char = (profession: string) =>
  ({ name: "测试干员", profession, subProfessionId: "x", position: "MELEE" }) as unknown as CharData;
const enemyData = { id: "enemy_generic", levelType: { m_value: "NORMAL" }, enemyTags: { m_value: [] } } as unknown as EnemyData;
const analyze = (relics: Relic[], charData = char("WARRIOR")) => CalculatorHelper.analyzeRelics({ charData, enemyData, relics });
const atkOf = (relics: Relic[], charData?: CharData) => analyze(relics, charData).in_game_buff_mul.atk.calculate();
const aspdOf = (relics: Relic[]) => analyze(relics).in_game_buff_add.attack_speed.calculate();

describe("能不能选", () => {
  test("国王套按标记放行，不看名字", () => {
    for (const topic of ["rogue_2", "rogue_3", "rogue_4", "rogue_5"]) {
      const suit = topicRelics(topic).filter(isKingSuitRelic);
      expect(suit.length, topic).toBeGreaterThan(2);
      expect(getDisabledRelicIds(suit)).toEqual([]);
      expect(getDisabledRelicIds(suit.map((relic) => ({ ...relic, name: "改了名字" })))).toEqual([]);
    }
    // 没有标记、也不写乘区的照旧置灰
    const unmarked = relicOf("rogue_2_relic_grace_77");
    unmarked.buffs = unmarked.buffs.filter((buff) => buff.key !== "global_buff_normal");
    expect(getDisabledRelicIds([unmarked])).toEqual([unmarked.id]);
  });

  test("水月、萨米：冠冕 + 护戒 + 水晶共 3 件，冠冕取 +150%；只有两件取 +50%", () => {
    for (const [crown, ring, crystal] of [
      ["rogue_2_relic_fight_146", "rogue_2_relic_grace_77", "rogue_2_relic_grace_78"],
      ["rogue_3_relic_legacy_170", "rogue_3_relic_legacy_163", "rogue_3_relic_legacy_173"],
    ]) {
      expect(atkOf([relicOf(crown), relicOf(ring), relicOf(crystal)])).toBe(2.5);
      expect(atkOf([relicOf(crown), relicOf(ring)])).toBe(1.5);
    }
  });

  test("效果全部被停掉的置灰，说明只有同名不同效果的那件照旧可选", () => {
    const off = [
      "rogue_6_relic_hand_3", // 坚御之手
      "rogue_6_relic_hand_4", // 慑空之手
      "rogue_6_relic_hand_5", // 波纹之手（黑流树海）
      "rogue_1_relic_p27", // 支柱-次要战场
      "rogue_3_relic_fight_33", // 范式中和仪
      "rogue_6_relic_fight_22", // 河谷祭祈（名字在黑名单里）
    ];
    for (const id of off) expect(getDisabledRelicIds([relicOf(id)]), id).toEqual([id]);
    // 萨卡兹的波纹之手是另一种效果（配断杖-波纹加攻速）。用别的主题的同名藏品不该被连带
    const sameName = { ...relicOf("rogue_6_relic_hand_5"), ...{ id: "rogue_4_relic_hand_3" } };
    sameName.buffs = [
      {
        key: "global_buff_normal",
        blackboard: [
          { key: "reliance_relics", value: 0, valueStr: "rogue_4_relic_book_3" },
          { key: "key", value: 0, valueStr: "rogue_4_caster_hand[pair]" },
          { key: "attack_speed", value: 20, valueStr: null },
        ],
      },
    ];
    expect(getDisabledRelicIds([sameName])).toEqual([]);
  });

  test("只停了其中一条的仍可选，「未计入」后面写是哪一样", () => {
    for (const [id, text] of [
      ["rogue_4_relic_fight_8", "回复生命"], // 国王的延伸：技力照算
      ["rogue_5_relic_return_25", "回复生命"],
      ["rogue_6_relic_fight_25", "敌人生命"], // 猎犬咖啡：我方生命、攻击照算
    ]) {
      expect(getDisabledRelicIds([relicOf(id)]), id).toEqual([]);
      expect(getRelicNotes(relicOf(id)), id).toEqual([text]);
    }
    // 都算了的什么都不写，带条件、带层数的也一样
    for (const id of ["rogue_1_relic_q33", "rogue_5_relic_legacy_156", "rogue_2_relic_fight_141"]) expect(getRelicNotes(relicOf(id)), id).toEqual([]);
  });

  test("只给某一名干员的 7 种都能选，卡片上不另加说明", () => {
    for (const id of [
      "rogue_4_relic_fight_20", // 无惧之刃
      "rogue_5_relic_return_9",
      "rogue_5_relic_fight_7", // 长明灯引
      "rogue_5_relic_cardg_1", // 四方绘料
      "rogue_5_relic_cardg_2", // 四时丹青毫
      "rogue_5_relic_cardg_5", // 艺影
      "rogue_5_relic_cardg_6", // 商影
      "rogue_6_relic_cargo_10", // 同行者
    ]) {
      expect(getDisabledRelicIds([relicOf(id)]), id).toEqual([]);
      expect(getRelicNotes(relicOf(id)), id).toEqual([]);
    }
  });

  test("disallowedValueStrs 里每一条都有给用户看的说法", () => {
    expect(Object.keys(UNCOUNTED_EFFECTS).sort()).toEqual([...disallowedValueStrs].sort());
  });

  test("溃决之手可选（要能勾），但整件都标「未计入」", () => {
    const relic = relicOf("rogue_3_relic_hand_3");
    expect(getDisabledRelicIds([relic])).toEqual([]);
    expect(getRelicNotes(relic)).toEqual([""]);
  });
});

describe("藏品上的勾选项", () => {
  /** 没动过时勾不勾 */
  const byDefault = (id: string, situation: ConditionSituation = {}) => isConditionOn({}, getRelicCondition(relicOf(id))!, situation);

  test("没动过时：加成的勾上，减攻击力的不勾；store 里不记，动过才记", () => {
    const off = Object.keys(raw).filter((id) => getRelicCondition(relicOf(id)) && !byDefault(id));
    expect(off.map((id) => raw[id].name)).toEqual(["未叙魔王残片"]);
    // 厉-无皎之昧是通宝，不在这份夹具里
    expect(RELIC_CONDITIONS.env_001_storm.defaultOn).toBe(false);
    expect(Object.keys(raw).filter((id) => "conditionOn" in relicOf(id))).toEqual([]);
  });

  test("要阻挡敌人的：挡不住的干员默认不勾，自己勾了照算", () => {
    const [ribbon, ring, shoulder, gloves] = ["rogue_1_relic_q33", "rogue_5_relic_legacy_154", "rogue_3_relic_fight_16", "rogue_3_relic_fight_17"];
    const unit = (position: string, blockCnt: number) => ({ charData: { position, phases: [{ attributesKeyFrames: [{ data: { blockCnt } }] }] } as unknown as CharData });
    const on = (situation: ConditionSituation) => [ribbon, ring, shoulder, gloves].map((id) => byDefault(id, situation));
    // 荣耀绶带、手镯轮要挡得住 1 个，霜牡的肩甲 2 个，雪牝的护手 3 个
    expect([1, 2, 3].map((count) => on(unit("MELEE", count)))).toEqual([[true, true, false, false], [true, true, true, false], [true, true, true, true]]);
    // 远程位的站在高台上，挡不住；带了洁白的舞鞋能放到低地。漆黑的舞鞋是反过来的，不算
    expect(on(unit("RANGED", 1))).toEqual([false, false, false, false]);
    expect(on({ ...unit("RANGED", 1), relics: [relicOf("rogue_6_relic_legacy_37")] })).toEqual([true, true, false, false]);
    expect(on({ ...unit("RANGED", 1), relics: [relicOf("rogue_6_relic_legacy_36")] })).toEqual([false, false, false, false]);
    // 场景选项里说了不阻挡敌人
    expect(on({ ...unit("MELEE", 3), blocking: false })).toEqual([false, false, false, false]);
    // 模组加的阻挡数算上
    const charInput = { phase: unit("MELEE", 1).charData.phases[0], uniEquip: { attributeBlackboard: [{ key: "block_cnt", value: 1 }] } } as unknown as ConditionSituation["charInput"];
    expect(on({ ...unit("MELEE", 1), charInput })).toEqual([true, true, true, false]);
    const [settled] = settleConditions([relicOf(ribbon)], unit("RANGED", 1));
    expect([settled.conditionOn, atkOf([settled])]).toEqual([false, 1]);
    const [chosen] = settleConditions([relicOf(ribbon, { conditionOn: true })], unit("RANGED", 1));
    expect([chosen.conditionOn, atkOf([chosen])]).toEqual([true, 2]);
  });

  test("魔王的旗帜要目标生命是满的，国王套要目标生命是 1：一起带时旗帜默认不勾", () => {
    for (const [flag, crown] of [["rogue_4_relic_fight_15", "rogue_4_relic_legacy_154"], ["rogue_5_relic_return_28", "rogue_5_relic_return_26"]]) {
      expect(byDefault(flag), flag).toBe(true);
      expect(byDefault(flag, { relics: [relicOf(flag), relicOf(crown)] }), flag).toBe(false);
    }
    // 国王套里不看目标生命的（护戒把目标生命换成护盾）不影响
    const ring = relicOf("rogue_2_relic_grace_77");
    expect(byDefault("rogue_4_relic_fight_15", { relics: [ring] })).toBe(true);
    const settled = settleConditions([relicOf("rogue_4_relic_fight_15"), relicOf("rogue_2_relic_fight_146")], {});
    expect(settled.map(({ conditionOn }) => conditionOn)).toEqual([false, undefined]);
  });

  test("战斗里自己叠的初始就是满层，击败敌人累计的不动；层数框后面写着上限，数据里写 999 的等于没有上限，不写", () => {
    const cases: [name: string, layer: number, caps: (number | undefined)[]][] = [
      // 久居之手：萨卡兹那件带着锈刃-久居能到 8 层
      ["掠食之手", 10, [10]], ["久居之手", 5, [5, 8]], ["鸣脊兽", 40, [40]], ["老磨盘", 10, [10]], ["《拳经三问》", 40, [40]],
      ["刻勋之手", 1, [99]], ["仇名录", 1, [undefined]],
    ];
    const all = Object.keys(raw).map((id) => relicOf(id));
    for (const [name, layer, caps] of cases) {
      const found = all.filter((relic) => relic.name === name);
      expect(found.length, name).toBeGreaterThan(0);
      for (const relic of found) {
        expect(relic.layer, relic.id).toBe(layer);
        expect(caps, relic.id).toContain(shownLayerCap(relic));
      }
    }
  });

  test("没勾就不算；没有这个字段时取默认值", () => {
    const cases: Array<[string, string, (relic: Relic) => number, number, number]> = [
      // 荣耀绶带、锈刃-遗世独立：攻击力；“见衡”：敌方防御、法抗
      ["荣耀绶带", "rogue_1_relic_q33", (relic) => atkOf([relic]), 2, 1],
      ["锈刃-遗世独立", "rogue_4_relic_book_5", (relic) => atkOf([relic], char("SPECIAL")), 1.7, 1],
      ["“见衡”防御", "rogue_5_relic_custog_7", (relic) => analyze([relic]).in_game_buff_final_mul.enemy_def.calculate(), 0.7, 1],
      ["“见衡”法抗", "rogue_5_relic_custog_7", (relic) => analyze([relic]).in_game_buff_final_mul.enemy_magic_resistance.calculate(), 0.7, 1],
      // 没有 key、条件另写的：私人巫术终端。默认不勾的：未叙魔王残片
      ["私人巫术终端", "rogue_4_relic_fight_9", (relic) => analyze([relic]).relic_rune_add.attack_speed.calculate(), 35, 0],
      ["未叙魔王残片", "rogue_4_relic_curse_5", (relic) => atkOf([relic]), 0.7, 1],
    ];
    for (const [name, id, read, on, off] of cases) {
      // 不知道处境时按成立得了算
      const initial = byDefault(id) ? on : off;
      expect(read(relicOf(id)), name).toBeCloseTo(initial, 9);
      expect(read(relicOf(id, { conditionOn: true })), name).toBeCloseTo(on, 9);
      expect(read(relicOf(id, { conditionOn: false })), name).toBe(off);
      expect(read(relicOf(id, { conditionOn: undefined })), name).toBeCloseTo(initial, 9);
    }
  });

  test("一件藏品只登记了一个条件，而且条件键在解包夹具里确实有", () => {
    const seen = new Set<unknown>();
    for (const relic of Object.values(raw) as unknown as Relic[]) {
      const found = relic.buffs.map((buff) => getRelicCondition({ buffs: [buff] })).filter((condition) => condition);
      expect(found.length, relic.name).toBeLessThan(2);
      found.forEach((condition) => seen.add(condition));
    }
    // 厉-无皎之昧是通宝，不在这份夹具里
    const missing = Object.entries(RELIC_CONDITIONS).filter(([, condition]) => !seen.has(condition)).map(([key]) => key);
    expect(missing).toEqual(["env_001_storm"]);
    // 同样写着「用没用灵感」，但只减部署费用的（原始痕迹）没有勾选项
    expect(getRelicCondition(relicOf("rogue_4_relic_fight_10"))).toBeUndefined();
  });
});

describe("干员当前生命", () => {
  const tonic = () => relicOf("rogue_2_relic_fight_140"); // 古乔治营养原浆：满血攻击 +30%
  const stim = () => relicOf("rogue_2_relic_fight_141"); // 紧急活性剂：30% 生命攻速 +60
  const cocoa = () => relicOf("rogue_6_relic_fight_14"); // 热辣可可：30% 生命攻击 +150%

  test("只带一类：和没有这个选项时一样", () => {
    expect([bestOperatorHp(tonic()), bestOperatorHp(stim()), bestOperatorHp(cocoa())]).toEqual(["full", "low", "low"]);
    expect(resolveOperatorHp([tonic()])).toBe("full");
    expect(atkOf([tonic()])).toBeCloseTo(1.3, 9);
    expect(resolveOperatorHp([stim()])).toBe("low");
    expect(aspdOf([stim()])).toBe(60);
    expect(aspdOf([relicOf("rogue_6_relic_legacy_102"), cocoa()])).toBe(100);
    expect(atkOf([relicOf("rogue_6_relic_legacy_102"), cocoa()])).toBe(2.5);
    // 与干员生命无关的藏品不参与判断
    expect(resolveOperatorHp([relicOf("rogue_2_relic_fight_122"), stim()])).toBe("low");
  });

  test("两类同带：默认按满血，低血那件没有加成、显示成没有生效；改成 30% 就反过来", () => {
    const inactive = (relics: Relic[]) => relics.map((relic) => isInactiveAtOperatorHp(relic, relics));
    const both = [tonic(), stim(), relicOf("rogue_2_relic_fight_122")];
    expect([atkOf(both.slice(0, 2)), aspdOf(both.slice(0, 2))]).toEqual([1.3, 0]);
    expect(inactive(both)).toEqual([false, true, false]);
    const low = both.map((relic) => ({ ...relic, hpState: "low" as const }));
    expect([atkOf(low.slice(0, 2)), aspdOf(low.slice(0, 2))]).toEqual([1, 60]);
    expect(inactive(low)).toEqual([true, false, false]);
    // 没选的、用户手动停用的不在 `selected` 里，说不上吃不吃得到，不变灰
    expect(isInactiveAtOperatorHp(stim(), [tonic()])).toBe(false);
  });

  test("用户选过的优先，只带一类时也照选的算", () => {
    expect(aspdOf([{ ...stim(), hpState: "full" }])).toBe(0);
  });
});

describe("界面状态存在 store 里", () => {
  type State = DCalculatorState & DCalculatorActions;
  const makeStore = () => {
    const store = createStore<State>()(
      devtools(immer((set, get, api) => ({ ...initialState, ...createRelicSlice(set, get, api) }) as State)),
    );
    store.setState({
      rogueInput: { ...initialState.rogueInput, topic: RogueTopic.ROGUE_2 },
      relicWrapperMap: { rogue_2: structuredClone(TOPICS.rogue_2.wrappers) } as never,
      relicDataMap: { rogue_2: TOPICS.rogue_2.data } as never,
    });
    return store;
  };

  test("勾选写进 store，已选栏和选择列表读的是同一份", () => {
    const store = makeStore();
    store.getState().updateRelic("rogue_2_relic_fight_146", "conditionOn", false);
    expect(store.getState().relicWrapperMap.rogue_2.rogue_2_relic_fight_146.conditionOn).toBe(false);
  });

  test("干员当前生命：最后一件相关藏品取消后，忘掉选过的值", async () => {
    const store = makeStore();
    const [tonic, stim] = ["rogue_2_relic_fight_140", "rogue_2_relic_fight_141"];
    const hp = () => [tonic, stim].map((id) => store.getState().relicWrapperMap.rogue_2[id].hpState);
    await store.getState().setSelectedIds([tonic, stim]);
    store.getState().updateRelics([tonic, stim], "hpState", "low");
    await store.getState().unselectRelic(stim);
    expect(hp()).toEqual(["low", "low"]);
    await store.getState().unselectRelic(tonic);
    expect(hp()).toEqual([undefined, undefined]);
  });
});
