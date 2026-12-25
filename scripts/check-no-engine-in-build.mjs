/* global process, console */
/**
 * 检查构建产物里有没有混进逐帧引擎的代码。引擎只放在后端，不能随前端发布。
 *
 * 用法：先 `pnpm build`，再 `node scripts/check-no-engine-in-build.mjs [构建输出目录，默认 build]`
 * 退出码：0 没有命中；1 有命中；2 没法检查（目录不存在，或者里面没有脚本文件）
 */
import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";

/**
 * 只是哨兵，不是规则：挑了几个只在引擎源码里出现的标识符，用来认出「引擎被打包进来了」。
 * 没有命中不等于证明了产物里没有别的不该公开的内容。什么时候要更新，见后端仓库的 `engine-client.md` 第 7 节。
 * 只存哈希，按长度分组。标识符里只有字母、数字、下划线，所以从产物里逐个取出由这些字符连成的片段，再在每个片段里
 * 按长度逐位截取来比，和直接在全文里找子串一样准（夹在更长的名字里、`.map` 里跟在 `\n` 后面的都找得到）。
 * 加一个：`node -p "crypto.createHash('sha256').update('标识符').digest('hex').slice(0, 16)"`
 */
const SENTINELS = new Map([
  [13, ["672184b0ff174f5e", "124f119da06eaab1"]],
  [14, ["a30e8289c2e862c8"]],
  [15, ["cb0bd6ef17bc5c87", "746a626a3834784e"]],
]);

const dir = process.argv[2] ?? "build";
if (!fs.existsSync(dir)) {
  console.error(`目录不存在：${path.resolve(dir)}。先跑 pnpm build`);
  process.exit(2);
}

const files = fs
  .readdirSync(dir, { recursive: true, withFileTypes: true })
  .filter((entry) => entry.isFile() && /\.([mc]?js|map)$/.test(entry.name))
  .map((entry) => path.join(entry.parentPath ?? entry.path, entry.name));
const maps = files.filter((file) => file.endsWith(".map"));
if (files.length === maps.length) {
  console.error(`${path.resolve(dir)} 里没有 .js 文件，不像构建输出`);
  process.exit(2);
}

/** 看过的片段：同样的名字在各个文件里反复出现，只算一次 */
const seen = new Map();
function sentinelsIn(token) {
  let found = seen.get(token);
  if (found) return found;
  found = [];
  for (const [length, hashes] of SENTINELS)
    for (let i = 0; i + length <= token.length; i++) {
      const part = token.slice(i, i + length);
      if (hashes.includes(createHash("sha256").update(part).digest("hex").slice(0, 16))) found.push(part);
    }
  seen.set(token, found);
  return found;
}
const shortest = Math.min(...SENTINELS.keys());

let hits = 0;
for (const file of files) {
  const text = fs.readFileSync(file, "utf8");
  const tokens = new Set(text.match(/\w+/g)?.filter((token) => token.length >= shortest));
  const found = [...new Set([...tokens].flatMap(sentinelsIn))];
  if (found.length === 0) continue;
  hits++;
  console.error(`命中 ${file}：${found.join("、")}`);
}

console.log(`查了 ${files.length - maps.length} 个脚本、${maps.length} 个 .map，${hits} 个文件命中`);
// 压缩会改掉大部分标识符，.map 里才有原名；没有 .map 时这个检查弱得多
if (maps.length === 0) console.warn("注意：没有 .map 文件，压缩后的脚本里多数标识符已经改名，没有命中的说服力有限");
process.exit(hits ? 1 : 0);
