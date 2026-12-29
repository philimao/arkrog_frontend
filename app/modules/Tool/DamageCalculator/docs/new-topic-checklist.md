---
last-verified: 2026-12-29
sources:
  - app/types/gameData.ts
  - app/stores/damageCalculator/calcTypes.ts
  - app/stores/damageCalculator/calcConstants.ts
  - app/stores/damageCalculator/localStorage.ts
  - app/components/VersionLocalStoarge.ts
  - app/stores/damageCalculator/slices/gameDataSlice.ts
  - app/stores/damageCalculator/slices/calculatorSlice.ts
  - app/stores/damageCalculator/slices/charSlice.ts
  - app/stores/damageCalculator/slices/enemySlice.ts
  - app/stores/damageCalculator/calcUtils/gameDataUtils.ts
  - app/stores/damageCalculator/calcUtils/savedTopic.ts
  - app/stores/damageCalculator/calcUtils/specItems.ts
  - app/modules/Tool/DamageCalculator/topics/index.ts
  - app/modules/Tool/DamageCalculator/topics/types.ts
  - app/modules/Tool/DamageCalculator/EnemySection/Environment.tsx
  - app/modules/Tool/DamageCalculator/EnemySection/EnemySpecSelector.tsx
  - app/modules/Tool/DamageCalculator/TopicSpecSection/TopicSpecSelector.tsx
  - app/modules/Tool/DamageCalculator/TopicSpecSection/TopicSpecTrigger.tsx
  - app/modules/Tool/DamageCalculator/calculator/CalcCenter.tsx
  - app/modules/Tool/DamageCalculator/calculator/helper.ts
  - app/modules/Tool/DamageCalculator/utils.ts
  - app/modules/Tool/DamageCalculator/RelicSection/RelicLibrary.tsx
  - app/modules/Tool/DamageCalculator/OperatorSection/OperatorConfig.tsx
  - app/modules/Tool/DamageCalculator/EnemySection/enemy-list.ts
  - app/modules/Tool/DamageCalculator/RelicSection/relic-filter.ts
  - test/DamageCalculator/topic-mechanics.test.ts
  - test/DamageCalculator/topic-difficulty.test.ts
---

# 新增肉鸽主题（rogue_N）扩展手册

接入一个新主题，主要工作是写一份主题配置 `topics/rogue_N.ts`：难度词条、逐层增幅、局外成长、关卡导航、主题机制都在里面。配置字段和写法见 [11-topic-config.md](11-topic-config.md)，本手册只列**步骤**和**配置之外仍要改的地方**。下文用 `rogue_7` 代指新主题。

> ⚠️ **编译器只能兜住一部分。**
> 给 `RogueTopic` 加成员后，不带断言的 `Record<RogueTopic, …>` 字面量会报错：`topics/index.ts` 的 `TOPIC_CONFIGS`、`utils.ts` 的 `ALL_TOPIC_TECHTREE_BUFF`、`TopicSpecSection/TopicSpecTrigger.tsx` 的 `triggerConfigs`。读存档时的专属字段、专用面板的组装分支都不会报错。仓库的 `pnpm typecheck` 本来就有存量错误，要看**新增**的错误，不要只看是否通过。

> ⚠️ **接入新主题不用动存档的版本号。** 加主题、加可选字段，旧存档照样能读。改了已有字段的意思或形状才要把 `localStorage.ts` 的版本号加 1，代价是大家存的练度和选择一起清空。

## 前置：后端数据先就位

主题数据来自后端 `/gamedata/bundle`（`topics` / `zones` / `stages`）和 `/gamedata/bundle-ext`（`relics` / `items`），重建流程见[数据管线 Runbook](../../../../../docs/data-pipeline.md)。

`calculatorSlice.ts` 的 `initStore` 会遍历 `topics` 里的全部主题，建立藏品映射，并把没有适配的藏品置灰，**不需要**为新主题改代码。主题下拉只列登记了配置的主题，所以数据先到、代码没跟上时，新主题不会出现在下拉里。

## 改动总览（按实施顺序）

