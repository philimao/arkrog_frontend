#!/usr/bin/env node
/**
 * gen-topic-fixtures.mjs — 从解包的肉鸽主题表生成伤害计算器的主题测试夹具。
 *
 * 放在 test/ 下而不是 scripts/ 下：仓库的 .gitignore 忽略了 scripts/*（只放行文档生成器）。
 *
 * 用法：
 *   node test/DamageCalculator/gen-topic-fixtures.mjs <gamedata 根目录> [数据版本说明]
 *   例：node test/DamageCalculator/gen-topic-fixtures.mjs D:/repo/ArknightsGameData/zh_CN/gamedata "80.2.0（c9e02612f）"
 *
 * <gamedata 根目录> 是含 excel/roguelike_topic_table.json 的目录，必须是
 * Kengxxiao/ArknightsGameData 的编码（字符串枚举）；数字枚举编码的解包仓会被拒绝。
 *
 * 产物（都在本目录的 data/ 下）：
 *   topic-unpacked.json     各主题的难度词条原文、逐层增幅文案、局外成长节点合计
 *   topic-navigation.json   各主题的区域与关卡清单（只留导航用到的字段）
 *
 * 游戏数据更新后重跑本脚本再跑 `pnpm test`：
 *   topic-difficulty.test.ts 会指出配置（topics/<主题>.ts）与新数据不一致的地方，
 *   topic-navigation.test.ts 会指出没有被任何分区收录的新关卡。
 *
 * 约束：纯 Node（>=20）、零依赖、输出确定性（不写时间戳）。
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const [, , gamedataRoot, versionNote = "未注明"] = process.argv;
if (!gamedataRoot) {
  console.error("用法：node test/DamageCalculator/gen-topic-fixtures.mjs <gamedata 根目录> [数据版本说明]");
  process.exit(1);
}

const tablePath = path.join(gamedataRoot, "excel", "roguelike_topic_table.json");
const table = JSON.parse(fs.readFileSync(tablePath, "utf8"));
const outDir = path.join(path.dirname(fileURLToPath(import.meta.url)), "data");

const sampleDifficulty = Object.values(table.details)[0].difficulties[0];
if (typeof sampleDifficulty.modeDifficulty !== "string") {
  console.error(
    "这份解包数据的枚举是数字编码（modeDifficulty 不是字符串），不是 ArknightsGameData 的格式，拒绝生成。",
  );
  process.exit(1);
}

/** 局外成长：按「内容更新批次」汇总我方攻击 / 防御 / 生命的百分比加成 */
function summarizeDevelopments(topic) {
  const custom = table.customizeData[topic];
  const root = custom.commonDevelopment ?? custom;
  const sums = {};
  for (const node of Object.values(root.developments ?? {})) {
    for (const info of node.buffDisplayInfo ?? []) {
      const key = { display_bat_attack: "atk", display_bat_def: "def", display_bat_max_hp: "max_hp" }[info.displayType];
      if (!key) continue;
      const batch = node.enrollId ?? "base";
      sums[batch] ??= { atk: 0, def: 0, max_hp: 0 };
      sums[batch][key] += Number(info.displayNum);
    }
  }
  // 随难度自动生效的成长节点（rogue_3 起）：门槛与文案
  const gates = root.developmentsDifficultyNodeInfos ?? {};
  const difficultyNodes = Object.values(gates)
    .map((gate) => ({
      id: gate.buffId,
      enableGrade: gate.enableGrade,
      name: root.developments[gate.buffId]?.buffName ?? null,
      rawDesc: root.developments[gate.buffId]?.rawDesc ?? null,
    }))
    .sort((a, b) => a.enableGrade - b.enableGrade);
  return { sums, difficultyNodes };
}

const unpacked = {
  _source: `test/DamageCalculator/gen-topic-fixtures.mjs 生成，勿手改。数据版本：${versionNote}`,
  topics: {},
};
const navigation = {
  _source: `test/DamageCalculator/gen-topic-fixtures.mjs 生成，勿手改。数据版本：${versionNote}`,
  zones: {},
  stages: {},
};

/**
 * 区域去重：后端（arkrog_backend/utils/gamedata/buildGameData.js）按 description 去重，
 * 描述出现过的区域不再下发——rogue_3 的三百多个深埋迷境、各主题的传送门变体因此只留第一个。
 * 前端「id 第二段含数字的是常规层」这条规则依赖这个去重，所以夹具必须用同样的规则生成。
 */
const seenZoneDescriptions = new Set();

// 与后端一致：按主题表 topics 的顺序遍历
for (const topic of Object.keys(table.topics)) {
  const detail = table.details[topic];
  unpacked.topics[topic] = {
    name: table.topics[topic].name,
    // 只取常规模式；rogue_1/2 另有简单档（EASY），其加成就是藏品「静音小队」
    difficulties: detail.difficulties
      .filter((item) => item.modeDifficulty === "NORMAL")
      .sort((a, b) => a.grade - b.grade)
      .map((item) => ({ grade: item.grade, name: item.name, ruleDesc: item.ruleDesc, addDesc: item.addDesc })),
    developments: summarizeDevelopments(topic),
  };
  navigation.zones[topic] = {};
  for (const [zoneId, zone] of Object.entries(detail.zones)) {
    if (seenZoneDescriptions.has(zone.description)) continue;
    seenZoneDescriptions.add(zone.description);
    navigation.zones[topic][zoneId] = { id: zone.id, name: zone.name };
  }
  navigation.stages[topic] = Object.fromEntries(
    Object.values(detail.stages).map((stage) => [
      stage.id,
      { id: stage.id, name: stage.name, isBoss: stage.isBoss, isElite: stage.isElite },
    ]),
  );
}

/** 一条记录一行，便于 diff */
function writeJson(file, data, linePattern) {
  const text = JSON.stringify(data).replace(linePattern, "\n$1") + "\n";
  fs.writeFileSync(path.join(outDir, file), text);
  console.log(`[gen-topic-fixtures] ${file}  ${text.length} 字符`);
}
writeJson("topic-unpacked.json", unpacked, /(\{"grade":|"rogue_\d+":\{"name"|"developments":)/g);
writeJson("topic-navigation.json", navigation, /("(?:ro\d+|zone)_[a-z0-9_]+":\{)/g);
