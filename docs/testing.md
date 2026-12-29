---
last-verified: 2026-12-29
sources:
  - package.json
  - vite.config.ts
  - tsconfig.json
  - README.md
  - test/DamageCalculator/index.test.ts
  - test/DamageCalculator/topic-difficulty.test.ts
  - test/DamageCalculator/topic-navigation.test.ts
  - test/DamageCalculator/topic-mechanics.test.ts
  - test/DamageCalculator/relic-routing.test.ts
  - test/DamageCalculator/stage-rune.test.ts
  - test/DamageCalculator/stage-level-file.test.ts
  - test/DamageCalculator/level-url.test.ts
  - test/DamageCalculator/enemy-attr.test.ts
  - test/DamageCalculator/engine/adapter.test.ts
  - test/DamageCalculator/engine/export-inputs.test.ts
  - test/DamageCalculator/engine/sweep-inputs.test.ts
  - test/DamageCalculator/manual-input.test.ts
  - test/DamageCalculator/operator-modifier.test.ts
  - test/DamageCalculator/training.test.ts
  - test/DamageCalculator/saved-topic.test.ts
  - test/DamageCalculator/saved-operator.test.ts
  - test/DamageCalculator/operator-display.test.ts
  - test/DamageCalculator/relic-cards.test.ts
  - test/DamageCalculator/relic-status.test.ts
  - test/DamageCalculator/calculator-controls.test.ts
  - test/DamageCalculator/scheme.test.ts
  - test/DamageCalculator/enemy-specs.test.ts
  - test/DamageCalculator/use-draft-text.test.ts
  - test/DamageCalculator/damage-result.test.ts
  - test/DamageCalculator/result-view.test.ts
  - test/DamageCalculator/result-notices.test.ts
  - test/DamageCalculator/scenario-bar.test.ts
  - test/components/ui.test.ts
  - test/Tournament/team-avatar.test.ts
  - test/DamageCalculator/operator-attributes.test.ts
  - test/DamageCalculator/engine-client.test.ts
  - test/DamageCalculator/engine-boundary.test.ts
  - test/DamageCalculator/public-wording.test.ts
  - test/DamageCalculator/relic-coverage.report.test.ts
  - test/DamageCalculator/gen-topic-fixtures.mjs
  - tools/ocr-eval/local-ocr.test.ts
  - tools/ocr-eval/shadow-wiring.test.ts
  - app/modules/Tool/DamageCalculator/calculator/index.ts
---

# 测试运行与工程环境

本篇是仓库级工程事实的单一来源：怎么跑测试、vitest 的配置从哪来、包管理器与 CI 的真实现状。模块内部的测试设计（夹具结构、基线值从何而来、为什么干员金值测试全红）不在本篇展开，见 [09-fixtures-and-baselines.md](../app/modules/Tool/DamageCalculator/docs/09-fixtures-and-baselines.md)。

## 1. 命令速查

