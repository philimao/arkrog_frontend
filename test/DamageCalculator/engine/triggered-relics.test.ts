/**
 * 要触发、要看处境的藏品：每一种用解包原文带给一名真的干员，核对面板上、算伤害时各多了多少，以及假设里怎么写。
 * 哪些打起来才触发、哪些部署完就定下来，见 `relics/conditions.ts`；默认勾不勾的规则在 `relic-options.test.ts`。
 */
import { beforeAll, describe, expect, test } from "vitest";
import routing from "../data/relic-routing.json";
import { createCalculator, loadSample, type Calculator } from "./harness";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any; // 夹具是外部 JSON

await import("~/modules/Tool/DamageCalculator/calculator");
const { normalizeRelic, wrapRelicData } = await import("~/stores/damageCalculator/calcUtils/relicUtils");
const { getDisabledRelicIds } = await import("~/modules/Tool/DamageCalculator/relics/availability");

let calculator: Calculator;
beforeAll(async () => void (calculator = await createCalculator()), 60_000);

/** 页面上刚选中的样子 */
const pick = (id: string, patch: object = {}): Any => {
  const data = normalizeRelic({ pinyin: "x", ...(routing.relics as Any)[id] });
  return { ...data, ...wrapRelicData(data), ...patch };
};
const zeroed = (modifiers: Any, speed: number) => ({
  atk: modifiers.outer.mul.atk + modifiers.atkMul, atkOut: modifiers.outer.mul.atk, atkFinal: modifiers.atkFinalMul,
  def: modifiers.outer.mul.def + modifiers.defMul, maxHp: modifiers.outer.mul.maxHp + modifiers.maxHpMul, attackSpeed: speed + modifiers.attackSpeedAdd,
});
/** 带上这些藏品，局内面板、算伤害时各多了多少；只列变了的 */
const gains = (relics: Any[]) => {
  const [none, input] = [calculator.build(), calculator.build({ extraRelics: relics })] as Any[];
  const zero = zeroed(none.modifiers, none.operator.base.attackSpeed) as Any;
  const minus = (now: Any) => Object.fromEntries(Object.entries(now).map(([key, value]) => [key, Math.round(((value as number) - zero[key]) * 1e6) / 1e6]).filter(([, value]) => value !== 0));
  const speed = input.operator.base.attackSpeed;
  return {
    panel: minus(zeroed(input.panelModifiers?.base ?? input.modifiers, speed)),
    skillPanel: minus(zeroed(input.panelModifiers?.skill ?? input.modifiers, speed)),
    damage: minus(zeroed(input.modifiers, speed)),
    says: input.notices.assumptions.map(({ message }: Any) => message),
    lost: input.notices.unsupported.map(({ message }: Any) => message),
  };
};
/** 换一名干员：别的都和样本里一样 */
const as = async (operator: { id: string; name: string; skillId: string }) =>
  calculator.prepare({ ...loadSample("银灰三技能打高普尼克"), operator: { ...loadSample("银灰三技能打高普尼克").operator, ...operator, module: null } });

