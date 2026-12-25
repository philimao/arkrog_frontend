/**
 * 不该出现在公开文件里的内部说法。这里只存哈希：把词写明了，等于自己先公开一遍。
 * 加一个词：`node -p "crypto.createHash('sha256').update('那个词').digest('hex').slice(0, 16)"`，只支持 2～4 个汉字的词。
 */
import { createHash } from "node:crypto";

const HASHES = new Set([
  "c1f1b497d395ad96",
  "89c1dfc07b4af6d6",
  "f3dd2e2e9c6f8529",
  "08df83ef4f24e7c3",
  "d2f912957f4e937f",
  "51de4b822dda083c",
]);
const LENGTHS = [2, 3, 4];

export const hashOf = (word: string): string => createHash("sha256").update(word).digest("hex").slice(0, 16);

/** 算过的片段不重复算：同样的词在各个文件里反复出现 */
const cache = new Map<string, string>();
const cachedHash = (word: string): string => {
  const known = cache.get(word) ?? hashOf(word);
  cache.set(word, known);
  return known;
};

/** 一段文字里出现了哪几个 */
export function findInternalWords(text: string, hashes: ReadonlySet<string> = HASHES): string[] {
  const parts = new Set<string>();
  for (const run of new Set(text.match(/[\u4e00-\u9fff]{2,}/g)))
    for (const length of LENGTHS) for (let i = 0; i + length <= run.length; i++) parts.add(run.slice(i, i + length));
  return [...parts].filter((part) => hashes.has(cachedHash(part)));
}
