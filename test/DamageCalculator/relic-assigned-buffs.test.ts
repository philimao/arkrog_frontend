/**
 * 「给了某一名干员」的 7 件藏品（relics/assigned-buffs.ts）：效果落在哪、对谁生效，以及手抄的数值和解包对账。
 *
 * 对账读本地解包（环境变量 DATA_PATH，和藏品覆盖用例同一约定），读不到就跳过：
 *   DATA_PATH=<解包仓库> corepack pnpm exec vitest run test/DamageCalculator/relic-assigned-buffs.test.ts
 */
import fs from "node:fs";
import path from "node:path";
import { beforeAll, describe, expect, test } from "vitest";
import { CalculatorHelper } from "~/modules/Tool/DamageCalculator/calculator";
import { ASSIGNED_CHAR_BUFFS, withAssignedBuffs } from "~/modules/Tool/DamageCalculator/relics/assigned-buffs";
import { getDisabledRelicIds } from "~/modules/Tool/DamageCalculator/relics/availability";
import { getRelicNotes } from "~/modules/Tool/DamageCalculator/relics/notes";
import { getRelicsData, getRelicWrappers } from "~/stores/damageCalculator/calcUtils/relicUtils";
import type { CharData, EnemyData, ItemData, RelicBuff, RelicData, RelicDataExt, RelicWrapper } from "~/types/gameData";
import fixture from "./data/relic-routing.json";

beforeAll(() => {
  const noop = () => {};
  console.log = noop;
  console.group = noop;
  console.groupCollapsed = noop;
  console.groupEnd = noop;
});

const ids = Object.keys(ASSIGNED_CHAR_BUFFS);

/** 和页面一样：解包的藏品表、道具表 → `getRelicsData` → `getRelicWrappers` */
const source = Object.fromEntries(
  ids.map((id) => [id, { ...fixture.relics[id as keyof typeof fixture.relics], type: "RELIC", pinyin: "x", rarity: "RARE" }]),
);
const data = getRelicsData(
  { rogue_6: source as unknown as Record<string, RelicData> } as never,
  { rogue_6: source as unknown as Record<string, ItemData> } as never,
  "rogue_6",
);
const wrappers = getRelicWrappers(data);
const relicOf = (id: string, layer?: number) =>
  ({ ...data[id], ...wrappers[id], ...(layer === undefined ? {} : { layer }) }) as RelicDataExt & RelicWrapper;

const char = (profession: string, name = "测试干员") =>
  ({ name, profession, subProfessionId: "x", position: "RANGED" }) as unknown as CharData;
const enemyData = {
  id: "enemy_generic",
  levelType: { m_value: "NORMAL" },
  enemyTags: { m_value: [] },
} as unknown as EnemyData;

/** 走真实管线，返回这件藏品写进各乘区的值（不含基数） */
function contributions(id: string, charData: CharData, layer?: number) {
  const relic = relicOf(id, layer);
  const context = CalculatorHelper.analyzeRelics({ charData, enemyData, relics: [relic] });
  const out: Record<string, number> = {};
  for (const [zone, slots] of Object.entries(context)) {
    if (Array.isArray(slots)) continue;
    for (const [key, node] of Object.entries(slots as Record<string, { children: { tooltip: string; calculate(): number }[] }>))
      for (const child of node.children)
        if (child.tooltip === relic.name) out[`${zone}.${key}`] = Math.round(child.calculate() * 1e6) / 1e6;
  }
  return out;
}

const PROFESSIONS = ["WARRIOR", "SNIPER", "TANK", "MEDIC", "SUPPORT", "CASTER", "SPECIAL", "PIONEER"];
const ATK = "in_game_buff_mul.atk";
const ASPD = "relic_rune_add.attack_speed";

