/**
 * 藏品/通宝 计算覆盖分析（非回归测试，模块 10 自动验证流程的雏形）：
 * 跑真实 applyAnyRelics，输出每个藏品/通宝在各乘区的实际 buff 量，判定哪些「契合当前计算器」
 * （能算出非零乘区值）哪些不能。结果写入 reports/coverage-<topic>.json（已 gitignore，数据版本相关）。
 *
 * 随后把「算不出」的与人工分诊登记表 data/relic-triage.json 对账（查漏），通过后生成给人看的 reports/relic-triage.md。
 * 失败的几种情况和补登记的步骤见 app/modules/Tool/DamageCalculator/docs/14-relic-triage.md。
 *
 * 依赖上游解包仓库：从环境变量 DATA_PATH 读取 ArknightsGameData 根目录（与后端 update-data 同一约定）。
 * 仅在显式 opt-in（RELIC_COVERAGE=1）且数据存在时运行——常规 `pnpm test` 始终跳过，不污染回归套件。
 *   RELIC_COVERAGE=1 DATA_PATH=<解包仓库> corepack pnpm exec vitest run test/DamageCalculator/relic-coverage.report.test.ts --pool=threads
 * 注意：必须用 --pool=threads（默认 forks 池会因 debugRelic 日志/IPC 崩溃）。
 */
import fs from "node:fs";
import path from "node:path";
import { test, expect } from "vitest";
import { applyAnyRelics } from "~/modules/Tool/DamageCalculator/calculator/debug/print-relics-info";
import type { ExpressionGroupNode } from "~/modules/Tool/DamageCalculator/calculator/ast";
import { classifyBuff } from "~/modules/Tool/DamageCalculator/engine-client/adapter/effects";
import { withAssignedBuffs } from "~/modules/Tool/DamageCalculator/relics/assigned-buffs";
import triage from "./data/relic-triage.json";
import shouldCompute from "./data/relic-should-compute.json";

const DATA_PATH = process.env.DATA_PATH || "D:/repo/ArknightsGameData";
const TABLE = path.join(DATA_PATH, "zh_CN/gamedata/excel/roguelike_topic_table.json");
const RUN = process.env.RELIC_COVERAGE === "1" && fs.existsSync(TABLE);

// 技力相关键（用户要求本轮排除）
const SP_KEYS = new Set(["sp", "sp_recovery_per_sec"]);
const SP_VALUESTR = /modify_sp|hit_to_add_sp|sp_recover|chargeSP|sp_recovery_up/i;
function isSpOnly(relic: any): boolean {
  const buffs = relic.buffs || [];
  let sawSp = false;
  for (const b of buffs) {
    for (const x of b.blackboard || []) {
      if (SP_KEYS.has(x.key) || (x.valueStr && SP_VALUESTR.test(x.valueStr))) sawSp = true;
    }
  }
  // 仅当含 sp 且不含其它战斗数值键时算“纯技力”
  const COMBAT = new Set(["atk", "max_hp", "def", "attack_speed", "magic_resistance", "atk_scale", "damage_scale", "damage_resistance", "evade_physical", "evade_magical", "multiplier@atk", "multiplier@def", "multiplier@max_hp", "enemy_atk", "enemy_def", "enemy_max_hp"]);
  const hasOtherCombat = buffs.some((b: any) => (b.blackboard || []).some((x: any) => COMBAT.has(x.key)));
  return sawSp && !hasOtherCombat;
}

/** 收集某藏品在 context 各乘区里以 tooltip=relic.name 留下的非零贡献 */
function contributionsOf(context: any, name: string): Array<{ zone: string; key: string; value: number }> {
  const out: Array<{ zone: string; key: string; value: number }> = [];
  for (const [zone, zoneVal] of Object.entries(context)) {
    if (Array.isArray(zoneVal)) continue; // invalidRelics
    if (!zoneVal || typeof zoneVal !== "object") continue;
    for (const [key, node] of Object.entries(zoneVal as Record<string, ExpressionGroupNode>)) {
      if (!node || typeof (node as any).children === "undefined") continue;
      for (const child of (node as any).children) {
        if (child.tooltip === name) {
          const v = child.calculate();
          if (v) out.push({ zone, key, value: v });
        }
      }
    }
  }
  return out;
}

