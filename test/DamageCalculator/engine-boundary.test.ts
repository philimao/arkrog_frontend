/**
 * 伤害由后端计算，这个仓库里不能有它的源码：
 * 1. `engine/` 目录、引擎搬走之前的本地调用层（`local-backend.ts`、`engine.worker.ts`）都不存在；
 * 2. `app/`、`test/`、`scripts/` 下没有任何文件 import 它们；
 * 3. 说明也在后端仓库，这里的 `.md` 不讲它怎么用。要写就写到后端仓库的 `engine-client.md`。
 * 用 TypeScript 的语法树找 import，不靠正则；类型 import 也算。
 */
import fs from "node:fs";
import path from "node:path";
import ts from "typescript";
import { describe, expect, test } from "vitest";

const posix = (p: string) => p.split(path.sep).join("/");
const CALC = "app/modules/Tool/DamageCalculator";
/** 不能再出现的目录和文件，不带扩展名 */
const GONE = [`${CALC}/engine`, `${CALC}/engine-client/local-backend`, `${CALC}/engine-client/engine.worker`];

const isGone = (target: string) => GONE.some((gone) => target === gone || target.startsWith(`${gone}/`));

/** 源码里引用的全部模块：各种 import / export from、`import()`、`require()`、`import.meta.glob()`、`new URL()` */
function specifiersOf(file: string, text: string): string[] {
  const found: string[] = [];
  const add = (node: ts.Node | undefined) => {
    if (!node) return;
    if (ts.isStringLiteralLike(node)) found.push(node.text);
    else if (ts.isArrayLiteralExpression(node)) node.elements.forEach(add);
  };
  const visit = (node: ts.Node) => {
    if (ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) add(node.moduleSpecifier);
    else if (ts.isExternalModuleReference(node)) add(node.expression);
    else if (ts.isImportTypeNode(node) && ts.isLiteralTypeNode(node.argument)) add(node.argument.literal);
    else if (ts.isCallExpression(node)) {
      const callee = node.expression;
      if (callee.kind === ts.SyntaxKind.ImportKeyword || /^(require|import\.meta\.glob)$/.test(callee.getText(source))) add(node.arguments[0]);
    } else if (ts.isNewExpression(node) && node.expression.getText(source) === "URL") add(node.arguments?.[0]);
    ts.forEachChild(node, visit);
  };
  const source = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, /x$/.test(file) ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
  visit(source);
  return found;
}

/** 模块名 → 相对仓库根的路径（去掉扩展名）；npm 包原样返回 */
function resolveSpecifier(file: string, specifier: string): string {
  const clean = specifier.replace(/\?.*$/, "");
  const target = clean.startsWith("~/")
    ? `app/${clean.slice(2)}`
    : clean.startsWith(".")
      ? path.posix.join(path.posix.dirname(file), clean)
      : clean.startsWith("/")
        ? clean.slice(1)
        : clean;
  return path.posix.normalize(target).replace(/\/$/, "").replace(/\.[mc]?[jt]sx?$/, "");
}

/** 违反规矩的 import，写成「文件 → 模块」 */
const violations = (file: string, text: string): string[] =>
  specifiersOf(file, text)
    .map((specifier) => resolveSpecifier(file, specifier))
    .filter(isGone)
    .map((target) => `${file} → ${target}`);

const sourceFiles = ["app", "test", "scripts"].flatMap((dir) =>
  (fs.readdirSync(dir, { recursive: true }) as string[])
    .map((name) => `${dir}/${posix(name)}`)
    .filter((file) => /\.[mc]?[jt]sx?$/.test(file)),
);

/** 已经搬到后端仓库的两份文档 */
const MOVED_DOCS = [`${CALC}/docs/13-engine-client.md`, `${CALC}/docs/adr/0008-frame-engine-alongside-formula.md`];
/** 只有讲调用端的文档才会提到的名字，和两份旧文档的文件名 */
const DOC_WORDS = ["13-engine-client", "0008-frame-engine", "buildEngineInput", "classifyBuff", "NON_COMBAT_KEYS", "UNSUPPORTED_VALUE_STRS", "/calc-engine/run"];

