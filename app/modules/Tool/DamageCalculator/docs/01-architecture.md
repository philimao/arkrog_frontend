---
last-verified: 2026-12-30
sources:
  - app/modules/Tool/DamageCalculator/use-live-text.ts
  - app/modules/Tool/DamageCalculator/OperatorSection/SkillNotes.tsx
  - app/modules/Tool/DamageCalculator/OperatorSection/ScenarioOptions.tsx
  - app/modules/Tool/DamageCalculator/EnemySection/EnemyCard.tsx
  - app/modules/Tool/DamageCalculator/layout/media.ts
  - app/modules/Tool/DamageCalculator/layout/use-page-update.ts
  - app/modules/Tool/DamageCalculator/scheme/metrics.ts
  - app/modules/Tool/DamageCalculator/layout/Setup.tsx
  - app/modules/Tool/DamageCalculator/layout/PhoneNavbar.tsx
  - app/modules/Tool/DamageCalculator/layout/CalculatorLayout.tsx
  - app/modules/Tool/DamageCalculator/OperatorSection/DamageResult.tsx
  - app/modules/Tool/DamageCalculator/RelicSection/RelicPage.tsx
  - app/modules/Tool/DamageCalculator/RelicSection/relic-use.ts
  - app/modules/Tool/DamageCalculator/TopicSpecSection/TopicSpecSelector.tsx
  - app/modules/Tool/DamageCalculator/calculator/CalcCenter.tsx
  - app/modules/Tool/DamageCalculator/calculator/calculator.ts
  - app/modules/Tool/DamageCalculator/calculator/index.ts
  - app/modules/Tool/DamageCalculator/calculator/impls.ts
  - app/modules/Tool/DamageCalculator/calculator/helper.ts
  - app/modules/Tool/DamageCalculator/calculator/buff-context.ts
  - app/modules/Tool/DamageCalculator/calculator/expression-util.ts
  - app/modules/Tool/DamageCalculator/calculator/stage-rune.ts
  - app/modules/Tool/DamageCalculator/topics/index.ts
  - app/modules/Tool/DamageCalculator/topics/difficulty.ts
  - app/modules/Tool/DamageCalculator/EnemySection/Environment.tsx
  - app/modules/Tool/DamageCalculator/utils.ts
  - app/modules/Tool/DamageCalculator/black-list.ts
  - app/modules/Tool/DamageCalculator/skill-status.ts
  - app/modules/Tool/DamageCalculator/scheme/scheme.ts
  - app/modules/Tool/DamageCalculator/relics/status.ts
  - app/modules/Tool/index.tsx
  - app/stores/damageCalculatorStore.ts
  - app/stores/damageCalculator/slices/calculatorSlice.ts
  - app/stores/damageCalculator/slices/gameDataSlice.ts
  - app/stores/damageCalculator/slices/charSlice.ts
  - app/stores/damageCalculator/slices/enemySlice.ts
  - app/stores/damageCalculator/slices/relicSlice.ts
  - app/stores/damageCalculator/slices/uiSlice.ts
  - app/stores/damageCalculator/calcUtils/gameDataUtils.ts
  - app/stores/damageCalculator/calcUtils/savedOperator.ts
  - app/stores/damageCalculator/calcUtils/savedTopic.ts
  - app/stores/damageCalculator/calcUtils/specItems.ts
  - app/stores/damageCalculator/localStorage.ts
  - app/types/gameData.ts
---

# 01 计算管线架构总览

本文回答一个问题：**一次伤害计算从用户点击到结果上屏，数据经过了哪些环节、每个环节归谁管。**

先说三个事关全局的事实，避免被遗留物误导：

- 计算 **100% 由纯 TypeScript 完成**。`wasm.d.ts`、`app/stores/wasmStore.ts` 是从未接入的残留物，旧文档 `docs/DamageCalculatorDataSchema.md` 描述的 WASM 接口与现行代码完全不符（详见 [08-simulate-and-legacy.md](08-simulate-and-legacy.md)）。
- 计算方式是**期望值公式**而非逐帧模拟。`calculator/simulate-core.ts`、`calculator/simulate/` 目录是废弃的模拟器尝试，不要当现行架构读（取舍背景见 [adr/0002](adr/0002-expectation-formula-vs-frame-simulation.md)）。
- `CalculatorOutput.logs` 恒为空数组（仅在 `calculator/helper.ts` 的 `createCalculatorOutput` 初始化，无任何写入），真正的"运算过程"是 console 调试输出（见 [07-debugging.md](07-debugging.md)）。

> 路径约定：本文中 `calculator/...`、`OperatorSection/...` 等相对路径均相对于模块根 `app/modules/Tool/DamageCalculator/`；`app/...` 开头的路径相对于仓库根。引用代码一律"路径 + 导出符号"。

## 1. 模块边界总图

