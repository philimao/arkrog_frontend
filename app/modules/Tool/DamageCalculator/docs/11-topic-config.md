---
last-verified: 2026-12-26
sources:
  - app/modules/Tool/DamageCalculator/topics/types.ts
  - app/modules/Tool/DamageCalculator/topics/index.ts
  - app/modules/Tool/DamageCalculator/topics/difficulty.ts
  - app/modules/Tool/DamageCalculator/topics/shared.ts
  - app/modules/Tool/DamageCalculator/topics/rogue_1.ts
  - app/modules/Tool/DamageCalculator/topics/rogue_2.ts
  - app/modules/Tool/DamageCalculator/topics/rogue_3.ts
  - app/modules/Tool/DamageCalculator/topics/rogue_4.ts
  - app/modules/Tool/DamageCalculator/topics/rogue_5.ts
  - app/modules/Tool/DamageCalculator/topics/rogue_6.ts
  - app/modules/Tool/DamageCalculator/EnemySection/enemyUtils.ts
  - app/modules/Tool/DamageCalculator/EnemySection/TopicSelector.tsx
  - app/modules/Tool/DamageCalculator/EnemySection/StageSelector.tsx
  - app/modules/Tool/DamageCalculator/TopicSpecSection/TopicSpecSelector.tsx
  - app/modules/Tool/DamageCalculator/TopicSpecSection/TopicSpecTrigger.tsx
  - app/modules/Tool/DamageCalculator/TopicSpecSection/components/GenericTopicSelector.tsx
  - app/modules/Tool/DamageCalculator/TopicSpecSection/components/generic-topic-spec-items.ts
  - app/modules/Tool/DamageCalculator/RelicSection/FooterPanel.tsx
  - app/modules/Tool/DamageCalculator/calculator/CalcCenter.tsx
  - app/modules/Tool/DamageCalculator/calculator/helper.ts
  - app/modules/Tool/DamageCalculator/calculator/blackboard.ts
  - app/modules/Tool/DamageCalculator/calculator/buff-context.ts
  - app/modules/Tool/DamageCalculator/utils.ts
  - app/stores/damageCalculator/slices/gameDataSlice.ts
  - test/DamageCalculator/gen-topic-fixtures.mjs
  - test/DamageCalculator/topic-difficulty.test.ts
  - test/DamageCalculator/topic-navigation.test.ts
  - test/DamageCalculator/topic-mechanics.test.ts
  - test/DamageCalculator/data/topic-unpacked.json
  - test/DamageCalculator/data/topic-navigation.json
---

# 主题配置

一个肉鸽主题在计算器里需要手工维护的数据，集中在 `topics/rogue_N.ts` 的一份 `TopicConfig` 里：难度词条、逐层增幅、局外成长、关卡导航、主题机制。解释这些数据的代码只有两处，对所有主题通用。

本文说明配置每个字段的语义、解释器怎么读、每个主题的数值从哪里来以及证据有多硬、上游更新后怎么核对。**具体数值不抄在这里，以 `topics/rogue_N.ts` 为准。** 接入新主题的完整清单见 [new-topic-checklist.md](new-topic-checklist.md)。

两组叫法先对齐：

- 「局外成长」就是界面和[术语表](../../../../../docs/glossary.md)里的「科技树」。各主题在游戏里另有名字，如幕后筹备、认知塑造、文化比较。
- 「逐层增幅」指每进入新的一层，敌人攻击力和生命值再乘一次 `1 + x%`。

> 路径约定：`topics/…`、`calculator/…` 等相对路径相对于模块根 `app/modules/Tool/DamageCalculator/`，`app/…`、`test/…` 相对于仓库根。

## 1. 配置与使用方

