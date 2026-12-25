/**
 * 适配层认不出哪些藏品效果。页面上只说「有一部分效果」，不写键名，要登记时从这里查，怎么登记见后端仓库的 `engine-client.md` 第 2.4 节：
 *   RELIC_COVERAGE=1 DATA_PATH=<解包仓库> corepack pnpm exec vitest run test/DamageCalculator/engine/relic-effects.report.test.ts
 * 列出每一种没有登记的键和带它的藏品、通宝，先列界面上能选的；能选的不该有剩，有就失败。
 * 同时重新生成 `data/relic-effects.json`：能选的藏品、通宝里，每一种效果取一件原文，`notice-text.test.ts` 用。
 * 常规 `pnpm test` 跳过。
 */
import fs from "node:fs";
import path from "node:path";
import { expect, test } from "vitest";
import { createCalculator, loadSample } from "./harness";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any; // 解包数据是外部 JSON

const TABLE = path.join(process.env.DATA_PATH ?? "", "zh_CN/gamedata/excel/roguelike_topic_table.json");
const RUN = process.env.RELIC_COVERAGE === "1" && fs.existsSync(TABLE);
const PROFESSIONS = ["WARRIOR", "SNIPER", "TANK", "MEDIC", "SUPPORT", "CASTER", "SPECIAL", "PIONEER"];
const OUT = path.resolve("test/DamageCalculator/data/relic-effects.json");

test.skipIf(!RUN)("没有登记的效果，按藏品列出来", { timeout: 600_000 }, async () => {
  const calculator = await createCalculator();
  const { classifyBuff, UNKNOWN_EFFECT } = await import("~/modules/Tool/DamageCalculator/engine-client/adapter/effects");
  const { withAssignedBuffs } = await import("~/modules/Tool/DamageCalculator/relics/assigned-buffs");
  const { getDisabledRelicIds } = await import("~/modules/Tool/DamageCalculator/relics/availability");
  const { wrapRelicData } = await import("~/stores/damageCalculator/calcUtils/relicUtils");
  await calculator.prepare(loadSample("银灰三技能打高普尼克"));
  const state = calculator.state() as Any;
  const { details } = JSON.parse(fs.readFileSync(TABLE, "utf8")) as Any;
  const found: Record<string, Any> = {};
  /** 键 → 带它的藏品 */
  const unknown: Record<"能选" | "选不了", Map<string, string[]>> = { 能选: new Map(), 选不了: new Map() };
  for (const topic of Object.keys(details).sort()) {
    const { relics, items } = details[topic];
    const all: Any[] = Object.keys(relics).sort().map((id) => {
      const data = withAssignedBuffs({ ...items[id], ...relics[id], id, pinyin: "x" } as Any);
      return { ...data, ...wrapRelicData(data) };
    });
    const disabled = new Set(getDisabledRelicIds(all));
    for (const relic of all) {
      const selectable = !disabled.has(relic.id) && (relic.type === "RELIC" || relic.id.includes("copper"));
      for (const buff of relic.buffs) {
        const valueStr = buff.blackboard.find((bb: Any) => bb.key === "key")?.valueStr;
        const kind = valueStr ?? `${buff.key}（${buff.blackboard.map((bb: Any) => bb.key).filter((key: string) => !/^(selector|validator)\./.test(key)).join("、")}）`;
        if (selectable && !(kind in found))
          found[kind] = { id: relic.id, name: relic.name, usage: String(relic.usage ?? "").replace(/<[^>]*>/g, ""), buff };
        // 只看认不认得，不看对不对得上职业、站位
        const open = { ...buff, blackboard: buff.blackboard.filter((bb: Any) => !/^(selector|validator)\./.test(bb.key)) };
        const charInput = { ...state.charInput, candleHolder: true, dygmnyTile: true };
        const { skill } = charInput;
        // 登记过独立黑板的，有几种自己看职业、技能类型
        const missed = PROFESSIONS.some((profession) =>
          ["INCREASE_WITH_TIME", "INCREASE_WHEN_ATTACK"].some((spType) => {
            const unit = { charData: { ...state.charData, profession }, charInput: { ...charInput, skill: { ...skill, spData: { ...skill.spData, spType } } } };
            const verdict = classifyBuff(open, relic, { ...state, ...unit, relics: [relic] });
            return verdict.kind === "unsupported" && verdict.reason === UNKNOWN_EFFECT;
          }),
        );
        if (!missed) continue;
        const names = unknown[selectable ? "能选" : "选不了"];
        names.set(kind, [...(names.get(kind) ?? []), `${relic.name}（${relic.id}）`]);
      }
    }
  }
  const text = Object.entries(unknown).map(([title, kinds]) => `== ${title}：${kinds.size} 种\n${[...kinds].map(([kind, names]) => `${kind}\n    ${[...new Set(names)].join("、")}`).join("\n")}`);
  process.stdout.write(`${text.join("\n")}\n`);
  const lines = Object.entries(found).sort(([a], [b]) => (a < b ? -1 : 1)).map(([key, value]) => ` ${JSON.stringify(key)}: ${JSON.stringify(value)}`);
  fs.writeFileSync(OUT, `{\n${lines.join(",\n")}\n}\n`);
  expect([...unknown.能选.keys()], "登记到 effects.ts：和伤害无关的进 NON_COMBAT_KEYS、IRRELEVANT_VALUE_STRS，没有算的进 UNSUPPORTED_VALUE_STRS").toEqual([]);
});
