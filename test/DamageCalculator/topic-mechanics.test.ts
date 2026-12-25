/**
 * 主题机制（通用面板）的测试：rogue_1 的幻觉与剧目、rogue_2 的回响 / 委托 / 排异反应、rogue_3 的密文板与坍缩范式。
 *
 * 机制条目在 `topics/<主题>.ts` 的 `mechanics` 里，以藏品 buff 的写法交给 `analyzeTopicSpec`。
 * 这条链路上「写错键名 → 静默不生效」很常见，所以每个带效果的条目都要求真的写进了某个乘区。
 */
import { beforeAll, describe, expect, test } from "vitest";
import { CalculatorHelper } from "~/modules/Tool/DamageCalculator/calculator";
import type { BuffContext } from "~/modules/Tool/DamageCalculator/calculator/buff-context";
import { ExpressionGroupNode } from "~/modules/Tool/DamageCalculator/calculator/ast";
import { TOPIC_CONFIGS, type TopicMechanicItem } from "~/modules/Tool/DamageCalculator/topics";
import {
  isMechanicAvailable,
  pruneMechanics,
  toTopicSpecItem,
  toggleMechanic,
} from "~/modules/Tool/DamageCalculator/TopicSpecSection/components/generic-topic-spec-items";
import { isBlackboardActiveForChar } from "~/modules/Tool/DamageCalculator/utils";
import { RogueTopic, type CharData, type EnemyData, type RelicBuff } from "~/types/gameData";

beforeAll(() => {
  const noop = () => {};
  console.log = noop;
  console.group = noop;
  console.groupCollapsed = noop;
  console.groupEnd = noop;
});

function enemy(levelType: "NORMAL" | "ELITE" | "BOSS", tags: string[] = [], id = "enemy_generic"): EnemyData {
  return {
    id,
    level: 0,
    name: { m_defined: true, m_value: id },
    levelType: { m_defined: true, m_value: levelType },
    enemyTags: { m_defined: true, m_value: tags },
  } as unknown as EnemyData;
}

const allItems = Object.values(TOPIC_CONFIGS).flatMap((config) =>
  (config.mechanics ?? []).flatMap((group) => group.items.map((item) => ({ topic: config.key, group, item }))),
);
const itemOf = (id: string): TopicMechanicItem => {
  const found = allItems.find((entry) => entry.item.id === id);
  if (!found) throw new Error(`没有这个主题机制：${id}`);
  return found.item;
};

/** 把若干条目应用到一份空的 context 上 */
function apply(ids: string[], enemyData?: EnemyData): BuffContext {
  const context = CalculatorHelper.createAdditionContext();
  CalculatorHelper.analyzeTopicSpec({ topicSpecItems: ids.map((id) => toTopicSpecItem(itemOf(id))), enemyData }, context);
  return context;
}

/** context 里所有偏离初始值的槽位 */
function changed(context: BuffContext): Record<string, number> {
  const base = CalculatorHelper.createAdditionContext() as unknown as Record<string, Record<string, unknown>>;
  const out: Record<string, number> = {};
  for (const [zone, slots] of Object.entries(context)) {
    if (!slots || typeof slots !== "object" || Array.isArray(slots)) continue;
    for (const [key, node] of Object.entries(slots as Record<string, unknown>)) {
      if (!(node instanceof ExpressionGroupNode)) continue;
      const value = node.calculate();
      if (value !== (base[zone][key] as ExpressionGroupNode).calculate()) out[`${zone}.${key}`] = Math.round(value * 1e6) / 1e6;
    }
  }
  return out;
}

