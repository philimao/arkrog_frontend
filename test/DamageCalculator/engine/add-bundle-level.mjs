/* global process, console, fetch */
/**
 * 给适配层测试和导出脚本用的关卡夹具（`data/engine-validation/backend-levels.json`）补一关。
 *
 *   node test/DamageCalculator/engine/add-bundle-level.mjs 'obt&&roguelike&&ro4&&levelreplacers&&level_rogue4_t-4_r1'
 *
 * 导出输入时报「夹具里没有 /gamedata/level/…」，把后面那段抄过来就行。从本地后端取，只留词条和敌人；已经有的不动。
 * 后端地址读环境变量 ENGINE_VALIDATION_API，默认 http://localhost:6174。
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const API = process.env.ENGINE_VALIDATION_API || "http://localhost:6174";
const ids = process.argv.slice(2).map((id) => id.replace(/^\/gamedata\/level\//, ""));
if (ids.length === 0) {
  console.error("用法：node test/DamageCalculator/engine/add-bundle-level.mjs <关卡 id> …");
  process.exit(1);
}
const file = path.join(path.dirname(fileURLToPath(import.meta.url)), "../data/engine-validation/backend-levels.json");
const levels = JSON.parse(fs.readFileSync(file, "utf8"));
/** 夹具里每一关留哪几项，和已有的一样 */
const keep = Object.keys(Object.values(levels)[0]);
for (const id of ids) {
  const key = `/gamedata/level/${id}`;
  if (key in levels) {
    console.log(`${id}：已经有了`);
    continue;
  }
  const res = await fetch(`${API}/gamedata/level/${encodeURIComponent(id)}`);
  if (!res.ok) throw new Error(`${id}：后端回 ${res.status}`);
  const level = await res.json();
  levels[key] = Object.fromEntries(keep.filter((name) => name in level).map((name) => [name, level[name]]));
  console.log(`${id}：加进去了，${keep.join("、")}`);
}
fs.writeFileSync(file, JSON.stringify(levels));