| 配置字段 | 使用方 | 决定什么 |
|---|---|---|
| `difficulty`、`techTree` | `topics/difficulty.ts` 的 `applyTopicDifficulty`，由 `CalculatorHelper.analyzeRogueDifficulty` 调用 | 写进 `BuffContext` 的难度加成 |
| `difficulty.max` | `topics/index.ts` 的 `getDifficultyOptions` | 难度下拉 N0～N{max} |
| `difficulty.perLayer.maxLayer` | `topics/index.ts` 的 `getLayerOptions` | 层数下拉的上限 |
| `techTree` | `utils.ts` 的 `ALL_TOPIC_TECHTREE_BUFF`（按主题汇总的视图，不存数据） | 科技树下拉 |
| `navigation` | `EnemySection/enemyUtils.ts` 的 `getNavOfZone`、`getDefaultLayerForZone`、`getDefaultLayerForStage` | 区域下拉、关卡归属、默认层数 |
| `mechanics` | `TopicSpecSection/components/GenericTopicSelector.tsx` | 通用主题机制面板 |

`topics/index.ts` 的 `TOPIC_CONFIGS` 登记全部主题。它是不带断言的 `Record<RogueTopic, TopicConfig>` 字面量，给 `RogueTopic` 加成员却不登记会编译失败。`getTopicConfig(topic)` 查不到时返回 `undefined`；主题下拉（`EnemySection/TopicSelector.tsx`）只列查得到配置的主题。

## 2. 难度：`difficulty` 与 `techTree`

### 2.1 字段

`TopicDifficultyConfig`：

| 字段 | 语义 |
|---|---|
| `name` | 难度名，不含等级，如「正式调查」。只用在公式的来源说明里 |
| `max` | 最高难度等级 |
| `perLayer.atk` / `perLayer.maxHp` | 逐层增幅，百分数，**下标就是难度等级**，长度必须是 `max + 1`。攻击和生命分开存，因为 rogue_2 从 N17 起两者不同 |
| `perLayer.maxLayer` | 参与计算的最高层，也是层数下拉的上限 |
| `perLayer: null` | 主题没有逐层增幅（目前只有 rogue_1），层数下拉按六层给，但层数不影响敌人 |
| `perLayerExclude` | 不吃逐层增幅的敌人 id。只管逐层增幅，不管词条 |
| `rules` | 难度词条 |

`DifficultyRule`（一条词条只写一个槽位；「攻击力和生命值 +N%」要拆成两条）：

| 字段 | 语义 |
|---|---|
| `from` / `only` | 从哪个等级起生效；`only: true` 表示只在这一个等级生效，用于低难度的减益 |
| `target` | `ALL` 全体敌人；`ELITE`、`BOSS`、`ELITE_BOSS` 按敌人的 `levelType` 判断；`{ ids }` 指定敌人；`OPERATOR` 我方全体 |
| `exclude` | 不吃这条词条的敌人 id |
| `slot` / `value` | 写入的槽位与数值。数值的填法由槽位决定，见 2.3 |
| `sumGroup` | 同类词条先相加的分组名，见 2.2 |
| `requiresTech` | 只有选了大于 1 的科技树档位才生效，用于随难度自动生效的成长节点 |
| `label` | 词条原文。解释器自动加上「难度名·等级 \| 」前缀 |

`TechTreeTier`：`label` 是查表键，也是存进 `rogueInput[topic].tech` 的值，必须能被 `parseFloat(label).toString()` 还原（写 `"1.20"` 会查不到）；`name` 是下拉文案；`buff` 是攻、防、生命各自的倍率。**`label` 不代表三项的数值**，例如 rogue_5 的 `1.2` 档生命是 1.24。

### 2.2 解释顺序

`applyTopicDifficulty` 原地写入传入的 `BuffContext`：

1. **局外成长**（`applyTopicTechTree`）。档位大于 1 时，把倍率换成增量写进 `relic_rune_mul.atk/def/max_hp`。档位查不到时只打一条 `console.error`，不加成，带 `requiresTech` 的词条也不生效。
2. **逐层增幅**（`applyPerLayer`）。第 L 层写入一个「`1 + x%` 连乘 L 次」的节点，**含第一层**。在 `perLayerExclude` 里的敌人跳过；百分数为 0 或下标越界时不写。
3. **难度词条**，按 `rules` 的书写顺序。没选敌人时，只写 `ALL` 和 `OPERATOR` 两类，供 Buff 一览预览。

层数由 `getPerLayerCount` 换算：超过 `maxLayer` 按 `maxLayer` 算，无法识别的值按 1 层算，没有逐层增幅的主题返回 0。

