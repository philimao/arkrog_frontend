/**
 * 重新生成 `data/panel-effects.json`：解包里会改动面板任何一项的效果，每一种取一件原文。
 * `panel-effects.test.ts` 拿它核对「上不上面板」的两张表有没有漏（`relics/on-panel.ts`）。
 *
 * 游戏更新、多了新藏品以后跑一遍，看夹具多了哪些键：
 *   RELIC_COVERAGE=1 DATA_PATH=<解包仓库> corepack pnpm exec vitest run test/DamageCalculator/engine/panel-effects.report.test.ts
 * 常规 `pnpm test` 跳过。
 */
import fs from "node:fs";
import path from "node:path";
import { expect, test } from "vitest";
import catalogJson from "../data/engine-catalog.json";
import { createCalculator } from "./harness";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any; // 解包数据是外部 JSON

const TABLE = path.join(process.env.DATA_PATH ?? "", "zh_CN/gamedata/excel/roguelike_topic_table.json");
const RUN = process.env.RELIC_COVERAGE === "1" && fs.existsSync(TABLE);
const OUT = path.resolve("test/DamageCalculator/data/panel-effects.json");
/** 面板表的每一项：局外、局内 */
const ITEMS = [
  "max_hp", "atk", "def", "magic_resistance", "attack_speed", "base_attack_time", "respawn_time", "damage_scale",
].flatMap((item) => [`operator_out_game_${item}`, `operator_in_game_${item}`]).concat([
  "operator_out_game_cost", "operator_in_game_block_cnt", "operator_out_game_hp_recovery_per_sec", "operator_out_game_sp_recovery_per_sec",
  "operator_in_game_evade_physical", "operator_in_game_evade_magical",
]);

test.skipIf(!RUN)("会改动面板的效果，每一种取一件", { timeout: 600_000 }, async () => {
  const calculator = await createCalculator();
  const { useDamageCalculatorStore } = await import("~/stores/damageCalculatorStore");
  const { useGameDataStore } = await import("~/stores/gameDataStore");
  const { CalculatorHelper } = await import("~/modules/Tool/DamageCalculator/calculator");
  const { ExpressionUtil } = (await import("~/modules/Tool/DamageCalculator/calculator/expression-util")) as Any;
  const { withAssignedBuffs } = await import("~/modules/Tool/DamageCalculator/relics/assigned-buffs");
  const { wrapRelicData } = await import("~/stores/damageCalculator/calcUtils/relicUtils");
  const { details } = JSON.parse(fs.readFileSync(TABLE, "utf8")) as Any;
  const { skill_table, uniequip_table } = useGameDataStore.getState() as Any;
  const store = () => useDamageCalculatorStore.getState() as Any;
  await calculator.prepare({
    operator: { id: "char_172_svrash", name: "银灰", phase: 2, level: 90, skillId: "skchr_svrash_3", skillLevel: 10, potential: 5, module: null, blocking: false },
    stage: { topic: "rogue_4", id: "ro4_n_4_6" }, enemy: { id: "enemy_2002_bearmi", level: 1 }, relics: [], difficulty: null,
  });
  const operators = (catalogJson as Any).operators.map(({ name }: Any) => {
    store().setActiveCharName(name, skill_table, uniequip_table);
    const { charData, charInput, enemyData, stageData } = calculator.state();
    const unit = { charData, enemyData, stageData, charInput: { ...charInput, candleHolder: true, dygmnyTile: true } };
    const values = (relics: Any[], allRelics: Any[]) => {
      const context = CalculatorHelper.analyzeRelics({ ...unit, relics, allRelics });
      return JSON.stringify(ITEMS.map((item) => ExpressionUtil[item]({ charInput: unit.charInput, context }).calculate()));
    };
    return { values, plain: values([], []) };
  });
  const found: Record<string, Any> = {};
  for (const topic of Object.keys(details).sort())
    for (const id of Object.keys(details[topic].relics).sort()) {
      const { relics, items } = details[topic];
      const data = withAssignedBuffs({ ...items[id], ...relics[id], id, pinyin: "x" });
      const relic = { ...data, ...wrapRelicData(data) };
      for (const buff of relic.buffs) {
        const key = buff.blackboard.find((bb: Any) => bb.key === "key")?.valueStr ?? buff.key;
        if (key in found || !operators.some(({ values, plain }: Any) => values([{ ...relic, buffs: [buff] }], [relic]) !== plain)) continue;
        found[key] = { id, name: relic.name, usage: String(relic.usage ?? "").replace(/<[^>]*>/g, ""), hasLayer: relic.hasLayer, buff };
      }
    }
  expect(Object.keys(found).length).toBeGreaterThan(80);
  fs.writeFileSync(OUT, JSON.stringify(Object.fromEntries(Object.entries(found).sort(([a], [b]) => (a < b ? -1 : 1))), null, 1) + "\n");
});
