/* global process, console, fetch */
/**
 * 把本地后端下发的藏品并进适配层测试和导出脚本用的数据包（`data/engine-validation/backend-bundle.json` 的 `ext`）。
 *
 *   node test/DamageCalculator/engine/add-bundle-relics.mjs rogue_4_relic_legacy_133 [<藏品 id> …]
 *
 * 什么时候用：要导出的输入里带了一件数据包里还没有的藏品（导出脚本会报 `Cannot read properties of undefined (reading 'hasLayer')`）。
 * 只加藏品（`ext.relics`、`ext.items` 里各一条），别的不动。主题从 id 的前缀取（`rogue_4_…` 属于 `rogue_4`）。
 *
 * 规矩和 `add-bundle-operators.mjs` 一样：
 * - 只增不改。数据包里已经有的藏品和后端现在下发的逐项比；有不一样的就停下并列出来，不覆盖。
 * - 后端没有下发的 id 直接报错。
 * - `version`、`fetchedAt` 不动，它们说的是上一次整包刷新。
 *
 * 后端地址读环境变量 ENGINE_VALIDATION_API，默认 http://localhost:6174。
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const API = process.env.ENGINE_VALIDATION_API || "http://localhost:6174";
const ids = process.argv.slice(2);
if (ids.length === 0) {
  console.error("用法：node test/DamageCalculator/engine/add-bundle-relics.mjs <藏品 id> [<藏品 id> …]");
  process.exit(1);
}

const bundlePath = path.join(path.dirname(fileURLToPath(import.meta.url)), "../data/engine-validation/backend-bundle.json");
const bundle = JSON.parse(fs.readFileSync(bundlePath, "utf8"));

const res = await fetch(`${API}/gamedata/bundle-ext`);
if (!res.ok) throw new Error(`/gamedata/bundle-ext ${res.status}`);
const ext = await res.json();

const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const TABLES = ["relics", "items"];

// 先核对已有的：后端的游戏数据要是变了，在动任何东西之前就停下
const changed = [];
for (const table of TABLES)
  for (const [topic, entries] of Object.entries(bundle.ext[table]))
    for (const id of Object.keys(entries)) if (ext[table]?.[topic]?.[id] !== undefined && !same(entries[id], ext[table][topic][id])) changed.push(`${table}.${topic}.${id}`);
if (changed.length > 0) {
  console.error("数据包里已有的条目和后端现在下发的不一样，没有改动任何东西：\n  " + changed.join("\n  "));
  console.error("这说明后端的游戏数据变了：该整包刷新，见后端仓库的 `engine-client.md` 第 6.3 节。");
  process.exit(1);
}

const added = [];
for (const id of ids) {
  const topic = /^rogue_\d+/.exec(id)?.[0];
  if (!topic || !(topic in bundle.ext.relics)) throw new Error(`${id}：看不出属于哪个主题`);
  for (const table of TABLES) {
    const value = ext[table]?.[topic]?.[id];
    if (value === undefined) throw new Error(`后端没有下发 ${table}.${topic}.${id}`);
    if (id in bundle.ext[table][topic]) continue;
    bundle.ext[table][topic][id] = value;
    added.push(`${table}.${topic}.${id}`);
  }
}

if (added.length === 0) console.log("都已经在数据包里了，没有改动。");
else {
  fs.writeFileSync(bundlePath, JSON.stringify(bundle));
  console.log("加进数据包：\n  " + added.join("\n  "));
}