/** 仓库里的全部 `.md`；依赖、构建产物和点开头的目录不看 */
const docFiles = fs
  .readdirSync(".", { withFileTypes: true })
  .filter(({ name }) => !name.startsWith(".") && name !== "node_modules" && name !== "build")
  .flatMap((entry) => (entry.isDirectory() ? (fs.readdirSync(entry.name, { recursive: true }) as string[]).map((name) => `${entry.name}/${posix(name)}`) : [entry.name]))
  .filter((file) => file.endsWith(".md"));

describe("逐帧引擎的目录边界", () => {
  test("引擎源码和本地调用层不在这个仓库里", () => {
    for (const gone of GONE) for (const suffix of ["", ".ts", ".tsx"]) expect(fs.existsSync(`${gone}${suffix}`), `${gone}${suffix}`).toBe(false);
    // 路径没有写错：旁边留下的目录还在
    for (const kept of ["engine-api/types.ts", "engine-client/client.ts"]) expect(fs.existsSync(`${CALC}/${kept}`), kept).toBe(true);
  });

  test("没有文件 import 它们", () => {
    for (const file of [`${CALC}/calculator/CalcCenter.tsx`, "test/DamageCalculator/engine/harness.ts"]) expect(sourceFiles).toContain(file);
    // 没有出现过 engine、local-backend 的不用解析
    const suspects = sourceFiles.map((file) => ({ file, text: fs.readFileSync(file, "utf8") })).filter(({ text }) => /engine|local-backend/.test(text));
    expect(suspects.flatMap(({ file, text }) => violations(file, text))).toEqual([]);
  });

  test("引擎的文档不在这个仓库里", () => {
    for (const doc of MOVED_DOCS) expect.soft(fs.existsSync(doc), doc).toBe(false);
    // 路径没有写错：各处的文档都扫到了
    for (const kept of ["CONTRIBUTING.md", "docs/testing.md", `${CALC}/docs/README.md`, "test/DamageCalculator/README.md"]) expect(docFiles).toContain(kept);
    const mentions = docFiles.flatMap((file) =>
      fs
        .readFileSync(file, "utf8")
        .split("\n")
        .flatMap((line, i) => DOC_WORDS.filter((word) => line.includes(word)).map((word) => `${file}:${i + 1} 提到 ${word}`)),
    );
    expect(mentions).toEqual([]);
  });

  test("各种写法都认得出来", () => {
    const file = `${CALC}/calculator/CalcCenter.tsx`;
    for (const code of [
      'import { runEngine } from "../engine";',
      'import type { EngineResult } from "../engine/types";',
      'import {\n  runEngine,\n} from "~/modules/Tool/DamageCalculator/engine/index";',
      'import "../engine/operators";',
      'export * from "../engine/run.ts";',
      'const m = await import("../engine");',
      'type T = import("../engine/types").EngineResult;',
      'new Worker(new URL("../engine/x.ts", import.meta.url));',
      'import.meta.glob(["../engine/operators/*.ts"]);',
      'import { localRun } from "../engine-client/local-backend";',
      'new Worker(new URL("../engine-client/engine.worker.ts", import.meta.url));',
    ])
      expect(violations(file, code), code).toHaveLength(1);
    // 名字开头相同的目录、注释、普通字符串不算
    for (const code of ['import "../engine-client/client";', 'import type { A } from "../engine-api/types";', '// import "../engine"', 'const s = "../engine";'])
      expect(violations(file, code), code).toEqual([]);
    // 测试自己的 engine/ 目录不算
    expect(violations("test/DamageCalculator/engine-client.test.ts", 'import { createCalculator } from "./engine/harness";')).toEqual([]);
  });
});