interface TriageEntry {
  name: string;
  category: string;
  topics: string[];
  ids: string[];
  /** 为什么归这一类 */
  reason: string;
  /** 技力类：公式路径现在怎么处理 */
  formula?: string;
}
interface ProbeItem {
  id: string;
  name: string;
  usage: string;
  buffs: any[];
  contributions: Array<{ zone: string; key: string; value: number }>;
}

const entries = triage.entries as TriageEntry[];
const cell = (text: string) => text.replace(/\|/g, "\\|").replace(/\n/g, " ");
const row = (cells: Array<string | number>) => `| ${cells.map((c) => cell(String(c))).join(" | ")} |`;
const table = (head: string[], rows: Array<Array<string | number>>) =>
  [row(head), row(head.map(() => "---")), ...rows.map(row)].join("\n");

/** 逐帧引擎现在收不收这件藏品的效果：直接问引擎的分类函数。选择器按「有一名干员匹配」取最靠前的结论 */
function engineVerdict(item: ProbeItem): string {
  const professions = ["WARRIOR", "SNIPER", "TANK", "MEDIC", "SUPPORT", "CASTER", "SPECIAL", "PIONEER"];
  const subs = item.buffs.flatMap((b) =>
    b.blackboard
      .filter((x: any) => x.key === "selector.sub_profession")
      .flatMap((x: any) => String(x.valueStr).split("|")),
  );
  const rank = { use: 0, unsupported: 1, ignored: 2, skip: 3 } as const;
  const label = { use: "收", unsupported: "不收，面板列进「未支持」", ignored: "不收，按不影响输出忽略", skip: "不收，面板也不提示" };
  let best: keyof typeof rank = "skip";
  for (const buff of item.buffs)
    for (const profession of professions)
      for (const position of ["MELEE", "RANGED"])
        for (const subProfessionId of ["", ...subs]) {
          const { kind } = classifyBuff(buff, { ...item, layer: 1 } as any, {
            charData: { name: "x", profession, position, subProfessionId },
            charInput: { skill: { spData: { spType: "INCREASE_WITH_TIME" } } },
            enemyData: { id: "enemy_x", enemyTags: { m_value: [] }, levelType: { m_value: "NORMAL" } },
            stageData: { id: "" },
            relics: [],
          } as any);
          if (rank[kind] < rank[best]) best = kind;
        }
  return label[best];
}

/**
 * 探针结果与登记表、「该算而没算」清单对账。返回所有对不上的地方，空数组表示全部对上。
 * 按 id 对，不按名字：同名藏品在不同主题里效果可以不同，同一主题里也有同名不同效果的通宝。
 */
function auditTriage(probed: Map<string, ProbeItem>): string[] {
  const problems: string[] = [];
  const show = (id: string) => `${probed.get(id)?.name ?? "?"}（${id}）`;
  const report = (title: string, lines: string[]) => {
    if (lines.length) problems.push(`${title}（${lines.length} 件）：\n    ${lines.join("\n    ")}`);
  };

  const registered = new Map<string, TriageEntry>();
  const duplicated: string[] = [];
  const malformed: string[] = [];
  const known = new Set(triage.categories.map((c) => c.id));
  for (const entry of entries) {
    if (!known.has(entry.category)) malformed.push(`${entry.name}：没有「${entry.category}」这个类别`);
    if (!entry.reason.trim()) malformed.push(`${entry.name}：没写理由`);
    if ([...new Set(entry.ids.map((id) => id.slice(0, 7)))].sort().join() !== [...entry.topics].sort().join())
      malformed.push(`${entry.name}：topics 与 ids 不一致`);
    for (const id of entry.ids) {
      if (registered.has(id)) duplicated.push(`${entry.name}（${id}）`);
      registered.set(id, entry);
      if (probed.has(id) && probed.get(id)!.name !== entry.name)
        malformed.push(`${entry.name}（${id}）：解包里的名字是「${probed.get(id)!.name}」`);
    }
  }
  const noFit = [...probed.values()].filter((item) => !item.contributions.length);

  report("① 算不出值、又没有登记", noFit.filter((item) => !registered.has(item.id)).map((item) => `${show(item.id)}：${item.usage}`));
  report(
    "② 登记过期：现在已经算得出值",
    [...registered.keys()].filter((id) => probed.get(id)?.contributions.length).map(show),
  );
  report(
    "② 登记过期：解包里没有这件",
    [...registered].filter(([id]) => !probed.has(id)).map(([id, entry]) => `${entry.name}（${id}）`),
  );

  const inTriage = new Set(entries.filter((e) => e.category === "shouldCompute").flatMap((e) => e.ids));
  const pending = shouldCompute.pending.flatMap((e) => e.ids);
  report(
    "③ 登记为「该算而没算」，但 relic-should-compute.json 的 pending 里没有",
    [...inTriage].filter((id) => !pending.includes(id)).map(show),
  );
  report(
    "③ relic-should-compute.json 的 pending 里有，但没有登记为「该算而没算」",
    pending.filter((id) => !inTriage.has(id)).map(show),
  );
  if (pending.length !== new Set(pending).size) problems.push("③ relic-should-compute.json 的 pending 里有重复的 id");
  report(
    "③ relic-should-compute.json 的 done 与探针的值对不上",
    shouldCompute.done.flatMap((e) =>
      e.ids
        .filter((id) => {
          const got = (probed.get(id)?.contributions ?? []).map((c) => `${c.zone}.${c.key}=${c.value}`).sort();
          // after 是数组时逐个对应 zones，否则各槽位都是这个值
          const after = e.zones.map((zone, i) => `${zone}=${Array.isArray(e.after) ? e.after[i] : e.after}`);
          return got.join() !== after.sort().join();
        })
        .map(show),
    ),
  );
  report("登记表写法有误", malformed);
  report("登记表里重复登记", duplicated);
  return problems;
}