**`sumGroup`**：同一分组、同一槽位的词条先把 `value` 相加，再作为一个节点写入。连乘槽写入 `1 + Σ`，减伤槽写入 `Σ`。分组内的 `value` 一律填增量（0.05 表示 +5%），即使目标是连乘槽。目前只有 rogue_3 使用，因为它的词条规定「同类百分比效果叠加计算」；减伤槽取最大值，不先相加的话，领袖的三条 5% 只会得到 5%。

还有几类效果也跟难度有关，但不在 `rules` 里：

- rogue_4 的「思绪混乱」读用户选项 `thoughtLoad`，留在 `CalculatorHelper.analyzeRogueDifficulty`。
- rogue_4 N14 的年代印痕减伤是敌人特殊词条，门槛 14 写在 `EnemySpecSelector`、`enemySlice.ts` 的 `setEnemyData`、`gameDataSlice.ts` 的 `setRogueDifficulty` 三处，见 [05-topic-spec-and-enemy-spec.md](05-topic-spec-and-enemy-spec.md) 第 3.3 节。
- 年代、岁时、实托邦的档位和藏品的难度变体，见同篇第 4 节。

### 2.3 槽位、运算与填法

运算方式由 `calculator/buff-context.ts` 中 `BuffContext` 各节点的初始化决定。词条能写的槽位由 `DifficultyRuleSlot` 限定；写了不存在的槽位，解释器会抛错。

| 槽位 | 同槽多个来源怎么合并 | `value` 填什么 | 谁在用 |
|---|---|---|---|
| `in_game_buff_final_mul.enemy_atk` / `enemy_def` / `enemy_max_hp` / `enemy_move_speed` | 连乘 | 倍率，1.2 = ×1.2 | 逐层增幅与大多数词条 |
| `relic_rune_mul.enemy_atk` / `enemy_def` / `enemy_max_hp` | 以 1 为基数相加 | 增量，0.2 = +20% | 与藏品加算的词条：rogue_4 的年代之刺与饮泣之刺、rogue_5 的雕伥 |
| `relic_rune_mul.enemy_damage_resistance` | 取最大值 | 减伤比例，0.1 = 减伤 10% | 减伤词条 |
| `in_game_buff_add.enemy_magic_resistance` | 相加 | 加值 | rogue_2 的法抗 +10 |
| `in_game_buff_add.enemy_attack_speed` | 相加 | 加值 | rogue_2、rogue_5 的敌人攻速。这个槽位只出现在 Buff 一览里，敌人面板和伤害都不读它 |
| `relic_rune_mul.atk` / `def` / `max_hp` | 以 1 为基数相加 | 增量 | 局外成长与 rogue_3 的随难度成长节点 |

不同乘区之间相乘。敌人面板的合成（`CalculatorHelper.calculateEnemyAttr`）：

- 攻击、生命 = 基础 × 关卡 × 局外 × 最终乘算；防御在最终乘算之前先加 `in_game_buff_final_add.enemy_def`。
- 法抗 =（基础 + 直接加算）× 最终乘算，限制在 0～100。
- 减伤 = 1 −（1 − 局内减伤）×（1 − 局外减伤）。难度词条写在局外槽，所以同槽的多条词条、以及同样写局外槽的藏品之间取最大值，再与年代印痕这类局内减伤相乘合并。

## 3. 关卡导航：`navigation`

### 3.1 字段

| 字段 | 语义 |
|---|---|
| `bossZones` | 险路恶敌归哪个区域：区域 id → 关卡 id 中 `b` 后面的**序号**列表。序号不是层号，解包没有直接给出这层关系，只能手写。没登记的序号不会出现在常规层里 |
| `bossSuffix` | 区域名后追加的领袖名，纯展示 |
| `zoneLayer` | 区域的默认层数。不写时用缺省规则，见 3.2 |
| `zoneDisplayLayer` | 下拉里的层号。不写按顺序编号，`null` 不编号（隐藏层）。只影响显示，不影响计算 |
| `duelZoneIndexes` | 狭路相逢可以出现的常规区域序号，**从 0 起** |
| `extraZones` | 主题专属分区，排在常规层之后，自带匹配函数和层数规则 |
| `shopStages` | `ev` 关里哪些算诡意行商，其余归不期而遇。**不写表示全部 `ev` 关都算行商**，空数组表示一个都不算 |
| `stageZone` | 个别关卡强制归到某个分区，登记后只出现在那里 |
| `stageLayer` | 关卡自己的默认层，优先于分区的层数规则 |