| 命令 | 实际执行 | 说明 |
|---|---|---|
| `pnpm test` | `vitest run` | 单次全量跑测试（CI 语义） |
| `pnpm test:watch` | `vitest` | watch 模式，改文件自动重跑 |
| `pnpm typecheck` | `react-router typegen && tsc` | 先生成路由类型再做全量类型检查 |
| `pnpm dev` | `react-router dev` | 本地开发服务器（HMR，端口 5173） |
| `pnpm build` | `react-router build` | 生产构建 |
| `pnpm start` | `react-router-serve ./build/server/index.js` | 启动**生产构建产物**，不是开发服务器 |
| `pnpm docs:gen` | 文档生成脚本 | 重新生成模块 `docs/generated/` 三件套，见 [第 6 节](#6-文档生成) |

环境要求：node >= 20（README 与 `@types/node` 版本一致）。

两点容易踩的偏差：

- `pnpm typecheck` 必须先跑 `react-router typegen`——`tsconfig.json` 的 `rootDirs` 引用了 `.react-router/types/` 下的生成物，**fresh clone 上直接跑裸 `tsc` 会因缺生成类型而报错**，请始终用 `pnpm typecheck` 而不是裸 `tsc`。
- README 的 Development 一节写的是 `pnpm start` 启动开发服务器，与 `package.json` 不符：`start` 跑的是生产构建产物（且需要先 `pnpm build`），本地开发请用 `pnpm dev`。

## 2. vitest 配置事实：没有 vitest.config，一切来自 vite.config.ts

仓库**不存在任何 `vitest.config.*` 文件**（已验证）。vitest 3.x 在找不到独立配置时会直接复用项目根的 `vite.config.ts`，而 `vite.config.ts` 中也**没有 `test` 配置段**——也就是说当前测试环境完全是 vitest 的默认行为 + vite 插件链的副产品。这套隐式机制里有三个载荷性事实：

1. **`~` 路径别名不是 vite 内置的。** `tsconfig.json` 的 `paths` 定义了 `~/*` → `./app/*`，真正让 vite/vitest 认识这个别名的是 `vite.config.ts` 插件列表中的 `vite-tsconfig-paths`（`tsconfigPaths()`）。测试文件里 `import { calculator } from "~/modules/Tool/DamageCalculator/calculator"` 能解析，全靠这条链。
2. **JSON 夹具的导入依赖 `tsconfig.json` 的 `resolveJsonModule`。** `test/DamageCalculator/index.test.ts` 直接 `import` 四份 `.json` 夹具，关掉这个开关类型检查会报错。
3. **干员实现注册依赖 vite 专属 API。** `calculator/index.ts` 用 `import.meta.glob` 扫描 `charImpl/` 子目录、按"文件名 = 干员中文名"自动注册全部干员实现。`import.meta.glob` 是 vite 的编译期 API，vitest 因为跑在 vite 之上所以可用；但**任何脱离 vite 体系的执行环境（如纯 node 脚本、ts-node）都无法触发这套注册**，直接调用 `calculator()` 会因查不到干员实现而静默输出全零。测试必须从 `calculator/index.ts` 这个入口导入（即 `~/modules/Tool/DamageCalculator/calculator`），才能让注册副作用先于断言执行。

> ⚠️ **如果将来要单独建 `vitest.config.ts`**（加 coverage、改 include、配环境等），它会**完全取代** `vite.config.ts` 而不是与之合并——必须在新配置里重新带上 `vite-tsconfig-paths` 插件，否则所有 `~/` 导入瞬间全部解析失败。更稳妥的做法是不建新文件，直接在 `vite.config.ts` 里加 `test` 字段（需 `/// <reference types="vitest/config" />`），插件链自然共享。

## 3. 包管理器现状

**pnpm 是唯一权威包管理器**（2026-07-18 起，此前为 yarn classic 1.x），`pnpm-lock.yaml` 是权威锁文件。`package.json` 的 `"packageManager": "pnpm@11.2.2"` 经 corepack 固定版本；首次切换执行 `corepack enable` 后 `pnpm install`。

> ⚠️ **yarn 1.x 现在会直接拒绝运行**：它把 `packageManager` 字段的值当作自身版本号解析，报 `yarn@pnpm@11.2.2` 后退出，`yarn build` / `yarn typecheck` 等全部失效。不经包管理器的应急绕过：`./node_modules/.bin/react-router build`、`./node_modules/.bin/tsc --noEmit -p .`。

遗留事项：仓库根仍残留一份**已失效**的 `yarn.lock`，与 `pnpm-lock.yaml` 并存。它不再被任何流程读取，但会误导新成员；删除待维护者决定。在删除前，不要更新它，也不要据它判断依赖树。

包管理器的最终约定及其在 PR 流程中的检查项见 [CONTRIBUTING.md](../CONTRIBUTING.md)。

## 4. 测试套件现状

2026-12-29 `pnpm test` 的运行结果：50 个测试文件中 43 个通过、6 个默认跳过、1 个失败；失败的是 `index.test.ts` 的 4 个用例（另有 660 个用例通过、10 个跳过）。**除这 4 个以外，任何失败都是真问题。**

只跑一部分时在后面加路径片段，例如 `pnpm test test/DamageCalculator/topic-`。

### 4.1 常规测试

除了最后两行，都在 `test/DamageCalculator/` 下，输入来自仓库内的夹具或自构造数据，不联网。

| 文件 | 测什么 |
|---|---|
| `index.test.ts` | 4 名干员的完整输出与金值精确相等。**已知全部失败**，见 4.3 |
| `topic-difficulty.test.ts` | 主题配置的难度部分：与旧实现逐槽对照、配置自检、锁定数值、与 tomimi.dev 读数对照、与解包一致 |
| `topic-navigation.test.ts` | 区域分区与默认层：与旧实现对照、每个关卡都有分区收录、没有空分区、登记的 id 都存在 |
| `topic-mechanics.test.ts` | 通用主题机制面板：每条 buff 真的写进了乘区、数值、分组上限、按难度和主题清理、面板上只有原文和几个短的；子职业列表选择器 |
| `relic-options.test.ts` | 藏品能不能选（国王套、被停掉效果的）、哪几样标「未计入」、勾选项、干员当前生命 |
| `engine/triggered-relics.test.ts` | 要触发、要看处境的藏品逐种核对：勾上和不勾、填几层各加多少，面板上有没有，召唤物跟不跟着吃 |
| `relic-cards.test.ts` | 藏品列表和集中模式、小图标和悬停提示、「干员当前生命」上写了什么字：只有名字、游戏自己的说明和控件上的字 |
| `relic-status.test.ts` | 选中的藏品算没算进结果：停用、未计入、部分计入；适配层和后端说没有算的，每一件都标得出来 |
| `calculator-controls.test.ts` | 资源清单识别、精简列表、窗口分界、摘要位置随重置保留、常用藏品排序、选干员、挑藏品、关卡难度、技能摘要、边填边生效 |
| `scheme.test.ts` | 手机摘要的单目标、多目标、主指标切换与缺值，方案描述、对比、复制文字 |
| `relic-assigned-buffs.test.ts` | 「给了当前这名干员」的 7 件：落在哪个乘区、对哪个职业生效；有本地解包（`DATA_PATH`）时与 `charBuffData` 对账 |
| `relic-routing.test.ts` | 曾经「算得出但算错」或「该算而没算」的藏品，应当落在哪个乘区、对谁生效；两件探针看不出来但确实生效的藏品 |
| `enemy-specs.test.ts` | 敌人词条：每个选项加多少、写的减伤和算的一致、用哪种控件，步进后写入的值；年代之刺、饮泣之刺跟着难度走 |
| `stage-rune.test.ts` | 关卡词条只改它该改的对象，先加后乘 |
| `stage-level-file.test.ts` | 有替换文件的关卡取最后一项 |
| `level-url.test.ts` | 关卡数据的地址带不带版本号，后端给不出版本号时退回去 |
| `enemy-attr.test.ts` | 敌人面板的数值路径，以及它与面板公式的一致性 |
| `copper-layer.test.ts` | 通宝层数按倍数放大增益 |
| `rogue6-scraps.test.ts` | rogue_6 的零件清单与可选项 |
| `navigation-race.test.ts` | 关卡加载期间切换导航，过期响应不覆盖新选择 |
| `saved-topic.test.ts` | 刷新、离开再回来以后，选好的都还在：六个主题各摆一种情形，存一份、重开、读回来，前后逐字相同；旧存档、用不了的存档、断网、中途换主题；重置以后和只留着练度重新打开一样，撤销以后和重置前一样 |
| `saved-operator.test.ts` | 刷新以后给干员选的都还在：手填的加成、场景选项、特殊配置；换干员时哪些留哪些回到默认；用不了的存档 |
| `skill-status.test.ts` | 一个技能公式有没有实现、后端能不能算，下拉里哪些置灰、干员特殊配置什么时候显示 |
| `operator-attributes.test.ts` | 干员区的面板表：四项用后端算的，还在算就占位，给不出来才用公式的；和后端差的数并进算式 |
| `use-engine-panel.test.ts` | 上面那个占位的时限 |
| `damage-result.test.ts` | 伤害结果这一块：简洁和详细各摆什么，旧数字禁止复制和锁定，还没有结果、给不出数、出错时摆什么说什么，公式的估算什么时候显示 |
| `result-view.test.ts` | 后端的、公式的结果各换成哪几行、哪几块，数字怎么写 |
| `result-notices.test.ts` | 「未计入」和「计算假设」：说的是哪一样，原因怎么缩短，重复的怎么并 |
| `scenario-bar.test.ts` | 场景条照后端给的清单摆，什么时候整条不显示 |
| `engine-scenario.test.ts` | 场景选项的取值、默认值，换干员、换技能时留哪些，哪些该显示、按什么先后 |
| `engine-client.test.ts` | 请求后端计算：防抖、取消、缓存、重试，各种失败各说什么话 |
| `public-wording.test.ts` | 会公开的文件里没有内部说法。词表只存哈希，加词的办法见文件头 |
| `engine-boundary.test.ts` | 后端的计算源码没有进这个仓库 |
| `manual-input.test.ts` | 手填的加成、层数夹在范围里；层数按每件自己的上限 |
| `training.test.ts` | 练度：等级之间的插值，换阶段之后等级、技能、技能等级、模组怎么联动，旧的本地状态读得进来 |
| `operator-display.test.ts` | 没解锁的技能、带不了的模组置灰，等级框显示当前等级和范围；只有公式看的几项后端能算时不显示 |
| `operator-modifier.test.ts` | 手填加成的四个框显示当前干员在 store 里的值 |
| `use-draft-text.test.ts` | 层数框平时跟着 store 走，正在输入时留着输入的字 |
| `engine/adapter.test.ts` | 从计算器状态拼出发给后端的输入 |
| `engine/notice-text.test.ts` | 结果区「未计入」的理由里没有内部键名，和伤害无关的不列 |
| `engine/panel-effects.test.ts` | 会改面板的效果逐种核对：上不上面板 |
| `test/components/ui.test.ts` | `app/components/ui/` 的通用组件和区块标题的切换：分段按钮、标签、问号、折叠条的语义 |
| `test/Tournament/team-avatar.test.ts` | 赛事表单里给队伍上传头像：只改那支队伍的头像，赛事图标和别的队伍不变 |

三个 `topic-*` 测试各自防什么、防不住什么，见[模块 11 第 6 节](../app/modules/Tool/DamageCalculator/docs/11-topic-config.md#6-测试各防什么)。

### 4.2 默认跳过的报告与评测

设环境变量才运行，都需要仓库外的数据或目录。前五个会**写文件**，不是回归测试。

| 文件 | 作用 | 怎么跑 |
|---|---|---|
| `test/DamageCalculator/engine/export-inputs.test.ts` | 给后端的测试导出输入，用法在后端仓库 | 见后端仓库 |
| `test/DamageCalculator/engine/sweep-inputs.test.ts` | 给后端生成请求体，用法在后端仓库 | 见后端仓库 |
| `test/DamageCalculator/relic-coverage.report.test.ts` | 扫描全部藏品、通宝，列出计算器能算和不能算的，写入 `reports/coverage-*.json`（不入库）。随后**查漏**：与分诊登记表 `data/relic-triage.json`、`data/relic-should-compute.json` 对账，有没登记的新藏品、过期的登记或两份清单对不上就失败并列出名字；通过后生成 `reports/relic-triage.md`（入库）。报错怎么处理见[模块 14](../app/modules/Tool/DamageCalculator/docs/14-relic-triage.md#3-数据更新后怎么查漏) | 设 `RELIC_COVERAGE=1`，`DATA_PATH` 指向解包仓库（登记表对应 80.2.0），加 `--pool=threads`，约 8 秒 |
| `test/DamageCalculator/engine/panel-effects.report.test.ts` | 从解包挑出会改面板的效果，每一种一件，写成夹具 `data/panel-effects.json`。游戏更新后跑一遍，看多了哪些键 | 见下 |
| `test/DamageCalculator/engine/relic-effects.report.test.ts` | 按键列出没有登记的藏品效果，和带它的藏品；重写夹具 `data/relic-effects.json` | 见下 |
| `tools/ocr-eval/local-ocr.test.ts`、`shadow-wiring.test.ts` | 黑流地图识别的 OCR 评测 | 见文件头注释 |

```bash
RELIC_COVERAGE=1 DATA_PATH=<解包仓库> pnpm exec vitest run test/DamageCalculator/relic-coverage.report.test.ts --pool=threads
RELIC_COVERAGE=1 DATA_PATH=<解包仓库> pnpm exec vitest run test/DamageCalculator/engine/panel-effects.report.test.ts
RELIC_COVERAGE=1 DATA_PATH=<解包仓库> pnpm exec vitest run test/DamageCalculator/engine/relic-effects.report.test.ts
```

### 4.3 已知失败的金值测试

> ⚠️ `index.test.ts` 的 4 个用例（赫德雷 / Mon3tr / 维娜·维多利亚 / 维什戴尔）均抛 `TypeError: Cannot read properties of undefined (reading 'in_game_buff_add')`，不是你改坏的。根因是夹具仍是旧输入契约，缺 `buffContext`，而测试里的 `as unknown as CalculatorInput` 让 TypeScript 无法提示。修复方案见 [09-fixtures-and-baselines.md](../app/modules/Tool/DamageCalculator/docs/09-fixtures-and-baselines.md)。

因此**干员脚本（`calculator/charImpl/`）没有回归保护**，改动后要手工核对。不要为了变绿去改金值基线或绕过断言。敌人侧、主题配置和藏品落点有上表的测试保护。

### 4.4 夹具生成

`test/DamageCalculator/gen-topic-fixtures.mjs` 从解包主题表生成 `data/topic-unpacked.json` 与 `data/topic-navigation.json`，游戏数据更新后重跑。命令、数据格式要求和之后的核对步骤见[模块 11 第 7 节](../app/modules/Tool/DamageCalculator/docs/11-topic-config.md#7-游戏更新后怎么核对)。`data/` 下的其他夹具不由它生成；`legacy/` 是冻结的旧实现，不要修改。

### 4.5 类型检查的存量错误

2026-12-24 的运行结果是 12 个，改动前后数量不应增加：

| 文件 | 个数 |
|---|---|
| `app/modules/Tool/DamageCalculator/calculator/simulate-core.ts` | 3 |
| `app/modules/Tool/DamageCalculator/calculator/charImpl/Hoederer_beta.ts` | 2 |
| `app/modules/Tool/DamageCalculator/calculator/simulate/char/近卫/赫德雷.ts` | 2 |
| `app/modules/Tournament/components/TournamentForm/TournamentTeamsAccordionItem.tsx` | 3 |
| `app/modules/Tool/Autochess/hooks/imageMatch/matcher.worker.ts` | 1 |
| `app/modules/TopNav/UserAvatar.tsx` | 1 |

## 5. CI 现状：只自动构建，不跑测试

已验证的事实：

| 检查项 | 现状 |
|---|---|
| `.github/workflows/` | 只有 `build-release.yml`：推到 `teresa-dev` 时构建并发布产物，不跑测试、不查类型 |
| git hooks（`.husky/` 等） | 不存在 |
| 测试触发方式 | 仅人工在本地执行 `pnpm test` |

也就是说"数据更新后自动验证"目前没有任何机械触发点：上游游戏数据更新、依赖升级、计算公式改动，都不会有任何东西自动跑一遍测试。接入 CI 是已规划方向，触发时机与验证流水线的设计随藏品 buff 量自动验证一起讨论，见 [10-relic-buff-verification.md](../app/modules/Tool/DamageCalculator/docs/10-relic-buff-verification.md)。在 CI 落地之前，请把"提交前本地 `pnpm test` + `pnpm typecheck`"当作自我约束（两者都有已知失败，基线见第 4 节，看有没有新增）。

## 6. 文档生成

`pnpm docs:gen`（脚本 `scripts/docs-gen.mjs`）从源码重新生成 `app/modules/Tool/DamageCalculator/docs/generated/` 下的三份清单（独立黑板注册表、通用黑板名单、干员实现覆盖矩阵）。这三份文件**是生成物，禁止手改**——改了也会在下次生成时被覆盖。什么时候必须重新生成、以及它与"代码改动→文档同步"映射表的关系，见 [CONTRIBUTING.md](../CONTRIBUTING.md)。