/** 生成给人看的分诊表。`perTopic` 与 coverage-<topic>.json 同口径：主题内按名字去重 */
function renderTriage(perTopic: Record<string, ProbeItem[]>): string {
  const byId = new Map(entries.flatMap((e) => e.ids.map((id) => [id, e] as const)));
  const counts = Object.entries(perTopic).map(([topic, items]) => {
    const noFit = items.filter((item) => !item.contributions.length);
    const cats = triage.categories.map((c) => noFit.filter((item) => byId.get(item.id)?.category === c.id).length);
    const line = [items.length, items.length - noFit.length, ...cats];
    // 横向加起来要等于总数
    expect(line.slice(1).reduce((a, b) => a + b, 0), topic).toBe(line[0]);
    return [topic, ...line] as [string, ...number[]];
  });
  const total = counts[0].slice(1).map((_, i) => counts.reduce((sum, line) => sum + (line[i + 1] as number), 0));

  const parts = [
    `# 藏品、通宝分诊表

> 由 \`test/DamageCalculator/relic-coverage.report.test.ts\` 生成，不要手改。类别和理由改 \`test/DamageCalculator/data/relic-triage.json\`，「该算而没算」的明细改同目录的 \`relic-should-compute.json\`。
> 各类别的含义、怎么重跑、数据更新后怎么补登记，见[分诊说明](../../../app/modules/Tool/DamageCalculator/docs/14-relic-triage.md)。

列出每一件单独套上时，公式路径算不出乘区值的藏品和通宝。「能算」只表示写进了乘区，不保证数值正确、也不保证选了干员之后一定生效。

## 计数

每行：总数 = 能算 + 后面各类之和。主题内按名字去重，同一件沿用到几个主题里会各算一次。
`,
    table(["主题", "总数", "能算", ...triage.categories.map((c) => c.label)], [...counts, ["合计", ...total]]),
    `
## 该算而没算：没有做的

${table(
  ["藏品", "主题", "说明原文", "黑板", "为什么该算", "打算写进", "取值", "卡在哪"],
  shouldCompute.pending.map((e) => [
    e.name,
    [...new Set(e.ids.map((id) => id.slice(6, 7)))].join("、"),
    e.usage,
    e.blackboard.join("；"),
    e.why,
    e.zone,
    e.value,
    e.blockedBy,
  ]),
)}

## 该算而没算：分诊时补上的

${table(
  ["藏品", "主题", "说明原文", "写进", "改之前", "改之后", "同型的已有写法"],
  shouldCompute.done.map((e) => [
    e.name,
    [...new Set(e.ids.map((id) => id.slice(6, 7)))].join("、"),
    e.usage,
    e.zones.join("、"),
    e.before,
    Array.isArray(e.after) ? e.after.join("、") : e.after,
    e.sameAs,
  ]),
)}`,
  ];
  for (const [topic, items] of Object.entries(perTopic)) {
    parts.push(`\n## ${topic}`);
    for (const c of triage.categories) {
      const list = items.filter((item) => !item.contributions.length && byId.get(item.id)?.category === c.id);
      if (!list.length) continue;
      const isSp = c.id === "skillPoint";
      parts.push(
        `\n### ${topic} · ${c.label}（${list.length}）\n`,
        table(
          ["藏品", "说明原文", "类别", "理由", ...(isSp ? ["公式路径", "逐帧引擎"] : [])],
          list.map((item) => {
            const entry = byId.get(item.id)!;
            return [item.name, item.usage, c.label, entry.reason, ...(isSp ? [entry.formula ?? "", engineVerdict(item)] : [])];
          }),
        ),
      );
    }
  }
  return parts.join("\n") + "\n";
}