```mermaid
graph TB
  subgraph backend["后端 API（arkrog_backend）"]
    api["/gamedata/bundle<br/>/gamedata/bundle-ext<br/>/gamedata/level/v/:version/:levelId"]
  end

  subgraph stores["状态层（app/stores/）"]
    gds["gameDataStore<br/>原始解包数据缓存"]
    dcs["damageCalculatorStore<br/>6 个 slice 组合"]
  end

  subgraph ui["UI Sections（模块根下各目录）"]
    sections["OperatorSection / EnemySection /<br/>RelicSection / TopicSpecSection / DebugInfo"]
  end

  subgraph calc["计算核心（calculator/）"]
    cc["CalcCenter<br/>无渲染编排组件"]
    helper["CalculatorHelper<br/>五段 analyze 分析器"]
    bc["BuffContext<br/>乘区容器（通用黑板本体）"]
    impls["impls.ts 注册表<br/>charImpl/ 干员实现"]
  end

  types["app/types/gameData.ts<br/>CalculatorInput / CalculatorOutput"]

  api -->|"fetchGameDataBasic / fetchGameDataExt"| gds
  gds -->|"initStore 一次性灌入"| dcs
  sections -->|"action 写状态"| dcs
  dcs -->|"useEffect 订阅"| cc
  cc -->|"五段 analyze"| helper
  helper --> bc
  cc -->|"CalculatorInput"| impls
  impls -->|"CalculatorOutput"| cc
  cc -->|"setGlobalAnalysisResult / setCalcOutput 等"| dcs
  dcs -->|"订阅结果渲染"| sections
  calc -.遵循契约.- types
```

各边界的职责与不变量：

| 边界 | 位置 | 职责 | 关键约束 |
|---|---|---|---|
| 后端 API | arkrog_backend 仓库 | 提供解包数据 bundle 与按关卡懒加载的 LevelData | 有 HTTP 强缓存陷阱与入库的干员名单（原环境变量 ACTIVE_CHARS），见 [数据管线 Runbook](../../../../../docs/data-pipeline.md) |
| gameDataStore | `app/stores/gameDataStore.ts` | 拉取并缓存原始数据，防重复请求 | 只读缓存，不含交互状态 |
| damageCalculatorStore | `app/stores/damageCalculatorStore.ts` | 计算器全部交互状态与计算结果，zustand + immer + devtools | UI 与计算核心之间的唯一通道；state 被 immer 冻结，slice 内修改需深拷贝 |
| UI Sections | 模块根各目录 | 渲染与采集用户输入 | **只调 store action，从不直接调 `calculator`** |
| calculator/ | `calculator/` | 纯 TS 计算核心 | 除 `CalcCenter.tsx` 外不依赖 React，分析器与干员实现均为可 headless 调用的函数 |
| 类型契约 | `app/types/gameData.ts` 的 `CalculatorInput`/`CalculatorOutput` | 计算入口的输入输出 schema | 权威定义见 [06-data-schema.md](06-data-schema.md) |

store 的 6 个 slice 分工（组合于 `app/stores/damageCalculatorStore.ts` 的 `useDamageCalculatorStore`）：

| slice | 文件（`app/stores/damageCalculator/slices/`） | 职责 |
|---|---|---|
| gameDataSlice | `gameDataSlice.ts` | `rogueInput`（主题/难度/层数/科技树/已选藏品等，按主题分维度）与关卡区域切换；`setRogueKey`/`setRogueZone`/`setRogueStageId` 为 async（需懒加载 LevelData）。`setRogueKey` 把目标主题的输入重置为默认值，并清空 `topicSpecItems` |
| charSlice | `charSlice.ts` | 干员列表、`charInput`（养成状态）、`charSpecConfigs` 装配；`setActiveCharName` 会从 localStorage 恢复养成 |
| enemySlice | `enemySlice.ts` | `enemyData` → `enemyBase` 解析、敌人特殊词条 `enemySpec` 装配（含年代印痕强制规则） |
| relicSlice | `relicSlice.ts` | 藏品选中/层数；`setRelicLayer` 按 `utils.ts` 的 `*_layer_sync` 数组做系列层数联动；勾选项、干员当前生命也存在 `relicWrapperMap` 上，用 `updateRelic(s)` 写，不进本地存储 |
| calculatorSlice | `calculatorSlice.ts` | `initStore` 一次性预处理（含藏品 disabled 标记，判据在 `relics/availability.ts`）、两份 BuffContext 与 `calcOutput` 的存取、`resetStore` |
| uiSlice | `uiSlice.ts` | 藏品弹层与主题加成弹层的互斥开关 |

## 2. 五段 analyze 管线

管线编排者是 `calculator/CalcCenter.tsx`（默认导出 `CalcCenter`）——一个返回 `null` 的无渲染组件，挂载于 `app/modules/Tool/index.tsx` 的 `ToolIndex` 顶部。它是**全模块唯一调用 `calculator()` 的地方**；公式路径没有实现的技能（`skill-status.ts` 的 `skillStatus`）它不调用，直接给全 0 的结果。

五段分析器都是 `calculator/helper.ts` 的 `CalculatorHelper` 静态方法，链式调用产出一份 `BuffContext`（`calculator/buff-context.ts`，即通用黑板本体，乘区语义见 [02-buff-context-and-formulas.md](02-buff-context-and-formulas.md)）：