describe("银灰（近战）带上时", () => {
  beforeAll(async () => void (await calculator.prepare(loadSample("银灰三技能打高普尼克"))));

  /** 打起来才触发的：伤害里有，两页面板上都没有 */
  const triggered: [id: string, damage: object, says: string][] = [
    ["rogue_4_relic_legacy_155", { atk: 0.7 }, "《光耀卡西米尔》按『刚触发过闪避』一直成立算"],
    ["rogue_6_relic_legacy_126", { attackSpeed: 70 }, "《光耀卡西米尔》按『刚触发过闪避』一直成立算"],
    ["rogue_4_relic_legacy_156", { atk: 1.3 }, "《归来》按『刚触发过闪避』一直成立算"],
    ["rogue_5_relic_legacy_147", { atk: 1.3 }, "《归来》按『刚触发过闪避』一直成立算"],
    ["rogue_5_relic_legacy_144", { atk: 0.3 }, "设计师量尺按『刚触发过闪避』一直成立算"],
    ["rogue_5_relic_legacy_145", { atk: 0.3 }, "“法术杀手”按『刚触发过闪避』一直成立算"],
    ["rogue_5_relic_legacy_161", { atk: 0.4 }, "后土残片按『化境地块上有人刚开技能』一直成立算"],
    ["rogue_5_relic_legacy_71", { attackSpeed: 40 }, "冰结的躯壳按『刚受到过伤害』一直成立算"],
    ["rogue_3_relic_fight_16", { atk: 0.4, def: 0.4 }, "霜牡的肩甲按『刚阻挡过 2 名以上敌人』一直成立算"],
    ["rogue_3_relic_fight_17", { attackSpeed: 80 }, "雪牝的护手按『刚阻挡过 3 名以上敌人』一直成立算"],
    ["rogue_5_relic_legacy_154", { atk: 0.5 }, "手镯轮按『阻挡着敌人』一直成立算"],
    ["rogue_4_relic_legacy_163", { atk: 0.6 }, "探索者背包按『刚从异常状态恢复』一直成立算"],
    ["rogue_6_relic_fight_23", { attackSpeed: 50 }, "猎犬病特效药按『狂躁元素爆发期间』一直成立算，爆发自己给的攻速 +50 没有算"],
    // 层数由用户填，一开始是满层
    ["rogue_6_relic_legacy_125", { atk: 2 }, "《拳经三问》按已经开过 40 次技能算"],
    ["rogue_5_relic_legacy_155", { attackSpeed: 60 }, "老磨盘按已经受到 10 次伤害算"],
    ["rogue_5_relic_legacy_156", { attackSpeed: 40 }, "鸣脊兽按攻速一直加着 40 算"],
  ];
  test.each(triggered)("%s：只进伤害 %o", (id, damage, says) => {
    expect(gains([pick(id)])).toEqual({ panel: {}, skillPanel: {}, damage, says: [says], lost: [] });
  });

  /** 部署完就定下来的：面板和伤害一样 */
  const settled: [id: string, gain: object, says: string[]][] = [
    ["rogue_2_relic_fight_128", { atk: 0.5, attackSpeed: 50 }, ["遗落之帜按『站在那一格上』一直成立算"]],
    ["rogue_5_relic_fight_1", { atk: 1 }, ["封神令按『在侵入点周围 8 格』一直成立算"]],
    ["rogue_4_relic_fight_9", { attackSpeed: 35 }, ["私人巫术终端按『进战斗时用了灵感』一直成立算"]],
    ["rogue_4_relic_fight_15", { attackSpeed: 30 }, ["魔王的旗帜按『目标生命已满』一直成立算"]],
    ["rogue_5_relic_return_28", { attackSpeed: 50 }, ["魔王的旗帜按『目标生命已满』一直成立算"]],
    ["rogue_3_relic_fight_20", { attackSpeed: 30 }, ["不灭的火炬按周围 4 格有 1 名别的干员算"]],
    // 填几个就是几个，不另外写假设
    ["rogue_6_relic_cargo_2", { atk: 0.08, maxHp: 0.08 }, []],
    ["rogue_6_start_4", { atk: 0.1, atkOut: 0.1, maxHp: 0.1 }, []],
  ];
  test.each(settled)("%s：面板和伤害都有 %o", (id, gain, says) => {
    expect(gains([pick(id)])).toEqual({ panel: gain, skillPanel: gain, damage: gain, says, lost: [] });
  });

  test("人数、件数填多少算多少", () => {
    expect(gains([pick("rogue_3_relic_fight_20", { layer: 3 })]).damage).toEqual({ attackSpeed: 90 });
    expect(gains([pick("rogue_6_relic_cargo_2", { layer: 5 })]).panel).toEqual({ atk: 0.4, maxHp: 0.4 });
    expect(gains([pick("rogue_6_start_4", { layer: 4 })]).panel).toEqual({ atk: 0.4, atkOut: 0.4, maxHp: 0.4 });
  });

  test("减攻击力的默认不勾，勾上时面板和伤害一起减", () => {
    expect(gains([pick("rogue_4_relic_curse_5")])).toEqual({ panel: {}, skillPanel: {}, damage: {}, says: [], lost: [] });
    expect(gains([pick("rogue_4_relic_curse_5", { conditionOn: true })])).toMatchObject({ panel: { atk: -0.3 }, damage: { atk: -0.3 }, says: ["未叙魔王残片按『这名干员有负荷』一直成立算"] });
  });

  test("取消勾选：面板和伤害都没有，也不说没有算", () => {
    for (const [id] of [...triggered.slice(0, 13), ...settled.slice(0, 5)])
      expect([id, gains([pick(id, { conditionOn: false })])]).toEqual([id, { panel: {}, skillPanel: {}, damage: {}, says: [], lost: [] }]);
  });

  test("闪避后加攻击力：界园的三件是同一种，只算最高的一件；别的主题两件换了键，都算", () => {
    const [back, ruler, killer] = ["rogue_5_relic_legacy_147", "rogue_5_relic_legacy_144", "rogue_5_relic_legacy_145"];
    const of = (...relics: Any[]) => {
      const { damage, says } = gains(relics);
      return [damage, says];
    };
    // 和先后没有关系
    for (const order of [[back, ruler, killer], [ruler, killer, back]]) {
      const [damage, says] = of(...order.map((id) => pick(id)));
      expect(damage).toEqual({ atk: 1.3 });
      expect([...(says as string[])].sort()).toEqual(["“法术杀手”按不和《归来》叠加算", "《归来》按『刚触发过闪避』一直成立算", "设计师量尺按不和《归来》叠加算"].sort());
    }
    // 高的那件没勾，才轮到别的；一样高的只算一件
    expect(of(pick(back, { conditionOn: false }), pick(ruler), pick(killer))).toEqual([{ atk: 0.3 }, ["设计师量尺按『刚触发过闪避』一直成立算", "“法术杀手”按不和设计师量尺叠加算"]]);
    expect(of(pick("rogue_4_relic_legacy_156"), pick("rogue_4_relic_legacy_155"))[0]).toEqual({ atk: 2 });
  });

  test("后土残片给的是全场，不看他站不站化境地块", () => {
    const relic = pick("rogue_5_relic_legacy_161");
    for (const dygmnyTile of [true, false]) {
      const [none, input] = [calculator.build({ place: { dygmnyTile } }), calculator.build({ place: { dygmnyTile }, extraRelics: [relic] })];
      expect(input.modifiers.atkMul - none.modifiers.atkMul).toBeCloseTo(0.4, 9);
    }
  });

  test("和他无关的：别的职业的、给有召唤物的干员的，不算也不提", () => {
    for (const id of ["rogue_5_relic_legacy_97", "rogue_6_relic_legacy_65", "rogue_3_relic_legacy_136", "rogue_5_relic_return_34", "rogue_4_relic_legacy_160", "rogue_5_relic_raidian_1"])
      expect([id, gains([pick(id)])]).toEqual([id, { panel: {}, skillPanel: {}, damage: {}, says: [], lost: [] }]);
  });

  test("看用没用灵感、又只减部署费用的（原始痕迹）：不报没有算；同样写法改攻击力的照报", () => {
    const relic = pick("rogue_4_relic_fight_10");
    expect(gains([relic])).toEqual({ panel: {}, skillPanel: {}, damage: {}, says: [], lost: [] });
    const buffs = relic.buffs.map((buff: Any) => ({ ...buff, blackboard: buff.blackboard.map((bb: Any) => (bb.key === "cost" ? { ...bb, key: "atk", value: 0.5 } : bb)) }));
    expect(gains([{ ...relic, buffs }])).toMatchObject({ damage: {}, lost: [expect.stringContaining("用没用灵感")] });
  });

  test("触发了也只加防御、生命的 9 种：不算，也不报没有算", () => {
    for (const id of ["rogue_4_relic_legacy_151", "rogue_4_relic_legacy_158", "rogue_3_relic_fight_35", "rogue_4_relic_fight_6", "rogue_4_relic_fight_14", "rogue_5_relic_richg_4", "rogue_5_relic_legacy_158", "rogue_5_relic_legacy_159", "rogue_5_relic_legacy_163"])
      expect([id, gains([pick(id)])]).toEqual([id, { panel: {}, skillPanel: {}, damage: {}, says: [], lost: [] }]);
  });

  test("翱翼：能选的干员里没有出手时在飞的，选不了", () => {
    expect(getDisabledRelicIds([pick("rogue_6_relic_fight_18"), pick("rogue_4_relic_legacy_156")])).toEqual(["rogue_6_relic_fight_18"]);
  });
});

