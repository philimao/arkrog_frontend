import type { RelicBuff } from "~/types/gameData";

/**
 * 「给了某一名干员」的藏品（黑流树海）。
 *
 * 游戏里这几件把效果给「立即进阶的那名干员」或「下一个招募、进阶的干员」，计算器一律按「给了当前这名干员」算。
 * 效果数值在解包 `details.rogue_6.charBuffData` 里，藏品自己的黑板没有，后端也没有下发这张表，所以手抄在这里。
 * `test/DamageCalculator/relic-assigned-buffs.test.ts` 拿它和解包逐项对账（本地读不到解包时跳过）。
 *
 * 抄的时候只加一样东西：`selector.profession`。解包里没有写给哪个职业（由进阶券决定），不补就给谁都生效；
 * 不限职业的写全 8 个职业，和别的藏品的写法一致，这样逐帧引擎不会把它也算给召唤物。
 *
 * 没有收的（零食盒、静谧扩香石、幸运饼干，以及折戟、铁卫、残弩、医者、锈刃五件新典训）见 docs/14-relic-triage.md。
 */
export interface AssignedCharBuff {
  /** 藏品名，只为了读得懂 */
  name: string;
  /** 解包 `charBuffData` 的键；对应关系由那边的 `iconId`（= 藏品 id）给出 */
  charBuffId: string;
  /** 整件都没有算进伤害，界面上标「未计入」 */
  notComputed?: boolean;
  buffs: RelicBuff[];
}

const ALL_PROFESSIONS = "warrior|sniper|tank|medic|support|caster|special|pioneer";
const num = (key: string, value: number) => ({ key, value, valueStr: null });
const str = (key: string, valueStr: string) => ({ key, value: 0, valueStr });
const only = (professions: string) => str("selector.profession", professions);

export const ASSIGNED_CHAR_BUFFS: Record<string, AssignedCharBuff> = {
  rogue_6_relic_assign_1: {
    name: "钝爪-新典训",
    charBuffId: "rogue_6_from_relic_1",
    buffs: [
      {
        key: "char_ability_new",
        blackboard: [str("key", "rogue_6_pioneer_skill"), num("max_stack_cnt", 6), num("atk", 0.1), only("pioneer")],
      },
    ],
  },
  rogue_6_relic_assign_2: {
    name: "断杖-新典训",
    charBuffId: "rogue_6_from_relic_2",
    buffs: [
      {
        key: "char_ability_new",
        blackboard: [
          str("key", "rogue_6_caster_attack"),
          num("max_stack_cnt", 5),
          num("magic_resistance", -5),
          only("caster"),
        ],
      },
    ],
  },
  rogue_6_relic_assign_8: {
    name: "支柱-新典训",
    charBuffId: "rogue_6_from_relic_8",
    buffs: [
      {
        key: "char_ability_new",
        blackboard: [
          str("key", "defdown[support]"),
          num("def", -0.4),
          num("magic_resistance", -0.4),
          only("support"),
        ],
      },
    ],
  },
  rogue_6_relic_assign_9: {
    name: "疗养礼品卡",
    charBuffId: "rogue_6_from_relic_9",
    buffs: [{ key: "char_attribute_add", blackboard: [num("attack_speed", 50), only(ALL_PROFESSIONS)] }],
  },
  rogue_6_relic_assign_10: {
    name: "指中狼",
    charBuffId: "rogue_6_from_relic_10",
    // 「不能使用技能」没有做，算伤害时连攻击力、攻速也没有算。面板上照样显示
    notComputed: true,
    buffs: [
      {
        key: "char_ability_new",
        blackboard: [
          str("key", "rogue_6_skill_forbidden"),
          num("atk", 1),
          num("attack_speed", 50),
          only(ALL_PROFESSIONS),
        ],
      },
    ],
  },
  rogue_6_relic_assign_11: {
    name: "“老妈的鼓励”",
    charBuffId: "rogue_6_from_relic_11",
    buffs: [
      {
        key: "char_ability_new",
        blackboard: [str("key", "rogue_6_atk_up_first_time"), num("atk", 0.5), only(ALL_PROFESSIONS)],
      },
    ],
  },
  rogue_6_relic_assign_12: {
    name: "发泡胶",
    charBuffId: "rogue_6_from_relic_12",
    buffs: [
      { key: "char_attribute_add", blackboard: [num("attack_speed", -50), only(ALL_PROFESSIONS)] },
      { key: "char_attribute_mul", blackboard: [num("atk", 1.2), only(ALL_PROFESSIONS)] },
    ],
  },
};

/** 藏品黑板里指向 `charBuffData` 的那条 buff：没有数值，效果并进来之后就不需要了 */
const POINTER_KEY = "next_recruit_upgrade_char_buff";

export const isAssignedRelic = (id: string): boolean => Object.hasOwn(ASSIGNED_CHAR_BUFFS, id);

/** 把「给了当前这名干员」的效果并进藏品数据；别的藏品原样返回 */
export function withAssignedBuffs<T extends { id: string; buffs: RelicBuff[] }>(relic: T): T {
  if (!isAssignedRelic(relic.id)) return relic;
  const assigned = ASSIGNED_CHAR_BUFFS[relic.id];
  return { ...relic, buffs: [...relic.buffs.filter((buff) => buff.key !== POINTER_KEY), ...assigned.buffs] };
}
