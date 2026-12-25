/**
 * 导出引擎输入（非回归测试）：照一份请求清单逐条用真实的 store 和适配层生成引擎输入，写回清单所在的目录。
 *
 * 给后端的测试用，步骤见后端仓库的 `engine-client.md` 第 6.2 节。平时跳过，设 ENGINE_INPUTS_DIR 才跑：
 *
 *   ENGINE_INPUTS_DIR=<目录> corepack pnpm exec vitest run test/DamageCalculator/engine/export-inputs.test.ts
 *
 * 读 `<目录>/requests.jsonl`，写 `<目录>/inputs.jsonl`，都是一行一个 JSON，顺序相同：
 * - 请求 `{ key, request, extras? }`。`request` 是 `{ sample, options }`（按 `sample` 把 store 摆好），或者 `{ after: { sample, options }, build }`
 *   （先按 `after` 摆好，再用 `build` 的选项生成一份），字段的含义见 `harness.ts`；
 * - 输入 `{ key, input, extras }`。`key` 由请求的一方定，这里原样带着；请求里写了 `extras: false` 的不带 `extras`。
 *
 * 有一条生成不出来就什么都不写，把失败的逐条列出来。
 */
import fs from "node:fs";
import path from "node:path";
import { expect, test } from "vitest";
import { createCalculator, type BuildOptions, type Calculator } from "./harness";

const DIR = process.env.ENGINE_INPUTS_DIR;

type PrepareArgs = { sample: Parameters<Calculator["prepare"]>[0]; options?: Parameters<Calculator["prepare"]>[1] };
interface RequestLine {
  key: string;
  request: PrepareArgs | { after: PrepareArgs; build: BuildOptions };
  extras?: false;
}

const readLines = (file: string) => fs.readFileSync(file, "utf8").split("\n").filter((line) => line.trim());

test.skipIf(!DIR)("导出引擎输入", { timeout: 1_800_000 }, async () => {
  const requests = readLines(path.join(DIR!, "requests.jsonl")).map((line) => JSON.parse(line) as RequestLine);
  const target = path.join(DIR!, "inputs.jsonl");
  const old = new Map(fs.existsSync(target) ? readLines(target).map((line) => [JSON.parse(line).key as string, line.trim()]) : []);

  const calculator = await createCalculator();
  const lines: string[] = [];
  const failures: string[] = [];
  /** store 现在是按哪一条摆的。连着几条从同一个摆法出发的，只摆一次 */
  let placed: string | undefined;
  for (const { key, request, extras } of requests) {
    try {
      let input;
      if ("after" in request) {
        const after = JSON.stringify(request.after);
        if (placed !== after) {
          placed = undefined;
          await calculator.prepare(request.after.sample, request.after.options);
          placed = after;
        }
        input = calculator.build(request.build);
      } else {
        placed = undefined;
        input = await calculator.prepare(request.sample, request.options);
        placed = JSON.stringify(request);
      }
      lines.push(JSON.stringify({ key, input, ...(extras === false ? {} : { extras: calculator.extras() }) }));
    } catch (error) {
      failures.push(`${key}：${error instanceof Error ? error.message : String(error)}`);
    }
  }
  expect(failures, "这些请求生成不出输入，什么都没有写").toEqual([]);

  fs.writeFileSync(target, lines.map((line) => `${line}\n`).join(""));
  const keys = requests.map(({ key }) => key);
  const wanted = new Set(keys);
  const added = keys.filter((key) => !old.has(key)).length;
  const changed = keys.filter((key, i) => old.has(key) && old.get(key) !== lines[i]).length;
  const removed = [...old.keys()].filter((key) => !wanted.has(key)).length;
  process.stdout.write(`\n[导出引擎输入] ${target}：共 ${lines.length} 条，新增 ${added}，变化 ${changed}，去掉 ${removed}，其余不变\n`);
});