test("只给某些职业、有召唤物的：换成对得上的干员", async () => {
  await as({ id: "char_1045_svash2", name: "凛御银灰", skillId: "skchr_svash2_3" });
  const minute = { atk: 1, def: 1 };
  for (const id of ["rogue_5_relic_legacy_97", "rogue_6_relic_legacy_65"])
    expect(gains([pick(id)])).toEqual({ panel: minute, skillPanel: minute, damage: minute, says: ["钝爪-百战按『开战后 60 秒内』一直成立算"], lost: [] });
  expect(gains([pick("rogue_4_relic_legacy_160")])).toEqual({ panel: { atk: 0.6 }, skillPanel: { atk: 0.6 }, damage: { atk: 0.6 }, says: ["空羽兽按『召唤物在场』一直成立算"], lost: [] });

  await as({ id: "char_1035_wisdel", name: "维什戴尔", skillId: "skchr_wisdel_3" });
  const [target, roar] = ["rogue_3_relic_legacy_136", "rogue_4_relic_hand_6"].map((id) => gains([pick(id)]));
  expect([target.panel, target.damage, target.says[0]]).toEqual([{}, { atk: 1.5 }, "碎靶之手按已经叠了 10 层算"]);
  expect([roar.panel, roar.damage, roar.says[0]]).toEqual([{}, { atk: 1.5 }, "轰鸣之手按已经叠了 10 层算"]);
});

