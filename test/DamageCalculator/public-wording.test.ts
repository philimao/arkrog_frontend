/**
 * 会公开的文件里没有内部说法：扫计算器的代码和文档、它的 store、测试和夹具、仓库的 `docs/`、`scripts/`、`CONTRIBUTING.md`、`DESIGN.md`。
 * 数据文件也扫。命中时报出文件、行号和那一行，换个说法就行。
 */
import fs from "node:fs";
import path from "node:path";
import { expect, test } from "vitest";
import { findInternalWords, hashOf } from "./internal-words";

const ROOTS = [
  "app/modules/Tool/DamageCalculator",
  "app/stores/damageCalculator",
  "test/DamageCalculator",
  "test/components",
  "docs",
  "scripts",
  "CONTRIBUTING.md",
  "DESIGN.md",
];
const TEXT = /\.([mc]?[jt]sx?|md|json|jsonl|txt|css|ya?ml)$/;

const files = ROOTS.flatMap((root) =>
  fs.statSync(root).isFile() ? [root] : (fs.readdirSync(root, { recursive: true }) as string[]).map((name) => path.join(root, name)),
).filter((file) => TEXT.test(file) && fs.statSync(file).isFile());

test("会公开的文件里没有内部说法", { timeout: 60_000 }, () => {
  // 路径没有写错：每一处都扫到了文件
  for (const root of ROOTS) expect(files.some((file) => file.startsWith(path.normalize(root))), root).toBe(true);
  const hits = files.flatMap((file) => {
    const text = fs.readFileSync(file, "utf8");
    const words = findInternalWords(text);
    if (words.length === 0) return [];
    return text.split("\n").flatMap((line, i) => (words.some((word) => line.includes(word)) ? [`${file}:${i + 1} ${line.trim().slice(0, 120)}`] : []));
  });
  expect(hits).toEqual([]);
});

test("认得出来：夹在句子中间、几个连着都算；拆开的不算", () => {
  const hashes = new Set([hashOf("苹果"), hashOf("大西瓜")]);
  expect(findInternalWords("买了苹果和大西瓜。", hashes).sort()).toEqual(["大西瓜", "苹果"]);
  expect(findInternalWords("苹 果，大西 瓜", hashes)).toEqual([]);
});