`LayerPolicy` 有三种写法：`"keep"` 沿用当前层；`layer_N` 固定；`{ max }` 当前层超过上限时回落到上限，否则不变。

### 3.2 解释规则

`getNavOfZone` 依次生成三类分区：

1. **常规层**：区域 id 第二段含数字的才算（`zone_1`、`zone_2`……），所以传送门和深埋迷境不会混进来。普通和紧急作战按关卡 id 第三段归层。
2. **`extraZones`**。
3. **共用分区**：不期而遇、诡意行商、指点迷津。

传入该主题的全部关卡时，会去掉没有关卡的分区，界面走这条路径。`getStageList` 不传，此时保留全部分区。

常规层的**缺省默认层**：第 i 个区域（从 1 数）是第 i 层，第 7 个起是第 i−1 层。需要留意的结果：

| 主题 | 区域 | 默认层 | 由谁决定 |
|---|---|---|---|
| rogue_2 | `zone_7` 绀碧摇篮 | 4 | `zoneLayer`。隐藏层继承进入前所在的层，用户需要自己改 |
| rogue_3 | `zone_7` 永恒之尘 | 6 | `zoneLayer`。在远见之构才拿到维度流质时是第七层，用户需要自己改，依据见 [known-issues.md](known-issues.md) |
| rogue_4 | `zone_7` 逍遥兰若、`zone_8` 无终安息 | 6、7 | 缺省规则 |
| rogue_5 | `zone_7` 明灭顶、`zone_8` 来去处 | 6、7 | 缺省规则 |
| rogue_6 | `zone_7` 盲目者所见 | 6 | 缺省规则 |

选中分区时用 `getDefaultLayerForZone`：将被选中的关卡登记了 `stageLayer` 就用它，否则按分区规则。选中关卡时用 `getDefaultLayerForStage`：登记了就用，否则保持当前层。

## 4. 主题机制：`mechanics`

幻觉、回响、坍缩范式这类由用户按当局情况勾选的效果。写了 `mechanics` 的主题使用通用面板，目前是 rogue_1、rogue_2、rogue_3。**rogue_4、rogue_5、rogue_6 仍用各自的专用面板**（`Rogue4Selector`、`Rogue5Selector`、`Rogue6Selector`），数据不在主题配置里，见 [05-topic-spec-and-enemy-spec.md](05-topic-spec-and-enemy-spec.md)。

### 4.1 数据流

1. `TopicSpecSelector` 对没有专用面板的主题渲染 `GenericTopicSelector`，按 `mechanics` 画出分组和条目。
2. 点击条目调用 `generic-topic-spec-items.ts` 的 `toggleMechanic`，由 `toTopicSpecItem` 把条目包成 `ITopicSpecItem`，存进 store 的 `topicSpecItems`。
3. `CalcCenter` 取其中 `userActive` 的条目，交给 `CalculatorHelper.analyzeTopicSpec`，当作藏品走 `applyRelic` 的分发。
4. 底栏 `TopicSpecTrigger` 把已选条目画成节点，没有图标所以直接显示名称。点击节点切换 `userActive`，不会取消选择。

### 4.2 选择规则

- **分组上限** `max`：超出时挤掉该组最早选的。不写不限。大于 1 的，标题旁显示「已选 / 上限」。
- **难度门槛** `minDifficulty`：低于门槛不可选，名字旁写「N14 起」；调低难度后，`pruneMechanics` 会把不满足的已选条目去掉。
- **切换主题**：`setRogueKey` 清空 `topicSpecItems`，`pruneMechanics` 也会去掉不属于当前主题的条目。
- **底栏「清空」**：清空已选藏品和 `topicSpecItems`。专用面板的选中状态不在 `topicSpecItems` 里，不受影响。
- `buffs` 为空的条目只作展示，不可选，标「未计入」。
- 选中的、停用的都写进本地存档，刷新后按原来的先后重新选一遍；那时已经选不了的跳过。