```mermaid
flowchart TD
  A["① analyzeChar<br/>干员养成"] -->|"返回新 context"| B["② analyzeRelics<br/>藏品"]
  B -->|"clone 后返回新对象"| C["③ analyzeRogueDifficulty<br/>科技树/难度词条/层数"]
  C -->|"原地修改同一对象"| D["④ analyzeTopicSpec<br/>各主题的机制效果"]
  D -->|"原地修改同一对象"| E["⑤ analyzeEnemySpec<br/>关卡 rune + 敌人特殊词条"]
  E --> F["BuffContext<br/>（globalAnalysisResult）"]
  F --> G["calculateOutsidePanel<br/>干员局外面板数值化"]
  F --> H["calculateEnemyAttr<br/>敌人面板数值化"]
  G & H --> I["组装 CalculatorInput<br/>→ calculator() 分发到干员实现"]
```

每段职责一览（"写入乘区"列只列典型项，完整语义见各专题文档）：

| 段 | 函数（`calculator/helper.ts`） | 主要输入 | 写入哪些乘区 | context 参数处理 |
|---|---|---|---|---|
| ① | `analyzeChar` | `charInput`、`charData` | 信赖/潜能/模组 `attributeBlackboard` → `relic_rune_add.*`；干员实现的 `applyTalent` → 任意乘区；干员特殊配置 → `in_game_buff_final_mul.atk_scale`（目前仅支持 `atk_scale` 一个 key） | 传入 context 时先 `clone()` 再写；未传则新建。CalcCenter 中作为第一段不传 |
| ② | `analyzeRelics` | `relics`（数据+wrapper）、`charInput.attributeModifier`、`enemyData`、`stageData` | 用户修正属性 → `relic_rune_mul.atk` / `in_game_buff_mul.atk` / `in_game_buff_final_add.atk` / `in_game_buff_add.attack_speed`；每个藏品经 `applyRelic` 三级分发（黑名单拦截 → 独立黑板 → 按 `isBuffForEnemy` 分流到敌人/干员通用黑板，见 [03](03-relic-adaptation-guide.md)）写局外/局内乘区；末尾把 `in_game_buff_final_mul.enemy_damage_scale_phy/mag/pure` 挂入 `global_buff_stack.damage_scale_*` | 同 ①：传入则 `clone()` 返回新对象 |
| ③ | `analyzeRogueDifficulty` | `rogueInput`、`enemyData` | 按 `getTopicConfig` 取主题配置，交给 `topics/difficulty.ts` 的 `applyTopicDifficulty`：科技树 → `relic_rune_mul.atk/def/max_hp`；逐层增幅与难度词条 → `in_game_buff_final_mul.enemy_*`、`relic_rune_mul.enemy_*`、`in_game_buff_add.enemy_*`（槽位与填法见 [11](11-topic-config.md)）。函数里只留 rogue_4 思绪混乱 → `relic_rune_mul.atk`、`relic_rune_add.cost` | **原地修改并返回同一对象**，context 必传 |
| ④ | `analyzeTopicSpec` | `topicSpecItems`（由 CalcCenter 按主题组装：rogue_4～6 从各自的 spec items 按选中 id 取，rogue_1～3 直接用 store 的 `topicSpecItems`） | 每项被当作伪藏品复用 `applyRelic` 三级分发，写入乘区由各项黑板决定（数据来源与档位映射见 [05](05-topic-spec-and-enemy-spec.md)） | 原地修改 |
| ⑤ | `analyzeEnemySpec` | `enemySpec`、`enemyData`、`stageData`、`levelData` | 关卡 rune 按难度筛选后分两路：改敌我属性的由 `calculator/stage-rune.ts` 的 `applyStageAttributeRune` 直写乘区（含我方全体的 `stage_rune_mul`），其余包装成名为「关卡加成」的伪藏品走 `applyRelic`；`enemySpec` 伪黑板按 `bbKey` 直写槽位：`enemy_damage_resistance` / `in_game_buff_final_add.enemy_def` / `in_game_buff_final_mul.enemy_atk` / `in_game_buff_final_mul.enemy_max_hp`（见 [05](05-topic-spec-and-enemy-spec.md)） | 原地修改 |

> ⚠️ **副作用差异是这条管线最大的隐蔽约定**：①② 对传入 context 做 `clone()` 后写入（无副作用，返回新对象），③④⑤ 直接修改传入对象。链式一遍调用是安全的，但若把同一份 context 重复喂给 ③④⑤（例如在测试里复用 fixture context），加成会**重复叠加**。新增分析步骤时请显式选择并文档化自己的副作用模式。

管线产物 `BuffContext` 仍是表达式树，最终由两个函数数值化：