| 序号 | 位置 | 要做什么 | 漏改的表现 |
|---|---|---|---|
| 1 | `app/types/gameData.ts` 的 `RogueKey`、`RogueTopic` | 联合类型与枚举各加一项 | 后续步骤无法进行 |
| 2 | `topics/rogue_7.ts`、`topics/index.ts` 的 `TOPIC_CONFIGS` | **写主题配置并登记** | 编译失败 |
| 3 | `utils.ts` 的 `ALL_TOPIC_TECHTREE_BUFF` | 加一行指向 `TOPIC_CONFIGS[…].techTree`，不要另写数值 | 编译失败 |
| 4 | `app/stores/damageCalculator/` 的 `calcTypes.ts`、`calcConstants.ts` | 状态类型、默认值 | 缺默认值：选中新主题时 `setRogueKey` 抛 TypeError，只见于控制台，下拉选不动 |
| 5 | `TopicSpecSection/TopicSpecTrigger.tsx` 的 `triggerConfigs` | 底栏入口的文案与背景图 | 编译失败 |
| 6 | `calcUtils/savedTopic.ts` 的 `usableInput`（有专属字段时） | 读存档时带上专属字段 | 刷新后专属字段回到默认值，无报错 |
| 7 | 专用面板（仅当通用面板不够用） | 见第 7 步，共七处 | 弹层空白、入口不出现，或**选了却不参与计算** |
| 8 | 主题特例，见第 8 步 | 按需 | 见各项 |
| 9 | 藏品适配 | 见[藏品接入手册](03-relic-adaptation-guide.md) | 藏品置灰 |
| 10 | 测试与文档 | 见第 10 步 | 之后的数据更新没有报警 |

主题下拉、难度档数、层数选项、区域分区、默认层数都读配置，不用改组件。

## 1. 类型

`RogueKey` 标了 `@deprecated`，但 `stages`、`relicDataMap` 等状态的键仍在用它，两边都要加。

## 2. 主题配置