### 4.3 `buffs` 的写法

写法与解包里的藏品 buff 相同，分发规则见 [03-relic-adaptation-guide.md](03-relic-adaptation-guide.md)。与难度词条的填法不同，注意区分：

| 目标 | `buff.key` | 数值 |
|---|---|---|
| 我方百分比 | `char_attribute_mul` | 增量，0.5 = +50% |
| 我方加值 | `char_attribute_add` | 加值 |
| 敌方攻、防、生命、移速 | `enemy_attribute_mul` | 倍率，1.1 = ×1.1 |
| 敌方攻速、法抗 | `enemy_attribute_mul` | 加值 |

`topics/shared.ts` 提供的辅助：

| 符号 | 用途 |
|---|---|
| `enemyBuff` | 对全体敌人生效 |
| `enemyBuffFor` | 只对指定级别生效。级别选择器一条 buff 只能写一个，所以每个级别拆一条 |
| `forNonBoss` | 普通和精英 |
| `entryEmpowerBuffs` | rogue_1 N14 与 rogue_2 N18 共用的「登场强化」 |
| `TOPIC_ENEMY_DAMAGE_RESISTANCE` | 独立黑板 key：敌人局内减伤，可用 `selector.enemy_level_type` 限定级别，写入 `in_game_buff_final_mul.enemy_damage_resistance` |
| `CHAR_ATTRIBUTE_FINAL_SCALER` | 独立黑板 key：干员攻击力最终乘算，写入 `in_game_buff_final_mul.atk`。值填倍率，写入时减 1；该槽以 1 为基数**相加**，不是连乘 |
| `COUNTED_OBJECT_ENEMIES` | 器物类敌人（生命值就是受击次数），供 rogue_4、rogue_5 的例外名单使用 |

两个黑板 key 在 `calculator/blackboard.ts` 里用字面量注册，文件末尾比对字面量与常量，不一致会在加载时抛错。

### 4.4 面板上的字