- `calculator/helper.ts` 的 `calculateOutsidePanel`：从 `charInput.phase` 的属性关键帧出发，应用局外加算/乘算与关卡词条的 `stage_rune_mul`（全部乘完后 `Math.round` 取整一次）得到局外面板；攻回类技能（`spType === "INCREASE_WHEN_ATTACK"`）强制 `spRecoveryPerSec = 0`。结果作为 `CalculatorInput.charInput.attribute`。
- `calculator/helper.ts` 的 `calculateEnemyAttr`：合成敌人 atk/def/maxHp/法抗/移速与减伤。敌人减伤为 `1 - (1 - 局内 union) * (1 - 局外 max)` 双乘区合成（公式细节见 [02](02-buff-context-and-formulas.md)；`stage_rune_mul` 的敌方三键没有写入者，登记在 [known-issues.md](known-issues.md)）。

## 3. 双 BuffContext：globalAnalysisResult 与 relicAnalysisResult

CalcCenter 用两个独立的 useEffect 维护**两份**几乎相同的 BuffContext。建 global 那份的 effect 里另外用同一条链、只留面板上看得到的藏品，再建两份给面板表（`panelAnalysis.base`、`panelAnalysis.skill`，哪些看得到见[模块 03 第 5.6 节](03-relic-adaptation-guide.md#56-登记一种效果上不上面板)），下面不重复说：

| | globalAnalysisResult | relicAnalysisResult |
|---|---|---|
| 包含 ①analyzeChar（养成） | 是 | **否** |
| ⑤analyzeEnemySpec 的入参 | `enemySpec` + `enemyData` + `stageData` + `levelData`（**含关卡 rune**） | 仅 `enemySpec`（**不含关卡 rune**） |
| 写回 store 的 action | `setGlobalAnalysisResult`（calculatorSlice） | `setRelicAnalysisResult`（calculatorSlice） |
| 消费方 | 真正的计算（`CalculatorInput.buffContext`）、敌人表达式与面板 | `RelicSection/BuffPanel.tsx` 的"Buff 一览"，经 `CalculatorHelper.outputAdditionEntry` 转为字符串列表 |

存在原因：Buff 一览面板回答的是"**我选的藏品/主题环境给了多少加成**"，干员的信赖、潜能、模组属于养成而非环境加成，混进去会让面板数字与藏品描述对不上；而实际计算必须含养成。两份 context 因此刻意分叉。

> ⚠️ **新增分析步骤必须两处同步。** 两条链各自手写在 CalcCenter 的两个 useEffect 里，没有共享的"步骤注册表"。只改其一的症状是：只改 global → "算了但 Buff 一览不显示"；只改 panel → "面板显示了但伤害没变"。另外注意 `app/stores/damageCalculator/slices/calculatorSlice.ts` 还有一个 `updateGlobalAnalysisResult` action，内含第三份只有 ①②③ 三段的组装逻辑——当前全仓库**无调用方**，属于待清理的漂移源（已登记 [known-issues.md](known-issues.md)），不要参照它新增步骤。

## 4. 重算触发链路

数据流严格单向，UI 从不直接计算：

```mermaid
flowchart LR
  U["用户操作<br/>（选干员/选藏品/换关卡/调难度…）"] --> A["store action<br/>（setActiveCharName, toggleRelicSelection,<br/>setRogueStageId, setRogueDifficulty…）"]
  A --> S["damageCalculatorStore 状态变更<br/>（immer 产生新引用）"]
  S --> E1["CalcCenter useEffect ①②<br/>重建两份 BuffContext"]
  E1 --> E2["useEffect ③ + useMemo<br/>敌人表达式 / enemyInput"]
  E2 --> E3["useEffect ④<br/>组装 CalculatorInput → calculator()"]
  E3 --> W["setCalcOutput 写回 store"]
  W --> V["UI 订阅渲染<br/>（DamageResult 等）"]
```

CalcCenter 内部的全部反应单元（按源码顺序）：

| 单元 | 触发依赖（节选） | 产出 |
|---|---|---|
| useMemo `selectedRelics` | `rogueInput[topic].relics`、`relicWrapperMap`、`relicDataMap` | 选中且 `userActive` 的藏品（数据+wrapper 合并） |
| useMemo `topicSpecItems` | `rogueInput`、六组 `rogue4_*/rogue5_*/rogue6_*_spec_items`、`topicSpecItems` | 当前主题生效的机制效果列表 |
| useEffect ① | charInput / charData / enemyData / enemySpec / levelData / rogueInput / selectedRelics / stageData / topicSpecItems | `setGlobalAnalysisResult` |
| useEffect ② | 同上但不含 levelData | `setRelicAnalysisResult` |
| useEffect ③ | enemyBase、globalAnalysisResult | `setEnemyExpression`（敌人属性表达式树，供面板悬浮公式） |
| useMemo `enemyInput` | enemyBase、globalAnalysisResult | 敌人最终面板数值，**不写入 store**，仅在组件内传给计算 |
| useEffect ④ | charInput、enemyInput、globalAnalysisResult、selectedRelics、rogueInput 等 | `calculator(input)` → `setCalcOutput`；同时 `CalculatorHelper.print` 打印标准日志 |
| useEffect ⑤ | charInput、resultView、summaryTop、rogueInput、stageId、敌人和它的词条、藏品和主题机制上改过的 | 存到 `calculatorStorage`（`app/stores/damageCalculator/localStorage.ts`） |
| useEffect ⑥ | `[]`（每次进页面） | 从存档恢复，见第 6 节 |

计算入口 `calculator/calculator.ts` 的 `calculator` 只做一件事：按 `input.charData.name` 从注册表取干员实现并调用。结果消费方：

- `OperatorSection/DamageResult.tsx` ← `calcOutput`（普攻/技能/周期 × 物理/法术/真实/元素），经 `result-view.ts` 的 `formulaView` 换成要显示的几行。它是「公式估算」：后端给出了伤害时收在详细版最下面，后端说算不了时才直接摆出来。没连上、没算出来的不拿它顶上，写「计算失败 · 重试」（`result-state.ts` 的 `resultState`）；
- `EnemySection/EnemyCard.tsx` ← `enemyExpression`（表达式树逐级展开，tooltip 溯源加成来源）;
- `RelicSection/BuffPanel.tsx` ← `relicAnalysisResult`。

判断"改了 X 为什么没重算"时，按此链路检查：X 是否进了 store → 是否出现在 CalcCenter 对应 useEffect 的依赖数组 → 对应 analyze 段是否消费了它。三处缺一即静默不重算。

### 主题相关的选项从哪里来

主题、难度、层数、科技树、区域这几个下拉都读主题配置（`topics/rogue_N.ts`），组件里没有按主题写死的数字：

| 下拉 | 组件 | 数据 |
|---|---|---|
| 主题 | `EnemySection/Environment.tsx` | 后端 `topics` 中 `getTopicConfig` 查得到的主题 |
| 难度 | 同上 | `getDifficultyOptions` |
| 科技树 | 同上 | `ALL_TOPIC_TECHTREE_BUFF`，即各主题的 `techTree` |
| 层数 | 同上 | `getLayerOptions` |
| 区域 | 同上 | `getNavOfZone`，去掉没有关卡的分区 |

选中区域或关卡时，层数会按配置自动切换。规则见 [11-topic-config.md](11-topic-config.md) 第 3 节。

## 5. 干员实现自动注册机制

干员的最终 DPS 由每干员一份的手写脚本计算（写法规范见 [04-char-impl-cookbook.md](04-char-impl-cookbook.md)）。注册机制在 `calculator/index.ts`：

```
const modules = import.meta.glob("./charImpl/*/**.ts", { eager: true });
// 注册键 = 文件名去掉 .ts —— 即必须严格等于 charData.name 的中文名
```

机制要点：

| 约定 | 内容 |
|---|---|
| 注册键 | 文件名（不含 `.ts`），查找键是 `charData.name`（`calculator/calculator.ts` 的 `calculator`）。**文件名必须等于干员中文名**，如 `charImpl/近卫/赫德雷.ts` |
| 模块导出 | `export const calculator`（或 `export default`）为计算函数；`applyTalent`、`applySkill`、`charSpecConfigs` 可选，缺省以 `console.warn` 空实现兜底（`calculator/index.ts` 的 `voidApplyTalent`/`voidApplySkill`） |
| 注册表 | `calculator/impls.ts` 的 `implMap`，写入用 `registerCalculatorImpl`，读取用 `getCalculatorImpl`/`getCharImpl` |
| 未注册兜底 | `getCalculatorImpl` 对查不到的名字返回"打 warn + 全 0 输出"的空实现（`CalculatorHelper.createCalculatorOutput`），**UI 不报错** |
| applyTalent vs applySkill | `applyTalent` 在 ①analyzeChar 中被调用、**参与 DPS 计算**；`applySkill` 不在计算链路内，仅 `OperatorSection/OperatorAttributes.tsx` 的技能面板模式用它展示属性 |

> ⚠️ glob 模式 `./charImpl/*/**.ts` 中的 `*/` 要求文件必须位于 `charImpl/` 的**子目录**内：直接放在 `charImpl/` 根目录的文件不会被扫描。现存反例 `charImpl/Hoederer_beta.ts` 位于根目录，从未被任何模块导入，其文件内手写的 `registerCalculatorImpl("Hoederer_beta", ...)` 实际**从不执行**（详见 [08](08-simulate-and-legacy.md)）。

> ⚠️ 注册键 = 文件名意味着**改文件名即静默失效**：干员仍可选中，但计算结果变为全 0，唯一线索是控制台的"计算器实现为空" warn。新增干员后务必在页面上确认结果非 0。

与之平行的另一张注册表是 `calculator/impls.ts` 的 `relicBlackboardMap`（藏品独立黑板，`registerRelicBlackboard` 注册、注册调用集中在 `calculator/blackboard.ts`），它服务于 ②④ 段的 `applyRelic` 分发，机制与坑见 [03-relic-adaptation-guide.md](03-relic-adaptation-guide.md)。

## 6. 特殊分支与已知现状

### 木桩跳过表达式与加成

敌人名为 `木桩` 时走完全不同的分支：CalcCenter 的 useEffect ③ 直接 `setEnemyExpression({})`（不构建任何表达式）；`calculateEnemyAttr` 开头直接返回 `enemyBase` 原值，不应用任何乘区。`EnemySection/EnemyCard.tsx` 的八个属性格同时承担展示和输入，复制其他敌人时取当前属性值。聚焦去掉千分位并全选，停顿 400 毫秒、回车或失焦时由 `useLiveText` 提交。清空和非法输入保留最近有效值，明确输入 0 生效。验证藏品对敌人侧的效果时不要选木桩——所有敌人侧乘区都不会生效。

### 关卡数据按最终关卡文件加载

`handleUpdateStageId` 不直接用 `stageData.levelId`，而是经 `getStageFinalLevelId`：`levelReplaceIds` 不为空时取最后一项。游戏里用的就是这一份，rogue_4、rogue_5 有大量关卡在内容拓展后换了文件，新文件里多出拓展加入的敌人。排查「少了某个敌人」时，先看请求的是哪个关卡文件。

### 带船关/异格关自动注入藏品

`app/stores/damageCalculator/calcUtils/gameDataUtils.ts` 的 `handleUpdateStageId` 在切换关卡时按 stageId 硬编码名单自动追加藏品：

| 名单 | 自动注入 | 含义 |
|---|---|---|
| `stageWithBoatIds`（紧急授课/思维矫正/朝谒/魂灵朝谒/授法 等 rogue_4 关卡） | `rogue_4_relic_final_6`（阿纳萨） | 带船关默认携带结局藏品 |
| `stageWithRollingAncestorIds`（思维矫正/魂灵朝谒 的异格变体） | `rogue_4_relic_explore_7`（滚动先祖） | 异格关默认携带 |

> ⚠️ 这些藏品**不是用户选的**，但会进入 `selectedRelics` 参与计算。做"选中藏品 → buff 量"对账或录制 fixture 时，必须把自动注入项计入预期，否则会出现"凭空多出来的加成"。关卡 ID 名单为版本敏感硬编码，登记于 [version-sensitive-hardcode.md](version-sensitive-hardcode.md)。

### 本地存档：存什么，什么时候读、什么时候写

选好的东西存在浏览器的 `localStorage` 里，键是 `calculator-local-state`，类型和版本号在 `app/stores/damageCalculator/localStorage.ts`。刷新页面、离开 `/tool` 再回来，都从存档恢复。

| 存什么 | 存几份 | 重置以后 |
|---|---|---|
| 主题 | 一份 | 不变 |
| 这个主题的难度、科技树、区域、关卡、层数 | 每个主题一份，只读最后用的那份 | 默认 |
| 敌人和它的词条；木桩上自己填的、复制来的数 | 同上 | 默认 |
| 藏品，连同层数、勾选、停用、干员当前生命 | 同上 | 默认 |
| 主题机制，连同投出次数、勾选、停用 | 同上 | 默认 |
| 干员 | 一份 | 不变 |
| 练度 | 每名干员一份 | 不变 |
| 手填的加成，伺烛客、化境地块 | 每名干员一份 | 默认，每名干员的都清 |
| 场景选项、干员特殊配置 | 只有页面上这名干员的，换干员就回到默认 | 默认 |
| 结果看简洁版还是详细版 | 一份 | 不变 |
| 手机摘要位置 `summaryTop`，旧存档缺省为贴底 | 一份 | 不变 |
| 手机主指标 `preferredMetric` | 只在页面内共享，不存本地 | 不变 |
| 最近选过的干员、每件藏品带上过几次 | 一份 | 不变 |

**写**：`CalcCenter` 的 effect ⑤ 用 `writeTopic`（`calcUtils/savedTopic.ts`）存主题这一侧，用 `writeOperator`（`calcUtils/savedOperator.ts`）存干员这一侧。藏品、机制、手填加成、场景选项、特殊配置都只记改过的，没动过的不记，以后默认值变了才跟得上。没选敌人时 `enemyName` 也是木桩的 id，靠有没有 `dummy` 分清。

**读**：`CalcCenter` 每次挂上读一次，读完之前不写（`restored`）。`restoreTopic` 把存档交给 `setRogueKey`，逐项核对，用得了的换掉默认值：

| 存档里的 | 用不了的时候 |
|---|---|
| 难度、科技树、层数 | 不在下拉的选项里：默认值 |
| 藏品、机制 | 没有了、置灰了：去掉 |
| 区域 | 没有了：区域、关卡、层数都用默认值 |
| 关卡 | 不在这个区域的列表里：第一关 |
| 敌人、词条的选项 | 没有了：不选敌人、默认的那一项 |
| 手填的加成 | 超出范围：夹回来。不是数字：0 |
| 场景选项、特殊配置 | 没有了、值不对：默认值 |

场景选项读的时候先原样拿着：这时后端的清单多半还没到，分不出哪些还有用。用的时候由 `resolveScenario` 对着清单核对。

存的那一关取不到数据时，先换成同一区域的第一关、别的照样恢复，再不行就用默认的。**这时不改存档**：多半是网络不好，用户没再动过就原样留着，下次进来还能完整恢复；动过了才按新的写。

在页面里换主题不读存档，一律用默认值；换过去以后，那个主题原来存的会被盖掉。

**每次进页面都要恢复**，因为 `app/modules/Tool/index.tsx` 的 `ToolIndexWrapper` 每次都调用 `initStore` 重新灌解包数据，关卡、敌人、藏品会被重置。

> ⚠️ 灌数据和恢复都要等关卡数据。离开时没做完的那一次晚到了不能再生效，不然会把下一次恢复好的清掉：`ToolIndexWrapper` 离开后不再往下做，`initStore`、`setRogueKey` 各有请求序号，只认最后一次。

**改机制的层数、勾选、停用走 `editSpecItem`，不要直接改列表。** 灵感、岁时、通宝这些列表由面板组件按难度重建，用户改过的另记在 `specItemEdits`，重建以后由 `settleSpecItems`（`calcUtils/specItems.ts`）补回去。每次都从面板建好时的样子补起，所以清掉 `specItemEdits` 就回到默认。

**主题与技能摘要** 结果区的目标数和主题开关取自当前 `scheme`。萨卡兹的思维负荷、界园的伺烛客和化境地块与对比表共用 `operator` 字段，锁定基准不改变当前值。这两个主题的电脑端由 `ScenarioOptions` 保留输出条件所需空间，`SkillNotes` 的行内摘要同时观察剩余空间和内容自然宽度，整行放下才可见。

**手机常用藏品**无当前主题的个人记录时显示空态。由 `RelicSection/relic-use.ts` 的 `noteRelicUse` 记录。退出藏品库时只记相对进入时新增的件，藏品页直接选入时记一次。改层数、勾选、停用和恢复不增加次数。`frequentRelics` 只排列当前主题和难度下的候选，次数多的在前，同次数按最近使用时间降序。

**重置**：底栏或标签旁的「重置」（`RelicSection/ResetButton.tsx`）调用 `resetInputs`。它不先弹窗确认，返回一个撤销用的函数，点提示条里的「撤销」就把页面和存档放回重置之前。先取关卡数据再动别的，取不到时什么都不变。加了新的用户输入，要同时想好存不存、重置清不清，并加进 `slices/gameDataSlice.ts` 的 `INPUTS`，不然撤销时放不回去。

**显示偏好和更新**：切换主指标不发请求。只有一个敌人时不重复显示主目标，没有技能总伤时退回可用指标。详细页的简洁切换不覆盖电脑端偏好。重新计算时，上一份数字只用于过渡，不能用来锁定、复制或记录试选前的结果。

**锁定对比**：`captureInputs` 按同一张 `INPUTS` 记下现在摆的一切，返回放回去的函数。锁定的基准（`uiSlice` 的 `baseline`）存三样：写成字的方案（`scheme/scheme.ts` 的 `describeScheme`）、当时的结果、这个函数。结果不再重算，不存本地：换到别的页面再回来还在，刷新就没了。哪里不一样由 `scheme/diff.ts` 比两份方案，加了新的用户输入也要写进 `describeScheme`，不然对比里看不出来、复制出去的文字里也没有。藏品库的「还原」用的是同一个函数。

## 7. 模块目录地图

模块根 `app/modules/Tool/DamageCalculator/`：

| 路径 | 一句话职责 |
|---|---|
| `calculator/CalcCenter.tsx` | 无渲染计算中枢：五段 analyze 编排、重算触发、localStorage 持久化 |
| `calculator/calculator.ts` | 计算总入口 `calculator`（按干员名分发）；`calculator_beta` 无调用点（遗留） |
| `calculator/index.ts` | barrel 导出 + `import.meta.glob` 干员实现自动注册 |
| `calculator/impls.ts` | 两张注册表：`implMap`（干员实现）与 `relicBlackboardMap`（独立黑板），及黑板取值工具 `getByKey` 系列 |
| `calculator/helper.ts` | `CalculatorHelper`：五段分析器、面板数值化、`print`/`printAdditionContext` 调试输出 |
| `calculator/buff-context.ts` | `BuffContext`：乘区分桶容器与手写 `clone()`（[02](02-buff-context-and-formulas.md)） |
| `calculator/expression-util.ts` | `ExpressionUtil`：干员/敌人属性合成公式（[02](02-buff-context-and-formulas.md)） |
| `calculator/stage-rune.ts` | 关卡词条中敌我属性类的专用解释器（[05](05-topic-spec-and-enemy-spec.md) 第 3.4 节） |
| `calculator/blackboard.ts` | 全部 `registerRelicBlackboard` 独立黑板注册（数十处）+ 干员/敌人两个通用黑板（[03](03-relic-adaptation-guide.md)） |
| `calculator/ast/` | 表达式树节点（`NumericLiteralNode`/`ExpressionGroupNode`）：求值、UI 公式渲染、tooltip 溯源三职合一 |
| `calculator/charImpl/` | 干员实现脚本，按职业分子目录，文件名=干员中文名（[04](04-char-impl-cookbook.md)） |
| `calculator/debug/` | `applyAnyRelics`/`printRelicsInfo`——名义调试代码，实际 `applyAnyRelics` 是 `initStore` 藏品置灰与通宝有效性判定的生产关键路径 |
| `calculator/simulate-core.ts`、`calculator/simulate/` | 废弃的逐帧模拟残骸，勿在其上开发（[08](08-simulate-and-legacy.md)） |
| `wasm.d.ts` | 从未接入的 WASM 类型残留（[08](08-simulate-and-legacy.md)） |
| `topics/` | 每主题一份声明式配置与难度解释器（[11](11-topic-config.md)） |
| `layout/` | 页面骨架，`CalculatorLayout` 控制结果栏和手机摘要的停靠位置，`Setup` 切换配置标签时保留输入，`PhoneNavbar` 只在手机计算器上替换站点导航，`media.ts` 订阅窗口分界变化，`use-page-update.ts` 在发布版前台每五分钟检查入口清单变化，`parts.tsx` 各区块共用的小件 |
| `OperatorSection/` | 左栏的干员配置（`OperatorConfig`）和选干员（`OperatorPicker`）；`ScenarioOptions` 是输出条件。右栏、手机摘要与详细页共用 `DamageResult` 和 `useComparison`，基准替换后的撤销在两处同步。现在是什么情况看 `result-state.ts`，分简洁（`ResultSimple`）、详细（`ResultDetail`）两版，后端算的和公式的先由 `result-view.ts` 换成同一个形状；`ResultCompare` 是方案对比；`ResultNotes`、`result-notices.ts` 是藏品件数、「未计入」和「计算假设」 |
| `scheme/` | 一套方案写成字、两套怎么比、复制出去的文字 |
| `EnemySection/` | 左栏的作战环境（`Environment`）和选中的敌人（`EnemyCard`）；切换关卡时清除上一名敌人的词条和插图。普通、紧急、领袖加强各是哪一关看 `stage-options.ts`；`EnemySpecSelector` 特殊词条配置表（[05](05-topic-spec-and-enemy-spec.md)） |
| `RelicSection/` | 手机和平板的 `RelicPage` 与支持列表、集中两种显示的藏品库 `RelicLibrary` 共用分类、卡片和 `relic-filter.ts`。电脑底栏 `FooterPanel` 与 Buff 一览 `BuffPanel` |
| `TopicSpecSection/` | 主题加成弹层：rogue_4～6 的专用面板，rogue_1～3 的通用面板（[05](05-topic-spec-and-enemy-spec.md)） |
| `DebugInfo/` | 仅 DEV 挂载的调试面板（[07](07-debugging.md)） |
| `utils.ts` | 通用黑板的全部名单与选择器：key 白名单、黑名单、局内名单、层数同步组等（[03](03-relic-adaptation-guide.md)） |
| `black-list.ts` | `DamageCalculatorSettings`：按干员登记公式路径没有实现的技能 |
| `skill-status.ts` | `skillStatus`、`isSkillSelectable`、`showsCharSpecs`：一个技能公式有没有实现、后端能不能算；技能下拉置不置灰、干员特殊配置摆不摆都看它 |
| `engine-api/`、`engine-client/` | 请求后端计算伤害：输入输出的类型、拼输入、发请求。说明在后端仓库 |
| `docs/` | 本文档目录（[阅读顺序](README.md)） |

模块外的紧密协作方：

| 路径 | 职责 |
|---|---|
| `app/stores/damageCalculatorStore.ts` + `app/stores/damageCalculator/` | 状态层：slices、`calcTypes.ts`（类型契约）、`calcConstants.ts`（初始值）、`calcUtils/`（关卡/藏品/干员预处理）、`localStorage.ts`（版本化持久化） |
| `app/stores/gameDataStore.ts` | 解包数据拉取与缓存（上游链路见 [数据管线 Runbook](../../../../../docs/data-pipeline.md)） |
| `app/types/gameData.ts` | `CalculatorInput`/`CalculatorOutput` 等契约（[06](06-data-schema.md)） |
| `test/DamageCalculator/` | 干员金值测试（`index.test.ts`，现状全红，见 [09-fixtures-and-baselines.md](09-fixtures-and-baselines.md)）；主题配置、关卡词条、藏品落点等回归测试（见 [11](11-topic-config.md) 第 6 节）；拼输入、发请求的测试 |

## 深入阅读

- 乘区定义、属性合成公式、新增乘区的三处同步：[02-buff-context-and-formulas.md](02-buff-context-and-formulas.md)
- 藏品/通宝接入与三级分发判定：[03-relic-adaptation-guide.md](03-relic-adaptation-guide.md)
- 干员实现写法与命名铁律：[04-char-impl-cookbook.md](04-char-impl-cookbook.md)
- 主题/敌人伪黑板语义：[05-topic-spec-and-enemy-spec.md](05-topic-spec-and-enemy-spec.md)
- 主题配置与数值来源：[11-topic-config.md](11-topic-config.md)
- 输入输出契约：[06-data-schema.md](06-data-schema.md)；术语对照：[术语表](../../../../../docs/glossary.md)
