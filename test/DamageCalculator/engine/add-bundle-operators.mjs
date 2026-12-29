/* global process, console, fetch */
/**
 * 把本地后端下发的干员数据并进适配层测试和导出脚本用的数据包（`data/engine-validation/backend-bundle.json` 的 `ext`）。
 *
 *   node test/DamageCalculator/engine/add-bundle-operators.mjs 维什戴尔 莱伊
 *
 * 什么时候用：见后端仓库的 `engine-client.md` 第 6.3 节。
 * 只加干员，别的不动。补关卡用 `add-bundle-level.mjs`；整包刷新目前没有脚本，要另写。
 *
 * 干员的召唤物（后端的 `token_table`）一起带上，召唤物自己的技能并进 `skill_table`。
 * 加 `--tokens` 给数据包里已有的全部干员补召唤物（数据包是在后端开始下发召唤物之前生成的时候用）。
 *
 * 规矩：
 * - 只增不改。数据包里已经有的干员、技能、模组，和后端现在下发的逐项比；有不一样的就停下并列出来，不覆盖。
 *   不一样说明后端的游戏数据变了，这时该整包刷新，而不是悄悄换掉。
 * - 干员必须是后端实际下发的（在后端的名单 `utils/gamedata/calculatorOperators.js` 里，且不是召唤物）。没下发的直接报错。
 * - `activeChars` 更新成后端现在的名单；`version`、`fetchedAt` 不动，它们说的是上一次整包刷新。
 *
 * 后端地址读环境变量 ENGINE_VALIDATION_API，默认 http://localhost:6174。
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const API = process.env.ENGINE_VALIDATION_API || "http://localhost:6174";
const args = process.argv.slice(2);
const allTokens = args.includes("--tokens");
const names = args.filter((arg) => arg !== "--tokens");
if (names.length === 0 && !allTokens) {
  console.error("用法：node test/DamageCalculator/engine/add-bundle-operators.mjs [--tokens] <干员名> [<干员名> …]");
  process.exit(1);
}

const bundlePath = path.join(path.dirname(fileURLToPath(import.meta.url)), "../data/engine-validation/backend-bundle.json");
const bundle = JSON.parse(fs.readFileSync(bundlePath, "utf8"));

const res = await fetch(`${API}/gamedata/bundle-ext`);
if (!res.ok) throw new Error(`/gamedata/bundle-ext ${res.status}`);
const ext = await res.json();

/** 和计算无关、每个版本都可能变或新增的字段，比较时不看：图鉴排序，80.x 新增的两项，模组的背景故事（数据包里不留） */
const UNRELATED = new Set(["sortIndex", "blockVolume", "isolateImmune", "uniEquipDesc"]);
const text = (value) => JSON.stringify(value, (key, v) => (UNRELATED.has(key) ? undefined : v));
const same = (a, b) => text(a) === text(b);
const changed = [];
const added = { character_table: [], skill_table: [], uniequip_table: [], token_table: [] };
bundle.ext.token_table ??= {};
/** 已有的必须和后端一致；没有的加进去 */
const put = (table, id, value) => {
  if (value === undefined) throw new Error(`后端没有下发 ${table}.${id}`);
  if (id in bundle.ext[table]) {
    if (!same(bundle.ext[table][id], value)) changed.push(`${table}.${id}`);
    return;
  }
  bundle.ext[table][id] = value;
  added[table].push(id);
};

// 先核对已有的：后端的游戏数据要是变了，在动任何东西之前就停下
for (const table of ["character_table", "skill_table", "uniequip_table", "token_table"])
  for (const id of Object.keys(bundle.ext[table])) if (ext[table] && id in ext[table] && !same(bundle.ext[table][id], ext[table][id])) changed.push(`${table}.${id}`);
if (changed.length > 0) {
  console.error("数据包里已有的条目和后端现在下发的不一样，没有改动任何东西：\n  " + [...new Set(changed)].join("\n  "));
  process.exit(1);
}

/** 一名干员用得到的召唤物，和后端 `cutCharacterRawBundle` 同一个办法认 */
const tokenIdsOf = (char) => [...new Set([...Object.keys(char.displayTokenDict ?? {}), ...(char.tokenKey ? [char.tokenKey] : []), ...char.skills.flatMap((s) => (s.overrideTokenKey ? [s.overrideTokenKey] : []))])];
const putTokens = (char) => {
  if (!ext.token_table) throw new Error("后端没有下发 token_table：后端要在提交 19c58a1（数据包下发召唤物）之后");
  for (const tokenId of tokenIdsOf(char)) {
    const token = ext.token_table[tokenId];
    // 解包里干员登记了、但表里没有的召唤物号（凛御银灰的 token_10057_svash2_eagle），后端也不下发
    if (!token) continue;
    put("token_table", tokenId, token);
    for (const { skillId } of token.skills ?? []) if (skillId && ext.skill_table[skillId]) put("skill_table", skillId, ext.skill_table[skillId]);
  }
};

if (allTokens) for (const char of Object.values(bundle.ext.character_table)) putTokens(char);

for (const name of names) {
  // 同名的装置（Mon3tr 有一个同名的 trap）不算
  const chars = Object.entries(ext.character_table).filter(([id, c]) => id.startsWith("char_") && c.name === name);
  if (chars.length !== 1) throw new Error(`后端下发的干员里叫「${name}」的有 ${chars.length} 个。没有的话先把它加进后端的名单 utils/gamedata/calculatorOperators.js 并重启后端`);
  const [[id, char]] = chars;
  put("character_table", id, char);
  for (const { skillId } of char.skills) if (skillId) put("skill_table", skillId, ext.skill_table[skillId]);
  // 和整包刷新同一个办法认模组：模组号以干员的英文代号结尾
  const suffix = char.potentialItemId?.split("_").pop();
  if (suffix) for (const [equipId, equip] of Object.entries(ext.uniequip_table)) if (equipId.endsWith(suffix)) put("uniequip_table", equipId, equip);
  putTokens(char);
}
if (changed.length > 0) throw new Error("不该到这里：" + changed.join("、"));

bundle.activeChars = Object.values(ext.character_table).map((c) => c.name);
// 模组的背景故事很长，计算用不到
for (const equip of Object.values(bundle.ext.uniequip_table)) delete equip.uniEquipDesc;
fs.writeFileSync(bundlePath, JSON.stringify(bundle), "utf8");
for (const [table, ids] of Object.entries(added)) console.log(`${table} 新增 ${ids.length}：${ids.join("、") || "无"}`);
console.log(`后端现在下发 ${bundle.activeChars.length} 个：${bundle.activeChars.join("|")}`);