describe("按给了当前这名干员算", () => {
  test("不限职业的四件：谁都吃得到", () => {
    for (const profession of PROFESSIONS) {
      expect(contributions("rogue_6_relic_assign_9", char(profession))).toEqual({ [ASPD]: 50 }); // 疗养礼品卡
      expect(contributions("rogue_6_relic_assign_10", char(profession))).toEqual({ [ATK]: 1, [ASPD]: 50 }); // 指中狼
      expect(contributions("rogue_6_relic_assign_11", char(profession))).toEqual({ [ATK]: 0.5 }); // “老妈的鼓励”
      expect(contributions("rogue_6_relic_assign_12", char(profession))).toEqual({ "relic_rune_mul.atk": 1.2, [ASPD]: -50 }); // 发泡胶
    }
  });

  test("限职业的三件：别的职业吃不到，迷迭香也不算术师", () => {
    const limited: Array<[string, string, Record<string, number>]> = [
      ["rogue_6_relic_assign_1", "PIONEER", { [ATK]: 0.6 }],
      ["rogue_6_relic_assign_2", "CASTER", { "in_game_buff_add.enemy_magic_resistance": -25 }],
      [
        "rogue_6_relic_assign_8",
        "SUPPORT",
        { "in_game_buff_final_mul.enemy_def": 0.6, "in_game_buff_final_mul.enemy_magic_resistance": 0.6 },
      ],
    ];
    for (const [id, owner, expected] of limited)
      for (const profession of PROFESSIONS)
        expect(contributions(id, char(profession)), `${id} ${profession}`).toEqual(profession === owner ? expected : {});
    // 「术师的藏品迷迭香也吃」只对【术师】藏品成立，这件是进阶一名术师时给的
    expect(contributions("rogue_6_relic_assign_2", char("SNIPER", "迷迭香"))).toEqual({});
  });

  test("钝爪-新典训按层数叠，最多 6 层；断杖-新典训最多 5 层；初始都是满层", () => {
    expect([wrappers.rogue_6_relic_assign_1.hasLayer, wrappers.rogue_6_relic_assign_1.layer]).toEqual([true, 6]);
    for (const [layer, value] of [[0, undefined], [3, 0.3], [6, 0.6], [20, 0.6]])
      expect(contributions("rogue_6_relic_assign_1", char("PIONEER"), layer)[ATK] || undefined).toBe(value);
    expect([wrappers.rogue_6_relic_assign_2.hasLayer, wrappers.rogue_6_relic_assign_2.layer]).toEqual([true, 5]);
    for (const [layer, value] of [[1, -5], [5, -25], [20, -25]])
      expect(contributions("rogue_6_relic_assign_2", char("CASTER"), layer)).toEqual({
        "in_game_buff_add.enemy_magic_resistance": value,
      });
  });

  test("7 件都可选；只有指中狼整件标「未计入」", () => {
    expect(getDisabledRelicIds(ids.map((id) => relicOf(id)))).toEqual([]);
    for (const id of ids) expect(getRelicNotes(relicOf(id)), id).toEqual(id === "rogue_6_relic_assign_10" ? [""] : []);
  });

  test("指向 charBuffData 的空 buff 去掉，换成真正的效果；别的藏品原样返回", () => {
    expect(data.rogue_6_relic_assign_9.buffs.map((b) => b.key)).toEqual(["char_attribute_add"]);
    const other = { id: "rogue_1_relic_n11", buffs: [] as RelicBuff[] };
    expect(withAssignedBuffs(other)).toBe(other);
  });
});

/** 藏品说明里的职业名 → 解包里的写法 */
const PROFESSION_KEYS: Record<string, string> = {
  近卫: "warrior", 狙击: "sniper", 重装: "tank", 医疗: "medic", 辅助: "support", 术师: "caster", 特种: "special", 先锋: "pioneer",
};

const TABLE = path.join(process.env.DATA_PATH || "D:/repo/ArknightsGameData", "zh_CN/gamedata/excel/roguelike_topic_table.json");

describe.skipIf(!fs.existsSync(TABLE))("和解包对账", () => {
  test("charBuffData 的每条 buff 都抄对了，只多一条职业限制", () => {
    const { charBuffData, relics, items } = JSON.parse(fs.readFileSync(TABLE, "utf8")).details.rogue_6;
    for (const [id, assigned] of Object.entries(ASSIGNED_CHAR_BUFFS)) {
      const unpacked = charBuffData[assigned.charBuffId];
      expect(unpacked.iconId, assigned.name).toBe(id);
      expect(items[id].name).toBe(assigned.name);
      const withoutLimit = assigned.buffs.map((buff) => ({
        ...buff,
        blackboard: buff.blackboard.filter((bb) => bb.key !== "selector.profession"),
      }));
      expect(withoutLimit, assigned.name).toEqual(unpacked.buffs);
      // 说明里写着给哪个职业的，只限那个职业；没写的写全 8 个
      const limit = /进阶一个【(.+?)】/.exec(items[id].usage)?.[1];
      const expected = limit ? [PROFESSION_KEYS[limit]] : Object.values(PROFESSION_KEYS);
      for (const buff of assigned.buffs) {
        const selectors = buff.blackboard.filter((bb) => bb.key === "selector.profession");
        expect(selectors, assigned.name).toHaveLength(1);
        expect(selectors[0].valueStr!.split("|").sort(), assigned.name).toEqual([...expected].sort());
      }
      // 藏品自己带指针的，指针指的就是这一条
      const pointer = relics[id].buffs.find((b: RelicBuff) => b.key === "next_recruit_upgrade_char_buff");
      if (pointer) expect(pointer.blackboard[0].valueStr).toBe(assigned.charBuffId);
    }
  });
});