test.skipIf(!RUN)("relic & copper coverage scan", () => {
  // 压制 debugRelic 的海量 console 输出（否则冲爆 vitest IPC 通道）
  const noop = () => {};
  console.log = noop;
  console.info = noop;
  console.warn = noop;
  console.group = noop;
  console.groupCollapsed = noop;
  console.groupEnd = noop;
  console.table = noop;

  const table = JSON.parse(fs.readFileSync(TABLE, "utf8"));
  const reportDir = path.resolve("test/DamageCalculator/reports");
  fs.mkdirSync(reportDir, { recursive: true });
  const summary: any[] = [];
  /** 对账用：每个 id 都跑，不按名字去重 */
  const probed = new Map<string, ProbeItem>();
  const perTopic: Record<string, ProbeItem[]> = {};

  for (const tp of Object.keys(table.details)) {
    const relics = table.details[tp].relics || {};
    const items = table.details[tp].items || {};
    const list: any[] = [];
    for (const [id, it] of Object.entries<any>(items)) {
      if (it.type === "RELIC" && relics[id]) {
        // 和页面的 getRelicsData 一样，把「给了当前这名干员」的效果并进来
        list.push({ ...withAssignedBuffs({ ...it, ...relics[id] }), _kind: "relic", layer: 1 });
      }
    }
    for (const r of Object.values<any>(relics)) {
      if (r.id.includes("copper")) list.push({ ...(items[r.id] || {}), ...r, _kind: "copper", layer: 1 });
    }

    const fits: any[] = [];
    const noFit: any[] = [];
    const seen = new Set<string>();
    perTopic[tp] = [];
    for (const r of list) {
      let contribs: Array<{ zone: string; key: string; value: number }> = [];
      try {
        const ctx = applyAnyRelics([r] as any);
        contribs = contributionsOf(ctx, r.name);
      } catch {
        /* 个别藏品 apply 抛错（缺字段），按不契合处理 */
      }
      const item: ProbeItem = {
        id: r.id,
        name: r.name,
        usage: (r.usage || "").replace(/<[^>]*>/g, "").replace(/\\n/g, " ").trim(),
        buffs: r.buffs,
        contributions: contribs,
      };
      probed.set(r.id, item);
      if (seen.has(r.name)) continue;
      seen.add(r.name);
      perTopic[tp].push(item);
      const rec = {
        id: r.id, name: r.name, kind: r._kind,
        usage: (r.usage || "").replace(/\\n/g, " ").slice(0, 80),
        contributions: contribs,
        spOnly: isSpOnly(r),
      };
      (contribs.length ? fits : noFit).push(rec);
    }
    // 候选 = 不契合 且 非纯技力 且 有 buffs
    const candidates = noFit.filter((r) => !r.spOnly);
    summary.push({ topic: tp, total: seen.size, fits: fits.length, noFit: noFit.length, candidatesNonSp: candidates.length });
    fs.writeFileSync(path.join(reportDir, `coverage-${tp}.json`), JSON.stringify({ fits, noFit, candidates }, null, 2), "utf8");
  }

  fs.writeFileSync(path.join(reportDir, "coverage-summary.json"), JSON.stringify(summary, null, 2), "utf8");
  // 打印摘要
  // eslint-disable-next-line no-console
  console.log("COVERAGE_SUMMARY", JSON.stringify(summary));
  expect(summary.length).toBeGreaterThan(0);

  const problems = auditTriage(probed);
  if (problems.length)
    throw new Error(
      `藏品分诊登记表对不上（数据：${DATA_PATH}）。处理办法见模块文档 14-relic-triage.md。\n\n${problems.join("\n\n")}`,
    );
  // 对账没过就不重写，避免把缺项的表提交进来
  fs.writeFileSync(path.join(reportDir, "relic-triage.md"), renderTriage(perTopic), "utf8");
});