按 [11-topic-config.md 第 8 节](11-topic-config.md#8-接入新主题)的步骤做：先生成夹具，再抄难度与局外成长，核对叠加方式，填导航，最后补来源注释。

配置是数值正确性影响最大的一步，词条漏写没有测试会报警，要逐条对照难度文案。

## 3. 科技树汇总视图

`ALL_TOPIC_TECHTREE_BUFF` 只是供下拉使用的汇总，数据在主题配置的 `techTree` 里。

## 4. 状态与默认值

1. **`calcTypes.ts` 的 `RogueInput`**：按主题逐个声明。没有专属字段就用 `RougeTopicInput`；有的话参照 rogue_4～6 展开并追加。
2. **`calcConstants.ts` 的 `initialCalcGameDataState.rogueInput`**：加默认条目。
   - 惯例是最高难度与点满的局外成长。
   - `tech` 必须等于配置里某个 `label`，否则科技树静默不加成。`topic-difficulty.test.ts` 的配置自检会查这一项和难度上限。
   - `zone` 要真实存在，`layer` 与它对应。

存档的类型（`localStorage.ts` 的 `SavedTopic`）直接用 `RogueInput`，换主题时 `setRogueKey` 整份换成默认值，这两处都不用改。

> 既有拼写就是 **Rouge**（`rougeTopic`），文件名是 `VersionLocalStoarge.ts`。沿用，不要顺手改。

## 5. 底栏入口

`triggerConfigs` 写 `text` 和 `background`；没有图片时 `background` 留空字符串。配置里写了 `mechanics` 的主题会自动显示入口和已选节点。

既没有 `mechanics` 也没有专用面板的主题不显示入口，但 `triggerConfigs` 仍要写。

## 6. 读存档

存的时候 `rogueInput` 里这个主题的字段全都会存，不用改。读的时候 `calcUtils/savedTopic.ts` 的 `usableInput` 逐项核对，**有专属字段的要在它的 `switch` 里加一段**，漏了刷新后会回到默认值。再在 `test/DamageCalculator/saved-topic.test.ts` 的 `SCENES` 里加一种情形。

存什么、什么时候读，见[模块 01 第 6 节](01-architecture.md#6-特殊分支与已知现状)。

## 7. 主题机制

**优先用通用面板**：在配置里写 `mechanics` 即可，写法见 [11-topic-config.md 第 4 节](11-topic-config.md#4-主题机制mechanics)。它不支持图标、按难度变化的分级数值、层数输入。

需要这些能力时做专用面板，参照 `Rogue6Selector`，要改的地方有：

1. `components/Rogue7Selector.tsx`：在 `useEffect` 里把配置加工成 `ITopicSpecItem[]` 写入 store。
2. `calcTypes.ts` 与 `calcConstants.ts`：spec items 数组、选中状态字段、action 签名与初始值。
3. `gameDataSlice.ts`：对应的 action。列表的用 `rebuildList`；并在 `calcUtils/specItems.ts` 的 `SPEC_LISTS` 里登记，不然停用、层数在换难度和刷新后会丢，重置时也清不掉。
4. `TopicSpecSelector.tsx` 的 `switch`：加 `case`。
5. `TopicSpecTrigger.tsx`：`allowedRogueKeys` 加主题，并为每个 spec items 列表加一段 `TopicSpecTriggerNode`。
6. `CalcCenter.tsx` 的 `topicSpecItems`：加组装分支。**漏掉时界面显示已选中，但效果不参与计算，也没有报错。**
7. `calcUtils/savedTopic.ts` 的 `usableInput`：读存档时带上专属字段。

选择器组件必须保持常驻挂载，原因见 [05-topic-spec-and-enemy-spec.md](05-topic-spec-and-enemy-spec.md)。

新效果如果需要**新的 analyze 步骤**，`CalcCenter` 的两个 useEffect 都要加，见 [01-architecture.md](01-architecture.md)。

## 8. 按需改动的主题特例

| 位置 | 现有例子 | 什么时候需要 |
|---|---|---|
| `CalculatorHelper.analyzeRogueDifficulty` | rogue_4 的思绪混乱 | 难度效果读的是用户选项，不是难度等级 |
| `EnemySection/EnemySpecSelector.tsx` 的 `EnemySpecConfigs` | 特雷西斯的距离减伤 | 领袖有随战况变化的减伤或倍率 |
| `slices/enemySlice.ts` 的 `setEnemyData` | rogue_4 给所有敌人追加年代印痕 | 整个主题共用的敌人状态 |
| `calcUtils/gameDataUtils.ts` 的 `getStageList` | 无效关卡、rogue_6 的 DLC 关卡折叠、行商关排序 | 有占位关、重复关或版本替换关 |
| `calcUtils/gameDataUtils.ts` 的 `handleUpdateStageId` | rogue_4 带船关自动带上阿纳萨 | 关卡固定携带某件藏品 |
| `EnemySection/enemy-list.ts` 的 `ignoreEnemyNames` / `ignoreEnemyIds` | 年代印痕、受符 | 敌人列表里有不能打的占位单位 |
| `OperatorSection/ThemeSwitches.tsx` 与 `CharInput` | rogue_5 的伺烛客、化境地块 | 有干员级开关；存档的 `charStates` 类型与保存 effect 也要加字段 |
| `RelicSection/relic-filter.ts` 的 `TOPIC_TAGS`、`MATCHERS` | rogue_4「美愿」、rogue_5「化境」「伺烛」 | 想要主题专属的藏品筛选标签 |
| `utils.ts` 的各组 `*_layer_sync` | 伺烛客系列 | 同系列藏品的层数要联动 |

这些位置都登记在[版本敏感硬编码清单](version-sensitive-hardcode.md)的维护范围内，新增后同步登记。

## 9. 藏品适配

新主题刚接入时，没有适配的藏品置灰是预期行为。按[藏品接入手册](03-relic-adaptation-guide.md)的决策树逐个处理。**不要只看是否置灰**：能算出数值但打错对象的藏品不会置灰。

## 10. 测试与文档

- 测试要扩的地方见 [11-topic-config.md 第 8 节](11-topic-config.md#8-接入新主题)。有两处名单写死了主题，新主题命中时必须改：`topic-mechanics.test.ts` 的通用面板主题名单、`topic-difficulty.test.ts` 的「仅限该难度」名单。
- 在 [11-topic-config.md](11-topic-config.md) 第 5 节补来源与证据等级，在 [version-sensitive-hardcode.md](version-sensitive-hardcode.md) 登记新增硬编码，没建模或存疑的写进 [known-issues.md](known-issues.md)。
- 改了黑板注册或 `utils.ts` 名单时重跑 `pnpm docs:gen:damage-calculator`。
- 在浏览器里确认：切到新主题不报错；每个区域都能选到关卡；调难度和层数时敌人面板跟着变；选中的主题机制出现在 Buff 一览里。