test("久居之手：最多 5 层，萨卡兹那件配着锈刃-久居能到 8 层", async () => {
  await as({ id: "char_1041_angel2", name: "新约能天使", skillId: "skchr_angel2_3" });
  const [hand, partner] = ["rogue_4_relic_hand_4", "rogue_4_relic_book_4"];
  const of = (...relics: Any[]) => {
    const { panel, damage, says, lost } = gains(relics);
    return [panel, damage, says, lost];
  };
  expect(of(pick(hand))).toEqual([{}, { atk: 1.25 }, ["久居之手按已经叠了 5 层算"], []]);
  expect(of(pick(hand, { layer: 8 }))).toEqual([{}, { atk: 1.25 }, ["久居之手按已经叠了 5 层算"], []]);
  const other = { ...pick(hand), id: partner, name: "锈刃-久居", buffs: [] };
  expect(gains([pick(hand, { layer: 8 }), other]).damage).toEqual({ atk: 2 });
  expect(of(pick("rogue_5_relic_return_34", { layer: 8 }))[1]).toEqual({ atk: 1.25 });
});

test("电弧的掌机只给召唤物：干员本人不动，召唤物攻击力每层 +100", async () => {
  await as({ id: "char_4195_radian", name: "电弧", skillId: "skchr_radian_3" });
  const [none, one, three] = [undefined, 1, 3].map((layer) => calculator.build(layer ? { extraRelics: [pick("rogue_5_relic_raidian_1", { layer })] } : {}));
  expect([one.modifiers, three.modifiers]).toEqual([none.modifiers, none.modifiers]);
  const added = (input: typeof none) => Object.values(input.operator.tokens ?? {}).map(({ modifiers }) => modifiers.atkAdd);
  expect([added(none), added(one), added(three)]).toEqual([[0, 0, 0], [100, 100, 100], [300, 300, 300]]);
  // 三种召唤物都吃，按几名算只说一遍
  const says = three.notices.assumptions.map(({ message }) => message).filter((message) => message.includes("掌机"));
  expect(says).toEqual(["电弧的掌机按场上有 3 名召唤物算"]);
  // 层数说的是干员本人的、带勾选项的，召唤物不跟着吃
  const own = calculator.build({ extraRelics: ["rogue_5_relic_legacy_155", "rogue_5_relic_legacy_156", "rogue_5_relic_legacy_144", "rogue_3_relic_fight_16"].map((id) => pick(id)) });
  expect(Object.values(own.operator.tokens ?? {}).map(({ modifiers, base }) => [modifiers.atkMul, base.attackSpeed])).toEqual(
    Object.values(none.operator.tokens ?? {}).map(({ modifiers, base }) => [modifiers.atkMul, base.attackSpeed]),
  );
});