`description` 照抄解包原文，自己写的只有下面三种，都要短，规则见[模块 03 的 5.7 节](03-relic-adaptation-guide.md#57-界面上能写什么)。什么时候出现、数值从哪里来，写进配置文件的注释。

| 字段 | 写什么 | 显示在哪里 |
|---|---|---|
| `note` | 原文没写的数值，如「+10%」 | 原文下面的蓝字 |
| `uncounted` | 原文里有、但没有算进去的几样，如「生命、防御」。分组也能写：影响结果、但没有列出来的几种 | 黄色「未计入」后面 |
| `hint` | 选上是按什么情况算的，原文看不出来时才写，如「按当前敌人触发了算」 | 名字旁的问号 |

## 5. 数值来源与证据等级

### 5.1 三类来源各能证明什么

| 来源 | 能证明 | 不能证明 |
|---|---|---|
| **解包**：上游 ArknightsGameData 提交 `c9e02612f`（80.2.0，资源 26-12-16）的 `excel/roguelike_topic_table.json` | 难度档数、逐层增幅、局外成长合计、词条原文 | 词条之间怎么叠；文案只写「提升」时是多少；险路恶敌在第几层 |
| **prts.wiki**：各主题页的难度表与区域一节，2026-12-23 | 叠加方式、解包缺的数字、例外名单、区域层级 | 二手来源，没有逐项确认 |
| **tomimi.dev**：关卡页敌人面板，2026-12-23 | 具体难度、层数下的敌人数值，间接验证叠加方式 | 二手来源；只覆盖读过的几格 |

用到的解包字段：

| 内容 | 字段 |
|---|---|
| 词条原文 | `details.rogue_N.difficulties[].ruleDesc`，只取 `modeDifficulty === "NORMAL"` |
| 逐层增幅 | 同上的 `addDesc` |
| 局外成长 | rogue_1～3 是 `customizeData.rogue_N.developments[].buffDisplayInfo`，rogue_4 起在 `commonDevelopment` 下；按 `enrollId` 分批求和 |
| 成长节点的难度门槛 | `developmentsDifficultyNodeInfos[].enableGrade` |
| 主题机制 | 各主题不同，见 `topics/rogue_N.ts` 中 `mechanics` 上方的注释 |

### 5.2 各主题

下表的「解包」一列都由 `topic-difficulty.test.ts` 的「配置与解包一致」核对，不再逐行写。

| 主题 | 解包 | prts.wiki | tomimi.dev 读数（已写成用例） |
|---|---|---|---|
| rogue_1 | 难度词条、成长合计；`addDesc` 全部没有逐层增幅 | 难度表没有「敌人难度」列，与解包互相印证；幻觉的数值；险路恶敌所在层 | 「与虫为伴」，高普尼克 N0、N4、N5、N15，源石虫·α N15 |
| rogue_2 | 词条、逐层增幅（N17、N18 攻击与生命的区别来自 `addDesc`）、成长两批；主题机制的文案与数值 | 同类百分比叠乘；绀碧摇篮不再提升、继承进入前的层 | 「蓄水池」第一层，高普尼克 N0、N3、N12、N15、N18 |
| rogue_3 | 词条、逐层增幅、成长、三个成长节点的门槛；密文板与坍缩范式 | 同类百分比相加；永恒之尘通常在通过第 5 层后进入 | 「坍缩体的午后」第四层 N15，四种敌人，含减伤 |
| rogue_4 | 词条、逐层增幅、成长两批 | N14、N15 的数字；N0～N2 的减益；器物类例外；无终安息标为层级 7 | 「不容拒绝」第六层 N3、N15，领袖；「圣城」第六层，领袖 N0、N4、N13～N15；「朝谒」第五层，特雷西斯与精英 N0～N18（证明指定敌人的词条与通用词条是连乘） |
| rogue_5 | 词条、逐层增幅、成长两批 | N14、N16、N17 的数字；N0、N1 的减益；例外名单 | 「破岁阵祀」第五层，精英与领袖 N0、N3、N4、N5、N11、N15、N18；铁矛头与黄铜镜；「山海必争」第四层，便符（证明它不吃逐层增幅）与普通、精英敌人 N0、N3、N4、N18 |
| rogue_6 | 词条、逐层增幅、成长 | N13～N15 的数字；N0～N3 的减益 | 「畸症」第六层，玻利瓦尔（领袖）与空值体（普通）N0、N3、N4、N5、N8、N10、N13、N14、N15 |

低难度的「仅限该难度」减益（rogue_4 的 N0～N2、rogue_5 的 N0～N1、rogue_6 的 N0～N3）在解包里没有文案，配置注释写的来源是游戏内难度面板，与 wiki 一致。

### 5.3 证据偏弱或待核

下面这些没有足够证据，当前口径、分歧和影响都写在 [known-issues.md](known-issues.md) 的「主题适配的口径与待核项」一节：

- 默认层数：rogue_4「不容拒绝」、rogue_5 来去处。tomimi 对「不容拒绝」的用例跑在第六层，**证明不了第七层**。
- 叠加方式：rogue_3 随难度的 +3%。
- 是否生效：rogue_1 N10 的敌人 +15%。

另有两类数据只有单一或二手来源，目前没有发现矛盾：

- rogue_1 幻觉的数值只来自 wiki，解包只有定性文案。
- rogue_1～3 的 `stageLayer` 来自 tomimi 标注的可出现层，取其中最低的一层，用户可以自己改层。

没有建模的词条列在各 `topics/rogue_N.ts` 的文件头，rogue_4 的在 [known-issues.md](known-issues.md)。

## 6. 测试各防什么

| 测试 | 防什么 | 防不住什么 |
|---|---|---|
| `topic-difficulty.test.ts` 新旧对照 | rogue_4～6 相对旧实现出现未登记的变化。穷举难度、层、档位、敌人，与 `legacy/analyzeRogueDifficulty.legacy.ts` 逐槽比较；有意的改动登记在 `INTENDED_CHANGES`，登记了却没命中也会失败 | 旧实现本来就错的地方；`INTENDED_CHANGES` 只管哪里允许不同，不管新值对不对 |
| 同文件「配置自检」 | 数组长度、档位键、槽位不存在、敌我写反、默认值越界、默认层不在下拉里 | 数值本身 |
| 同文件「校正后的数值」「手算用例」 | 锁定具体数值和叠加方式 | 没写到的词条 |
| 同文件 tomimi 对照 | 用第二来源锁定几格面板读数 | 没读过的难度和层 |
| 同文件「配置与解包一致」 | 档数、逐层增幅、成长合计、成长节点、档位门槛与夹具不符 | 词条出处只比较文案的公共片段（不少于 6 个字），且跳过 `only` 与 `requiresTech`；**数值、对象、槽位写错它不报** |
| `topic-navigation.test.ts` | 关卡没有分区收录、重复收录、空分区、登记了不存在的 id；rogue_4～6 与 `legacy/enemyUtils.nav.legacy.ts` 的归属和默认层对照，例外登记在 `INTENDED_MEMBERSHIP` 等名单 | `stageLayer` 的层号对不对 |
| `topic-mechanics.test.ts` | 条目的 buff 写错键名而静默失效；分组上限、难度门槛、换主题清理；面板上多出原文和 4.4 节那几种以外的字 | 上游改了机制数值，夹具里没有这部分解包数据 |

`legacy/` 是冻结副本，不要修改。

## 7. 游戏更新后怎么核对

1. **重新生成夹具**，在仓库根执行：

   ```bash
   node test/DamageCalculator/gen-topic-fixtures.mjs <gamedata 根目录> "<数据版本说明>"
   ```

   - 根目录是含 `excel/roguelike_topic_table.json` 的那一层。
   - 只接受上游 ArknightsGameData 的字符串枚举编码。`modeDifficulty` 不是字符串时脚本拒绝生成并退出，数字枚举的解包仓不能用。
   - 会覆盖 `test/DamageCalculator/data/` 下的 `topic-unpacked.json` 与 `topic-navigation.json`。区域按描述去重，规则与后端相同；后端改了去重规则，脚本要跟着改。
2. **跑测试**：`pnpm test test/DamageCalculator/topic-`。
3. **按失败位置改配置**：
   - 「配置与解包一致」失败：改 `max`、`perLayer`、`techTree`，或补新词条。
   - 「每个关卡都被某个分区收录」失败：补 `bossZones`、`extraZones` 或 `stageZone`；确认是占位关才加进 `UNLISTED_STAGES`。
   - 新旧对照失败：确认改动正确后登记到 `INTENDED_CHANGES`，写明依据。
4. **人工核对测试看不到的部分**：
   - 夹具 diff 里 `ruleDesc` 的变化。新增一条没有登记的词条时，**没有测试会报警**。
   - 解包只写「提升」的数字、低难度减益、例外名单、主题机制的数值。逐项位置见 [version-sensitive-hardcode.md](version-sensitive-hardcode.md)。
   - 新关卡的 `stageLayer`。
5. **给改过的数值加锁定用例**。能拿到第二来源的读数时，用具体面板值，写明关卡、敌人、难度、层数和日期。

## 8. 接入新主题

配置部分的步骤如下；类型、默认值、存档等散点见 [new-topic-checklist.md](new-topic-checklist.md)。

1. 用含新主题的数据重新生成夹具，从中抄 `difficulty` 与 `techTree`。
2. 对照难度表确认叠加方式：叠乘就逐条独立写；相加就用 `sumGroup`。
3. 新建 `topics/rogue_N.ts`，文件头写清每类数值的来源和没有建模的词条，登记到 `TOPIC_CONFIGS`。
4. 填 `navigation`，直到 `topic-navigation.test.ts` 对该主题全部通过。
5. 主题机制能用藏品 buff 表达、不需要图标或分级，就写 `mechanics`；否则做专用面板。
6. 扩测试：
   - `topic-difficulty.test.ts`：配置自检和解包一致性会自动覆盖新主题。自己加手算用例与第二来源读数；有 `only` 词条时，补「仅限该难度」用例里的名单。
   - `topic-navigation.test.ts`：全主题用例自动覆盖，自己加归属和默认层用例。
   - `topic-mechanics.test.ts`：用了通用面板时，把主题加进「只有 rogue_1 / 2 / 3 用通用面板」的名单，并加数值用例。
7. 在第 5 节补上来源与证据等级。