describe("配置自检", () => {
  test("只有 rogue_1 / 2 / 3 用通用面板；条目 id 全局唯一", () => {
    const topics = Object.values(TOPIC_CONFIGS)
      .filter((config) => config.mechanics)
      .map((config) => config.key);
    expect(topics).toEqual([RogueTopic.ROGUE_1, RogueTopic.ROGUE_2, RogueTopic.ROGUE_3]);
    const ids = allItems.map((entry) => entry.item.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  test("难度门槛不超过主题的最高难度", () => {
    for (const { topic, item } of allItems) {
      if (item.minDifficulty !== undefined) {
        expect(item.minDifficulty, item.id).toBeLessThanOrEqual(TOPIC_CONFIGS[topic].difficulty.max);
      }
    }
  });

  test.each(allItems.filter((entry) => entry.item.buffs.length > 0).map((entry) => [entry.item.id, entry.item] as const))(
    "%s：效果真的写进了乘区",
    (id, item) => {
      // 机制可能只对某类敌人或只对我方生效：在几种典型敌人里至少有一种能看到变化
      const candidates = [enemy("NORMAL"), enemy("ELITE"), enemy("BOSS"), enemy("NORMAL", ["collapsal"])];
      const results = candidates.map((enemyData) => apply([id], enemyData));
      expect(results.some((context) => Object.keys(changed(context)).length > 0)).toBe(true);
      // 每一条 buff 都至少对其中一种敌人生效（没有写了却永远用不上的 buff）
      for (const buff of item.buffs) {
        const single = { ...toTopicSpecItem(item), buffs: [buff] };
        const hit = candidates.some((enemyData) => {
          const context = CalculatorHelper.createAdditionContext();
          CalculatorHelper.analyzeTopicSpec({ topicSpecItems: [single], enemyData }, context);
          return Object.keys(changed(context)).length > 0;
        });
        expect(hit, JSON.stringify(buff)).toBe(true);
      }
    },
  );

  test("没有可计算效果的条目不改任何乘区", () => {
    for (const { item } of allItems.filter((entry) => entry.item.buffs.length === 0)) {
      expect(changed(apply([item.id], enemy("ELITE"))), item.id).toEqual({});
    }
  });
});

describe("rogue_1：幻觉、剧目、登场强化", () => {
  test("臆想：敌方攻击、防御、生命 ×1.1", () => {
    expect(changed(apply(["rogue_1_variation_7"], enemy("BOSS")))).toEqual({
      "in_game_buff_final_mul.enemy_atk": 1.1,
      "in_game_buff_final_mul.enemy_def": 1.1,
      "in_game_buff_final_mul.enemy_max_hp": 1.1,
    });
  });

  test("生存：我方攻击 +50%、攻速 +50；非领袖敌人攻击 ×1.5、攻速 +50，领袖不吃", () => {
    expect(changed(apply(["rogue_1_variation_8"], enemy("ELITE")))).toEqual({
      "relic_rune_mul.atk": 1.5,
      "relic_rune_add.attack_speed": 50,
      "in_game_buff_final_mul.enemy_atk": 1.5,
      "in_game_buff_add.enemy_attack_speed": 50,
    });
    const boss = changed(apply(["rogue_1_variation_8"], enemy("BOSS")));
    expect(boss["in_game_buff_final_mul.enemy_atk"]).toBeUndefined();
    expect(boss["relic_rune_mul.atk"]).toBe(1.5);
  });

  test("慎想症：我方生命、防御、再部署 +100%", () => {
    expect(changed(apply(["rogue_1_variation_16"]))).toEqual({
      "relic_rune_mul.max_hp": 2,
      "relic_rune_mul.def": 2,
      "relic_rune_mul.respawn_time": 2,
    });
  });

  test("剧目：霜牡与雪牝两版；猩红七丘的狼母只加非领袖敌人的生命", () => {
    expect(changed(apply(["rogue_1_capsule_6"]))).toEqual({ "relic_rune_mul.atk": 1.15, "relic_rune_mul.max_hp": 1.15 });
    expect(changed(apply(["rogue_1_capsule_19"]))).toEqual({ "relic_rune_mul.atk": 1.3, "relic_rune_mul.max_hp": 0.7 });
    expect(changed(apply(["rogue_1_capsule_21"], enemy("NORMAL")))).toEqual({
      "in_game_buff_final_mul.enemy_max_hp": 2,
      "in_game_buff_final_mul.enemy_move_speed": 0.25,
    });
    expect(changed(apply(["rogue_1_capsule_21"], enemy("BOSS")))).toEqual({});
  });

  test("登场强化：精英、领袖攻击 ×1.3、减伤 50%；普通敌人不吃", () => {
    const expected = {
      "in_game_buff_final_mul.enemy_atk": 1.3,
      "in_game_buff_final_mul.enemy_damage_resistance": 0.5,
    };
    expect(changed(apply(["rogue_1_n14_entry"], enemy("ELITE")))).toEqual(expected);
    expect(changed(apply(["rogue_1_n14_entry"], enemy("BOSS")))).toEqual(expected);
    expect(changed(apply(["rogue_1_n14_entry"], enemy("NORMAL")))).toEqual({});
    // 水月 N18 是同一条词条
    expect(changed(apply(["rogue_2_n18_entry"], enemy("BOSS")))).toEqual(expected);
  });
});

describe("rogue_2：回响、委托、启示、排异反应", () => {
  test("回响", () => {
    expect(changed(apply(["rogue_2_variation_2"], enemy("NORMAL")))).toEqual({
      "relic_rune_add.attack_speed": 50,
      "in_game_buff_add.enemy_attack_speed": 50,
    });
    expect(changed(apply(["rogue_2_variation_2"], enemy("BOSS")))).toEqual({ "relic_rune_add.attack_speed": 50 });
    expect(changed(apply(["rogue_2_variation_5"], enemy("NORMAL")))).toEqual({ "in_game_buff_add.enemy_magic_resistance": 15 });
    expect(changed(apply(["rogue_2_variation_6"], enemy("BOSS")))).toEqual({ "in_game_buff_final_mul.enemy_def": 1.5 });
  });

  test("死战不退：敌人生命、攻击 ×1.3；乌萨斯的怒号：敌人攻击、移速 ×0.7", () => {
    expect(changed(apply(["rogue_2_task_002"], enemy("ELITE")))).toEqual({
      "in_game_buff_final_mul.enemy_max_hp": 1.3,
      "in_game_buff_final_mul.enemy_atk": 1.3,
    });
    expect(changed(apply(["rogue_2_virtue_1"], enemy("ELITE")))).toEqual({
      "in_game_buff_final_mul.enemy_atk": 0.7,
      "in_game_buff_final_mul.enemy_move_speed": 0.7,
    });
  });

  test("血肉畸变：攻击力最终乘算 ×0.5（强化版 ×0.25）", () => {
    expect(changed(apply(["rogue_2_mutation_4"]))).toEqual({ "in_game_buff_final_mul.atk": 0.5 });
    expect(changed(apply(["rogue_2_mutation_8"]))).toEqual({ "in_game_buff_final_mul.atk": 0.25 });
  });

  test("多个机制同时生效时各自连乘：众我 + 死战不退 + 登场强化（领袖）", () => {
    expect(changed(apply(["rogue_2_variation_6", "rogue_2_task_002", "rogue_2_n18_entry"], enemy("BOSS")))).toEqual({
      "in_game_buff_final_mul.enemy_def": 1.5,
      "in_game_buff_final_mul.enemy_max_hp": 1.3,
      "in_game_buff_final_mul.enemy_atk": 1.69,
      "in_game_buff_final_mul.enemy_damage_resistance": 0.5,
    });
  });
});

describe("rogue_3：密文板、坍缩范式", () => {
  test("密文板的三条战斗效果", () => {
    expect(changed(apply(["node_effect_R_E1_a"]))).toEqual({ "relic_rune_add.attack_speed": 50 });
    expect(changed(apply(["node_effect_R_E2_a"]))).toEqual({ "relic_rune_mul.max_hp": 1.5 });
    expect(changed(apply(["node_effect_R_E4_a"]))).toEqual({ "relic_rune_mul.respawn_time": 0.7 });
  });

  test("非线性移动 / 行动只作用于坍缩体", () => {
    expect(changed(apply(["rogue_3_chaos_3"], enemy("NORMAL", ["collapsal"])))).toEqual({
      "in_game_buff_final_mul.enemy_max_hp": 1.15,
      "in_game_buff_final_mul.enemy_move_speed": 1.15,
    });
    expect(changed(apply(["rogue_3_chaos_3_a"], enemy("ELITE", ["collapsal"])))).toEqual({
      "in_game_buff_final_mul.enemy_max_hp": 1.2,
      "in_game_buff_final_mul.enemy_move_speed": 1.2,
      "in_game_buff_add.enemy_attack_speed": 20,
    });
    expect(changed(apply(["rogue_3_chaos_3"], enemy("NORMAL", ["sarkaz"])))).toEqual({});
  });

  test("睁眼瞎对所有敌人生效；国度上的攻速惩罚作用于我方", () => {
    expect(changed(apply(["rogue_3_chaos_9_a"], enemy("BOSS")))).toEqual({ "in_game_buff_final_mul.enemy_max_hp": 1.1 });
    expect(changed(apply(["rogue_3_chaos_2_a"]))).toEqual({ "relic_rune_add.attack_speed": -75 });
  });
});

describe("选中、取消与按难度清理", () => {
  const group = TOPIC_CONFIGS[RogueTopic.ROGUE_1].mechanics!.find((item) => item.id === "rogue_1_capsule")!;
  const [a, b] = group.items;

  test("单选分组：选第二个会挤掉第一个；再点一次取消", () => {
    let selected = toggleMechanic([], group, a);
    expect(selected.map((item) => item.id)).toEqual([a.id]);
    selected = toggleMechanic(selected, group, b);
    expect(selected.map((item) => item.id)).toEqual([b.id]);
    expect(toggleMechanic(selected, group, b)).toEqual([]);
  });

  test("不同分组互不影响", () => {
    const variation = TOPIC_CONFIGS[RogueTopic.ROGUE_1].mechanics!.find((item) => item.id === "rogue_1_variation")!;
    let selected = toggleMechanic([], group, a);
    selected = toggleMechanic(selected, variation, variation.items[0]);
    expect(selected.map((item) => item.id)).toEqual([a.id, variation.items[0].id]);
  });

  test("难度不够的条目不可选，调低难度后从已选里清掉", () => {
    const entry = itemOf("rogue_1_n14_entry");
    expect(isMechanicAvailable(entry, 13)).toBe(false);
    expect(isMechanicAvailable(entry, 14)).toBe(true);
    const selected = [toTopicSpecItem(entry), toTopicSpecItem(a)];
    expect(pruneMechanics(selected, RogueTopic.ROGUE_1, 15)).toBe(selected);
    expect(pruneMechanics(selected, RogueTopic.ROGUE_1, 13).map((item) => item.id)).toEqual([a.id]);
    // 换了主题：全部清掉
    expect(pruneMechanics(selected, RogueTopic.ROGUE_3, 15)).toEqual([]);
  });
});

describe("藏品选择器：子职业可以是竖线分隔的列表", () => {
  const buff = (subProfession: string): RelicBuff => ({
    key: "char_attribute_mul",
    blackboard: [
      { key: "selector.sub_profession", value: 0, valueStr: subProfession },
      { key: "atk", value: 0.3, valueStr: null },
    ],
  });
  const char = (subProfessionId: string) =>
    ({ name: "测试干员", profession: "SNIPER", subProfessionId, position: "RANGED" }) as unknown as CharData;

  test("列表里有该子职业就生效", () => {
    expect(isBlackboardActiveForChar(buff("fastshot|closerange|longrange"), char("closerange"))).toBe(true);
    expect(isBlackboardActiveForChar(buff("fastshot|closerange|longrange"), char("aoesniper"))).toBe(false);
    // 单个子职业的旧写法不变
    expect(isBlackboardActiveForChar(buff("fastshot"), char("fastshot"))).toBe(true);
    expect(isBlackboardActiveForChar(buff("fastshot"), char("closerange"))).toBe(false);
  });
});
