---
last-verified: 2026-12-25
sources:
  - app/modules/Tool/DamageCalculator/EnemySection/EnemySpecSelector.tsx
  - app/modules/Tool/DamageCalculator/EnemySection/enemyUtils.ts
  - app/modules/Tool/DamageCalculator/TopicSpecSection/components/use-rogue5-topic-spec-items.ts
  - app/modules/Tool/DamageCalculator/calculator/charImpl/狙击/维什戴尔.ts
  - app/modules/Tool/DamageCalculator/calculator/charImpl/近卫/司霆惊蛰.ts
  - app/modules/Tool/DamageCalculator/calculator/CalcCenter.tsx
  - app/modules/Tool/DamageCalculator/calculator/stage-rune.ts
  - app/modules/Tool/DamageCalculator/calculator/impls.ts
  - app/modules/Tool/DamageCalculator/calculator/blackboard.ts
  - app/modules/Tool/DamageCalculator/calculator/buff-context.ts
  - app/modules/Tool/DamageCalculator/calculator/expression-util.ts
  - app/modules/Tool/DamageCalculator/calculator/helper.ts
  - app/modules/Tool/DamageCalculator/OperatorSection/result-view.ts
  - app/modules/Tool/DamageCalculator/topics/shared.ts
  - app/modules/Tool/DamageCalculator/topics/rogue_1.ts
  - app/modules/Tool/DamageCalculator/topics/rogue_3.ts
  - app/modules/Tool/DamageCalculator/topics/rogue_4.ts
  - app/modules/Tool/DamageCalculator/topics/rogue_5.ts
  - app/modules/Tool/index.tsx
  - app/stores/gameDataStore.ts
  - app/stores/damageCalculator/slices/calculatorSlice.ts
  - app/stores/damageCalculator/slices/gameDataSlice.ts
  - app/stores/damageCalculator/slices/relicSlice.ts
  - app/stores/damageCalculator/localStorage.ts
  - app/stores/damageCalculator/calcUtils.ts
  - app/stores/damageCalculator/calcUtils/calculatorUtils.ts
  - app/components/VersionLocalStoarge.ts
  - test/DamageCalculator/index.test.ts
  - test/DamageCalculator/data/topic-unpacked.json
  - test/DamageCalculator/data/relic-routing.json
  - test/DamageCalculator/reports/dlc2-relics-coppers.md
  - app/modules/Tool/DamageCalculator/utils.ts
  - yarn.lock
  - pnpm-lock.yaml
  - app/modules/Tool/DamageCalculator/OperatorSection/OperatorAttributes.tsx
  - app/modules/Tool/DamageCalculator/calculator/charImpl/近卫/银灰.ts
---

# 已知问题登记簿

本文是伤害计算器模块的已知问题单一登记处：数据笔误、行为缺陷、主题适配的口径与待核项、工程债四类。每条的核实日期见「确认状态」一栏；标「待核」的条目写明了卡在哪里。

**干员脚本（`calculator/charImpl/`）里的问题不在这里逐条登记**：伤害由后端计算，脚本只在后端给不出数时顶上。

## 维护约定

1. **修复后同 PR 销项**：修掉某条问题的 PR 必须同时删除（或更新）本表对应行，不允许"先修代码、回头再改文档"。
2. **自动化验证对账前必读**：[10-relic-buff-verification.md](10-relic-buff-verification.md) 设计的 buff 量自动验证会拿计算结果与游戏内/解包数值对账。**本表"数据笔误"一节的存量笔误会让对应项的验证永远对不上**——在对账报告里看到这些项报红时，先来本表查是否已知，不要当作新问题重复排查；反过来，修复笔误后金值基线也要同步更新（见 [09-fixtures-and-baselines.md](09-fixtures-and-baselines.md)）。
3. 处置定性三种取值：**bug 待修**（应该修，没人反对）；**设计如此**（有意为之，链接对应 ADR 或正文文档）；**待决策**（修不修、怎么修需要人拍板）。

## 一、数据笔误

手抄数据与游戏实际数值不符的条目。这些值都在版本敏感硬编码清单（[version-sensitive-hardcode.md](version-sensitive-hardcode.md)）覆盖的文件里，属于"抄错了"而非"过期了"。

| 症状 | 位置（路径 + 符号） | 确认状态 | 影响 | 处置定性 |
|---|---|---|---|---|
| 怪葫芦「源石锭」的「24」一档，key 写成 `1.2`（前后档位依次是 0/3/6/…/21/27/30，唯独此档不是 24） | EnemySection/EnemySpecSelector.tsx 的 `EnemySpecConfigs`，`enemy_2106_dyremy` 条目 | 已确认（2026-06-11 源码核实） | `apply(key)` 按 `Number(key) * 0.05` 计算加成：选「24」时生命/攻击实际只 +6% 而非 +120% | 已改（2026-12-25），`enemy-specs.test.ts` 锁住每一档 |
| 岁时"寅诗"第一档黑板 key 写成 `enemy_damage_`，第二、三档为 `extra_damage` | TopicSpecSection/components/use-rogue5-topic-spec-items.ts 的 `WRATH_CONFIG`，`rogue_5_wrath_7` 条目 | 已确认（2026-06-11 源码核实） | `functionDesc` 按 `extra_damage` 查值，第一档描述渲染为"造成 undefined% 额外伤害"。该条目当前 `disabled: true` 不参与计算，所以目前只是 UI 文案错误；但将来启用计算前必须先修此 key，否则第一档效果直接丢失 | bug 待修（补全为 `extra_damage`） |
| rogue_5 科技树 `1.2` 档的生命倍率是 `1.24`，而攻、防是 1.2，看起来像笔误 | topics/rogue_5.ts 的 `techTree` | **已确认不是笔误**（2026-12-23）：解包成长节点求和，基础批次是攻 20、防 20、生命 24；拓展Ⅱ再加攻 6、防 10、生命 16，对应 `1.26` 档的 1.26 / 1.3 / 1.4。夹具见 test/DamageCalculator/data/topic-unpacked.json | 数值正确。`label` 只是查表键，不代表三项数值 | 设计如此（`topic-difficulty.test.ts` 的「局外成长档位等于成长节点的合计」会守住它） |
| 岁时"申铸"第一档的第一条 buff 同时写了 `atk` 与 `max_hp`，和第二条 buff 的 `max_hp` 重复 | TopicSpecSection/components/use-rogue5-topic-spec-items.ts 的 `WRATH_CONFIG`，"申铸"条目 | 已确认（2026-12-23 源码核实） | 难度 6 以下选中时，化物敌人的生命是 ×1.21 而不是 ×1.1 | bug 待修（删掉第一条里的 `max_hp`） |

## 二、行为缺陷

代码逻辑与预期行为不符、或会产出错误/不稳定结果的条目。

| 症状 | 位置（路径 + 符号） | 确认状态 | 影响 | 处置定性 |
|---|---|---|---|---|
| 维什戴尔一技能 `case "skchr_wisdel_1"` 是空块且无 `break`，直接 fall-through 进二技能分支；三技能 `case "skchr_wisdel_3"` 同为空块（落出 switch） | calculator/charImpl/狙击/维什戴尔.ts 的 `calculator` switch | 已确认（2026-06-11 源码核实） | 选一技能时输出的是二技能"饱和复仇"的倍率/SP/周期数值；选三技能时技能段全 0、只剩普攻段。两者均无注释佐证是有意复用 | bug 待修（实现一/三技能，或显式注释 + 在 UI 禁选；实现规范见 [04-char-impl-cookbook.md](04-char-impl-cookbook.md)） |
| 司霆惊蛰二技能循环内用 `Math.random() < talent1Prob` 采样天赋落雷，同一循环里落雷叠层却用期望值（`Math.floor(talent1Prob * blockCount * time)`）——一个实现里期望与采样混用 | calculator/charImpl/近卫/司霆惊蛰.ts 的 `calculator`，`skchr_leizi2_2` 分支 | 已确认（2026-06-11 源码核实） | 同一输入每次计算结果不同；无法纳入金值基线/快照测试。本模块对概率天赋的约定是期望化（见 [adr/0002-expectation-formula-vs-frame-simulation.md](adr/0002-expectation-formula-vs-frame-simulation.md)），若必须采样应接入冻结种子的 PRNG（见 [adr/0006-exact-golden-values-and-frozen-prng.md](adr/0006-exact-golden-values-and-frozen-prng.md)） | bug 待修（期望化该项伤害） |
| 独立黑板未注册 key 静默 no-op：`getRelicBlackboard` 查不到注册时返回 `{ isActive: () => true, apply() {} }`，`console.warn` 整行被注释；buff 黑板缺 `key` 词条时缺省键为 `"char"` 且带 `TODO` 注释 | calculator/impls.ts 的 `getRelicBlackboard` | 已确认（2026-06-11 源码核实） | 新藏品/通宝注册 key 拼错或漏注册时，"看似生效实际无任何效果"，无报错、无日志、不进 `invalidRelics`——本模块最危险的静默失败模式 | 待决策（恢复告警 vs 靠自动验证兜底；判定流程见 [03-relic-adaptation-guide.md](03-relic-adaptation-guide.md)，自动对账见 [10-relic-buff-verification.md](10-relic-buff-verification.md)） |
| `resetStore` 是空操作：函数体只剩 `console.log("resetStore")`，真正的 `set(() => initialCalculatorState, ...)` 被注释 | stores/damageCalculator/slices/calculatorSlice.ts 的 `resetStore`；调用方为 modules/Tool/index.tsx 的 `ToolIndexWrapper`（卸载时调用） | 已确认（2026-06-11 源码核实） | 离开 `/tool` 路由后 store 状态不重置，再次进入时叠加在残留状态上；与 CalcCenter 模块级 `localStateInited` 单次恢复标志耦合，路由往返/HMR 行为依赖隐式状态 | 待决策（注释无说明，可能是为保住用户配置而有意禁用，也可能是调试遗留） |
| `debugRelic` 硬编码常开（`export const debugRelic = true`） | calculator/helper.ts 的 `debugRelic` | 已确认（2026-06-11 源码核实） | 生产环境每次计算对每个藏品输出 `console.groupCollapsed` 日志；自动化测试时产生大量噪音。另注意 `commonCharRelicBlackboard.isActive` 的 catch 分支日志不受此开关控制（见 [07-debugging.md](07-debugging.md)） | bug 待修（改为可配置开关，默认关闭） |
| 模组天赋/特性加成被注释：`analyzeChar` 中 `uniEquip.attributeBlackboard`（基础属性）生效，但 `uniEquip.parts`（特性/天赋 candidates）整段注释，尾注 `TODO 暂时由计算脚本固定写死这部分加成` | calculator/helper.ts 的 `CalculatorHelper.analyzeChar` | 已确认（2026-06-11 源码核实） | 模组的特性/天赋数值改由各干员实现在 `applyTalent` 里手抄（如 charImpl/近卫/银灰.ts）；新干员适配容易漏算模组，上游模组数值变更不会自动反映（已登记进 [version-sensitive-hardcode.md](version-sensitive-hardcode.md)） | 设计如此（暂行约定，见 [04-char-impl-cookbook.md](04-char-impl-cookbook.md)；何时改回数据驱动待决策） |
| `stage_rune_mul` 的敌方三个键（`enemy_atk` / `enemy_def` / `enemy_max_hp`）没有写入者，恒为 1；我方三个键（`atk` / `def` / `max_hp`）由关卡词条写入，是有效乘区 | calculator/buff-context.ts 的 `IBuffContext.stage_rune_mul`；写入方是 calculator/stage-rune.ts 的 `applyStageAttributeRune` | 已确认（2026-12-23 全仓库检索核实） | 容易误以为敌方关卡词条走这里；实际写在 `in_game_buff_final_mul` 等乘区。若有人往敌方键写数据，expression-util.ts 的 `common_enemy_expression` 会丢掉「本关」那一段，面板与计算结果分叉 | 待决策（删除敌方三键或接通；删除需同步改 `clone` 与 expression-util.ts） |
| `CalculatorOutput.logs` 恒为空数组：仅在 `createCalculatorOutput` 初始化，全仓库无写入；UI 侧也不读它 | calculator/helper.ts 的 `CalculatorHelper.createCalculatorOutput`；OperatorSection/result-view.ts 的 `formulaView` | 已确认（2026-06-11 全仓库检索核实） | 输出契约带一个永远无内容的字段，误导消费方；真正的"运算过程"是 console 输出 | 待决策（删字段或接入日志；契约见 [06-data-schema.md](06-data-schema.md)） |
| 本地存档只恢复主题和干员。区域、关卡、层数、难度、科技树、藏品都回到默认值 | calculator/CalcCenter.tsx 的初始化 effect → stores/damageCalculator/slices/gameDataSlice.ts 的 `setRogueKey`（注释写明「切换主题时使用默认值，不使用本地存储」） | 已确认（2026-12-23 源码核实） | 刷新页面后要重新选。存档里的 `rougeTopic` 只写不读，恢复之后还会被默认值覆盖。通用面板选中的主题机制不写入存档 | 待决策（接入恢复逻辑，或删掉只写不读的字段） |
| 后端不可达时页面停在「数据加载中」：两个取数函数失败后只弹提示、不抛错，`initStore` 照常执行，在 `Object.values(undefined)` 处抛 `Cannot convert undefined or null to object`，加载标志不会置真 | app/stores/gameDataStore.ts 的 `fetchGameDataBasic` / `fetchGameDataExt`；stores/damageCalculator/slices/calculatorSlice.ts 的 `initStore`；app/modules/Tool/index.tsx 的 `ToolIndexWrapper` | 已确认（2026-12-23 源码核实） | 没有错误页也没有重试入口，用户只能刷新 | bug 待修（`initStore` 前检查数据，失败时给出错误状态） |
| 走通用黑板的叠层藏品，层数没有按解包的 `max_stack_cnt` 封顶。例：掠食之手上限 10 层，填 50 层会得到攻、防 +500% | calculator/blackboard.ts 的 `commonCharRelicBlackboard.apply`；层数输入在 stores/damageCalculator/slices/relicSlice.ts 的 `setRelicLayer` | 已确认（2026-12-23 源码核实） | 用户填多少算多少。已注册独立黑板的刻勋之手、残弩-连珠、乌萨斯弯刀（重铸）自己做了封顶 | **已修**（2026-12-24）：`relics/layer-limit.ts` 从数据里取每件的上限，`setRelicLayer` 和通宝的次数框照着夹。逐件和说明文字对过，对不上的见第三节的花-百业俱兴 |
| 关卡词条里的敌人攻速（`attack_speed`）没有实现；难度词条与主题机制的敌人攻速虽写入 `in_game_buff_add.enemy_attack_speed`，但敌人面板和伤害都不读它 | calculator/stage-rune.ts 的 `applyStageAttributeRune`；calculator/helper.ts 的 `calculateEnemyAttr` | 已确认（2026-12-23） | 只影响敌人的攻击间隔，界面不显示，也不参与干员伤害 | 设计如此（将来计算承伤或受击回复时需要补） |
| 叠层藏品的层数有两个输入框，互不同步：已选栏里一个、藏品卡片上一个，改其中一个另一个不跟着变 | RelicSection 下已选栏与藏品卡片各自的层数输入 | 已确认（2026-12-23，浏览器里看的傀影「乌萨斯弯刀（重铸）」） | 计算用的是 store 里的值，不会算错；只是界面上两处显示可能不一致 | 未修 |

| rogue_6 一批藏品的选择器在解包里是大写（`WARRIOR\|SNIPER\|…`、`RANGED`、`MELEE`），代码用小写职业名和站位去比，永远匹配不上 | utils.ts 的 `isBlackboardActiveForChar` | 已确认（2026-12-23，对 80.2.0 全部藏品逐件走 `applyRelic` 核实） | 选了干员之后完全不生效，但界面不置灰、看起来已适配：仇名录、犬植浆、“鸡尾酒针”、羽蛇翁、树海贵宾套餐、“撕咬的渴望”、医者-地缘策略、垂降劫掠装置、祭日之契，以及厄运火杆的攻速 | **已修**（2026-12-23）：比较不分大小写，并逐件核对。“撕咬的渴望”只有 2 秒，进 `disallowedRelicNames`；医者-地缘策略的选择器写的是「谁的范围」，注册独立黑板，加给地面干员；祭日之契的 1.5 是倍率，按 +50% 写入；犬植浆、树海贵宾套餐、医者-地缘策略的层数改为可填。回归在 test/DamageCalculator/relic-routing.test.ts |
| 厄运火杆「敌人生命 -40%」被算成我方生命 +60% | calculator/blackboard.ts 的 `commonCharRelicBlackboard`；key 是 `rogue_6_enemy_hp_savage`，不以 `enemy_` 开头，`isBuffForEnemy` 认不出 | 已确认（2026-12-23） | 干员生命偏高、敌人生命没有降低；不影响 DPS | **已修**（2026-12-23）：注册独立黑板写敌方生命 ×0.6，只在这件藏品 `layer_pass_stage` 列出的关卡（ro6_t_8～11 及其变体）里生效。回归在 test/DamageCalculator/relic-routing.test.ts |
| 厉-画人间在岁兽残识里的攻速加成不生效 | calculator/helper.ts 的 `applyRelic` 调用独立黑板的 `isActive` 时没有传 `stageData`；calculator/blackboard.ts 的 `rogue_5_character_sp_zone_attri_up` 靠它判断关卡 | 已确认（2026-12-23） | 岁兽残识里应为 +60，实际只剩 -20 | **已修**（2026-12-23）：`applyRelic` 把 `stageData` 传给独立黑板的 `isActive`。回归在 test/DamageCalculator/relic-routing.test.ts |
| 南武盛景「敌方攻击力 +20%」不生效 | calculator/blackboard.ts 的 `commonEnemyRelicBlackboard`：`selector.enemy_level_type` 是竖线列表 `NORMAL\|ELITE\|BOSS`，代码按全等比较 | 已确认（2026-12-23） | 敌人攻击力偏低，不影响干员伤害 | **已修**（2026-12-23）：按竖线列表匹配。80.2.0 里只有这一件是列表写法。回归在 test/DamageCalculator/relic-routing.test.ts |
| rogue_5 的诸王的冠冕按 +50% / +150% 算，说明和解包是 +40% / +80% | calculator/blackboard.ts 的 `rogue_2_atk_up[life_point][king_suit]`，数值硬编码 | 已确认（2026-12-23）；[DLC2 报告](../../../../../test/DamageCalculator/reports/dlc2-relics-coppers.md)第四节早已指出 | 该主题带这件时攻击力偏高 | **已修**（2026-12-23）：两档都读黑板，国王套件数的判断没有动。回归在 test/DamageCalculator/relic-routing.test.ts |
| 迷迭香在高台上白拿只给近战位、地面干员的藏品：冰结的躯壳（攻速 +40）、长明灯引（攻击力 +50%）、“摘衡”（攻击力、生命 +35%）、“摘花”、结晶之谜；选择器不分大小写之后又多了羽蛇翁 | utils.ts 的 `isBlackboardActiveForChar`：迷迭香单走一条分支，职业对上就直接算生效，不看 `selector.buildable` | 已确认（2026-12-24，把全部藏品对迷迭香跑了一遍，修正前后恰好差这 7 件） | 迷迭香带这几件时攻击力或攻速偏高 | **已修**（2026-12-24）：这条分支照样看站位；子职业仍然不看（原有做法，没有动）。回归在 test/DamageCalculator/relic-routing.test.ts |
| 衡-迅步「再部署时间 -30%」被算成 +70% | calculator/blackboard.ts 的 `commonCharRelicBlackboard.apply`；黑板写的是倍率 0.7，乘区按增量相加 | 已确认（2026-12-23） | 化境地块上的干员再部署时间偏长；不影响伤害 | bug 待修（注册独立黑板写 -0.3） |
| 老蒲扇、8 件「协议」填了层数不起作用，始终按 1 层算 | calculator/blackboard.ts 的 `commonCharRelicBlackboard.apply`：提交 `e0b2a7a` 修家常小炒时，把「有层数就乘」改成只认 `layer_` 开头的 buff，漏了 `char_squad` 开头的 | 已确认（2026-12-24） | 编队人数越多差得越远：突击协议-利刃 6 人应为 +48%，只算 +8% | **已修**（2026-12-24）：`char_squad` 开头的也乘层数。回归在 test/DamageCalculator/relic-routing.test.ts |
| 鸣脊兽、老磨盘填了层数不起作用；轰鸣之手、碎靶之手始终按满层算，层数框是摆设 | calculator/blackboard.ts | 已确认（2026-12-24） | 鸣脊兽填 40 仍是 +1，老磨盘填 10 仍是 +6 | **已修**（2026-12-24）：四件都跟层数并封顶；轰鸣之手、碎靶之手的初始层数是满层，不动层数时结果不变 |
| 敌人的效果算到我方：河谷祭祈（我方攻击 +70%、防御 -120、法抗 -20）、“见衡”（我方防御 -30%、法抗 -0.3）、襁褓巨龙（我方生命 +50%）、猎犬咖啡（我方生命多 +100%） | 键不以 `enemy` 开头，`isBuffForEnemy` 认不出，走了通用干员黑板 | 已确认（2026-12-24） | 面板算错 | **已修**（2026-12-24）：“见衡”、襁褓巨龙写敌方乘区；河谷祭祈（元素爆发没有建模）进黑名单；猎犬咖啡停掉「敌人 3% 概率」那一条 |
| 花-驰道长算了两遍，攻击 +60%、攻速 +60 | calculator/blackboard.ts：提交 `180df9a` 把只取一侧的独立黑板停用、改走通用黑板 | 已确认（2026-12-24）：左右两列各有一份 buff，界园 154 个有两列以上化境地块的关卡里，一名干员只站得了一列 | 应为 +30%、+30 | **已修**（2026-12-24） |
| 录武官、子武剑有层数框，填了不起作用 | stores/damageCalculator/calcUtils/relicUtils.ts 的 `relicHasLayer`：黑板键里有 `stack` 字样就给框 | 已确认（2026-12-24） | 录武官始终按满 50 层；子武剑的再部署时间只算 1 层（不影响伤害） | bug 待修（逐件决定去掉层数框还是让层数起作用）。手镯轮上限只有 1 层，已换成勾选项（2026-12-25） |
| 国王的圆饼「阻挡数 +2」没有写进阻挡数 | calculator/blackboard.ts 的 `rogue_2_block_cnt[life_point]` 只处理技力 | 已确认（2026-12-24） | 不影响伤害 | bug 待修 |

## 三、主题适配的口径与待核项

数值来源与证据等级的全貌见 [11-topic-config.md](11-topic-config.md) 第 5 节，这里只登记可能算错、需要核对的条目。

| 症状 | 位置（路径 + 符号） | 确认状态 | 影响 | 处置定性 |
|---|---|---|---|---|
| rogue_4「不容拒绝」（`ro4_b_8`，无终安息）默认按第七层算 | topics/rogue_4.ts 的 `perLayer.maxLayer`；默认层来自 EnemySection/enemyUtils.ts 的 `getNavOfZone` 缺省规则 | **待核**：wiki 标层级 7；tomimi 标「6/7」且默认按六层算。没有依据可查 | 高难度下差一层的倍率，N15 是 ×1.2，N18 是 ×1.22。用户可以手动改成第六层 | 待决策 |
| rogue_3 永恒之尘（时光之沙 / 迈入永恒）默认按第六层算；在远见之构才拿到维度流质的路线是第七层，要手动选 | topics/rogue_3.ts 的 `navigation.zoneLayer`（层数上限仍是 7） | 已确认（2026-12-23）。prts.wiki 原文：「以持有【维度流质】的状态通过第5层后可进入该层（温标¬ΔS）。若获取【维度流质】时在第6层【远见之构】（温标-89），则还需要通过【远见之构】才会进入该层。」同节的节点排布里写着「战斗节点（第6层）」；tomimi 也把这两关与第六层的险路恶敌并列。wiki 的区域图标标的是层级 7，与默认路线不一致 | 走后一条路线又没有手动改层时，敌人的攻击和生命少算一层，N15 是 ×1.16 | 设计如此（计算器不知道用户走哪条路线） |
| rogue_5 来去处（止变、定乾坤）默认按第七层算 | EnemySection/enemyUtils.ts 的 `getNavOfZone` 缺省规则，配置里没有覆盖 | **待核**：wiki 只说它在通过最终层战斗后进入，没有给出可用的层数。tomimi 的「定乾坤」页按 3 层算（N18 朔壳生命 1640625 = 500000 × 1.4 × 1.2 × 1.25^3），与「通过最终层后进入」对不上，不能当依据。卡在没有可信读数 | N18 差一层是 ×1.25。用户可以手动改层 | 待决策 |
| rogue_3「大自然的怜悯」的 +3% 与「文化比较」的 +20% 按加算处理，合计 +23% | topics/rogue_3.ts 中 `requiresTech` 的三条词条 | **待核**：wiki 没有写明加算还是乘算 | 若为乘算，合计应为 +23.6% | 待决策 |
| rogue_5 有没建模的难度词条 | 清单在 topics/rogue_5.ts 的文件头注释 | 已确认（2026-12-23 对照解包 `ruleDesc`） | 影响面板的两项：N0～N6 岁兽残识中的敌人偏强（没算生命 ×0.5、攻击 ×0.75）；N10 起受符干员的攻击力偏高 | 待决策（岁兽残识的虚弱可以按关卡 id 判断，受符需要用户开关） |
| rogue_4 有没建模的难度词条：N9 我方受到的凋亡损伤 +30%，N13 博卓卡斯替的圣卫坚盾持续时间缩短（wiki：减少至 80 秒） | topics/rogue_4.ts 的 `rules` 没有这两条 | 已确认（2026-12-23 对照解包 `ruleDesc`） | 不影响敌人面板和干员的伤害倍率。圣卫坚盾的减伤由用户在敌人特殊词条里自己选有或无 | 设计如此（时长类效果，期望公式表达不了） |
| rogue_1 N10「紧急作战和险路恶敌中，敌人的攻击力和生命 +15%」没有计入 | topics/rogue_1.ts 文件头注释 | **待核**：三方不一致。解包文案仍写 +15%；wiki 用删除线标为已不生效；解包里对应的机制物品 `rogue_1_lv10_f` 写的是 ×1.2，限定键多出空格，疑似笔误。tomimi 也标注不生效 | 若实际生效，N10 起紧急作战与险路恶敌的敌人偏弱 | 待决策（现按不生效处理） |
| rogue_1「生存」幻觉：非险路恶敌作战中的领袖敌人没有吃到攻击 ×1.5、攻速 +50 | topics/shared.ts 的 `forNonBoss`，按敌人 `levelType` 排除领袖 | 已确认（2026-12-23）：wiki 注明「非险路恶敌作战中出现的领袖敌人在该主题下不属于领袖敌人」，计算器没有区分。同样按级别判断的其它 rogue_1 条目是否受影响，wiki 没说 | 这类敌人的攻击力偏低，不影响干员伤害 | bug 待修（需要按关卡类型判断，现有选择器表达不了） |
| 诛戮之手「对周围四格敌人造成的伤害提升至 200%」恒生效 | calculator/blackboard.ts 的 `rogue_6_damage_scale_in_range` | **待核**：「周围四格」是否包含干员自身所在格没有定论，没有依据可查 | 若不含自身格，打站在同一格的敌人时会多算一倍 | 设计如此（按 [ADR-0007](adr/0007-relic-adaptation-scope-and-best-case.md) 第 1 条取最佳情况） |
| 残血型的藏品按 30% 生命的满加成算：热辣可可 +150% 攻击力要一直维持在 30% 生命 | relics/operator-hp.ts 的 `resolveOperatorHp`；calculator/blackboard.ts 的 `passive_hp_ratio_to_attr_add[atk]`、`rogue_2_hp_ratio_to_attr_add[attack_speed]` | 已确认（2026-12-24） | 只带残血型时默认是上限。残血型和满血型同带时不再两边都算满：由「干员当前生命」二选一，默认满血 | 设计如此（[ADR-0007](adr/0007-relic-adaptation-scope-and-best-case.md) 第 1 条；中间的生命比例没有做） |
| 花-百业俱兴的次数最多填 4 次（合生命 +100%），说明写的是最多 +75% | relics/layer-limit.ts 的 `copperLayerLimit`，读解包 `copper_unlock_layer` 的 `max` | **待核**：解包和说明文字不一致，没有第三方来源 | 只影响干员生命，不影响伤害 | 按解包 |
| 鸣脊兽、老磨盘、《拳经三问》初始按满层算 | stores/damageCalculator/calcUtils/relicUtils.ts 的 `fullInitLayerValueStrs` | 已确认（2026-12-24） | 实际多半叠不满，伤害默认偏高，要手动改小；层数框后面写着上限 | 设计如此（默认按最高档，见[模块 03 第 5.2 节](03-relic-adaptation-guide.md#52-登记一个勾选项条件成不成立由用户定)） |
| 公式脚本在低练度下的伤害不准：8 名干员（Mon3tr、逻各斯、新约能天使、空弦、莱伊、玛恩纳、维娜·维多利亚、赫德雷）整份按满练写死，银灰的技能倍率、技力也写死；艾拉、丰川祥子、司霆惊蛰的天赋不看精英化阶段，麒麟R夜刀的第二天赋在精英 0、1 也算；艾拉、寒芒克洛丝、麒麟R夜刀只看模组等级、不看带没带，没带模组也加 | calculator/charImpl/ 下各脚本 | 已确认（2026-12-25 读代码） | 只影响公式的估算，不影响面板 | 不修（伤害由后端计算） |
| 面板表里公式算的那些数没有算天赋：`CalculatorHelper.analyzeChar` 只调用脚本的 `applyTalent`，写了它的只有银灰，而且只在模组 2 级以上时才加。技能自带的被动加成也不在里面 | calculator/charImpl/ 下各脚本的 `applyTalent`；calculator/helper.ts 的 `CalculatorHelper.analyzeChar`；OperatorSection/OperatorAttributes.tsx | 已确认（2026-12-25） | 局内、技能两页的攻击力、防御、生命、攻速用后端算的（2026-12-25），不受影响。剩下的：其余十项（阻挡数只补了解放者、执旗手的特性）；后端给不出面板时退回来的四项，满练时新约能天使、Mon3tr、麒麟R夜刀（带 Y 模组）的攻击力，丰川祥子的攻速，凛御银灰的防御会偏低。点开那四项看到的是公式的算式，差的数合成一项「天赋、技能」补在最外面，看不出是哪个天赋。伤害结果不受影响 | 设计如此：不逐个补脚本的天赋 |
| 等级之间的白值是线性插值、四舍五入 | stores/damageCalculator/calcUtils/charUtils.ts 的 `attributesAt` | 已确认（2026-12-25）：是四舍五入，不是向下取整 | 正好落在 .5 上时往哪边舍没有碰到过。对现在这 18 名干员和它们的召唤物没有影响：每个阶段只有两个关键帧，隔的级数（49、69、79、89）都是奇数，插值不会正好落在 .5 上。以后接入关键帧间隔是偶数的干员（比如 4 星精英 0 隔 44 级）时要再看 | 保留登记 |
| 久居之手（萨卡兹）的层数总能填到 8 层（初始是 5 层）；不带锈刃-久居时上限其实是 5 层 | relics/layer-limit.ts 的 `declaredMaxLayer`，取 `max_stack_cnt_override` | 已确认（2026-12-24） | 没带另一件时填 6～8 层和填 5 层一样：算的时候看带没带（2026-12-25 起，calculator/blackboard.ts 的 `residentLayer`） | 设计如此：输入框不看另一件带没带 |
| 厉-无皎之昧默认按不在沙尘暴里算，在里面要自己勾上（攻击力 −60%） | relics/conditions.ts 的 `RELIC_CONDITIONS`；calculator/blackboard.ts 的 `env_001_storm` | 已确认（2026-12-25） | 人在沙尘暴里又没有勾的，伤害偏高 | 设计如此（减成的默认不勾）。原来公式一律按在沙尘暴里算，而且算成最后另乘；现在和天赋、藏品的局内百分比相加 |
| 猎犬病特效药勾上以后只加藏品自己的攻速 +50，狂躁爆发本身给的 +50 没有算 | relics/conditions.ts 的 `rogue_6_char_ep_break_fix[anger]` | 已确认（2026-12-25） | 按爆发期间算时攻速少 50，计算假设里写明了；要算上的在手填加成里补 | 设计如此（元素爆发没有建模） |
| 襁褓九头蛇进过几个新区域，加成按相加算：3 次是 +30% | relics/zone-buffs.ts 的 `withZoneLayers` | **待核**：解包只写了每进入一个新区域加一次，没写几次怎么叠 | 若是逐次相乘，5 次应是 +61%，现在算 +50% | 待核后再改 |
| 循矩残片（界园）一律按「手动开过技能」算：技能面板没有它的攻击力 +50% | relics/on-panel.ts 的 `BASE_ONLY_EFFECTS` | 已确认（2026-12-25） | 说明写的是「手动开启技能后失去加成」，技能自动触发的干员应该一直有，这时技能面板偏低。局内面板是对的 | 待决策（要做就看当前技能的触发方式） |
| 黑流树海两项主题机制怎么叠没有定论：“希望的沃土”的攻击力、生命按局外算，和藏品的百分比相加；“倾斜沙丘”减的攻击力按局内算，和天赋、技能的百分比相加 | TopicSpecSection/components/use-rogue6-topic-spec-items.ts 的 `UTOPIA_CONFIG`；calculator/blackboard.ts 的 `topic_char_atk` | **待核**：解包里只有文案，没有写挂在哪一层 | “希望的沃土”把握更低：晚期 +20% 要是其实在局内，攻击力会差几个百分点，开着大倍率技能时差一成（现在偏高），藏品加得多时反过来偏低 | 待核后再改 |
| 勾选项勾上以后，按条件一直成立算：《归来》触发闪避后只有 6 秒（界园、黑流树海的是 15 秒），后土残片 30 秒，探索者背包要先中一次异常状态、之后 15 秒 | relics/conditions.ts 的 `RELIC_CONDITIONS` | 已确认（2026-12-25） | 条件接不上的时间里伤害偏高 | 设计如此（[ADR-0007](adr/0007-relic-adaptation-scope-and-best-case.md) 第 1 条）。用户可以取消勾选 |
| 要阻挡 1、2、3 名敌人的藏品（荣耀绶带、手镯轮、霜牡的肩甲、雪牝的护手），默认勾不勾只看干员自己的阻挡数（含模组），藏品加的阻挡数不看 | relics/conditions.ts 的 `canBlock` | 已确认（2026-12-25） | 带着“摘花”、商影这类加阻挡数的藏品时，默认少勾，要自己勾上 | 设计如此 |
| “见衡”默认勾上，按敌人一直处于失衡后的 10 秒内算 | calculator/blackboard.ts 的 `rogue_5_attri_down[unbalance]` | 已确认（2026-12-24） | 没有手段让敌人失衡、或失衡接不上的，默认就偏高，要取消勾选 | 设计如此（同上；勾选项默认都勾上，2026-12-24 起） |
| 襁褓巨龙在事件、灰坑、狭路相逢这类关卡里不计 | calculator/blackboard.ts 的 `rogue_6_start_3` | 已确认（2026-12-24） | 这些关卡会在好几层出现，藏品黑板拿不到界面上选的层数，只能按关卡 id 判断；打前两层的这类关卡时敌人生命偏高，不影响干员伤害 | 设计如此（要更准就把层数传进 `applyRelic`） |
| 花-驰道长在只有一列化境地块的关卡里可能少算一份 | calculator/blackboard.ts 的 `rogue_5_left_or_right_most_tile_col[attri_up]` | **待核**：界园 179 个关卡文件里只有 8 个是一列（sv-4、sv-6 及变体、sv-14、t-5），那时最左和最右是同一列；两份叠不叠解包里查不到 | 若叠加，这几关应是攻击 +60%、攻速 +60 | 待决策（现按说明算一份） |
| 元素损伤与元素伤害共用一个倍率 | calculator/blackboard.ts 的 `enemy_take_element_damage_up[fix]`、`enemy_damage_scale[ep]` | 已确认（2026-12-23） | 冰中火对两者各 +75%，只计一次 ×1.75；“阿猛”只加元素伤害，也写进同一个槽位 | 待决策（拆成两个槽位需要改干员脚本） |

## 四、工程债

不直接产出错误数值，但阻碍开发、测试与自动化的条目。

| 症状 | 位置（路径 + 符号） | 确认状态 | 影响 | 处置定性 |
|---|---|---|---|---|
| 干员金值测试 4 个用例全红：抛 `TypeError: Cannot read properties of undefined (reading 'in_game_buff_add')`——fixture 是 BuffContext 重构前的旧 schema，顶层缺 `buffContext` | test/DamageCalculator/index.test.ts（fixture 是 test/DamageCalculator/data/ 下的 `data_*.json`） | 已确认（2026-12-23 的运行结果；同目录的主题配置、关卡词条、敌人面板、藏品落点等测试通过） | **干员脚本没有有效的回归保护**；BuffContext 是带方法的类实例树，旧的 JSON 直灌方案不可恢复 | bug 待修（按 [09-fixtures-and-baselines.md](09-fixtures-and-baselines.md) 重建 fixture 管线；背景见 [adr/0003-buffcontext-class-not-serializable.md](adr/0003-buffcontext-class-not-serializable.md)） |
| 仓库根残留一份已失效的 `yarn.lock`（与权威的 `pnpm-lock.yaml` 并存） | 仓库根 yarn.lock、pnpm-lock.yaml | 已确认（2026-06-11 核实并存；2026-07-18 包管理器已定为 pnpm） | 包管理器歧义本身已消除（`package.json` 的 `packageManager` 字段令 yarn 1.x 直接拒绝运行），但残留锁文件仍会误导新成员按 yarn 依赖树排查问题 | bug 待修（删除 `yarn.lock`；工程约定见 [../../../../../CONTRIBUTING.md](../../../../../CONTRIBUTING.md) 与 [../../../../../docs/testing.md](../../../../../docs/testing.md)） |
| 两个 4 字节空占位文件：`stores/damageCalculator/calcUtils.ts` 与 `stores/damageCalculator/calcUtils/calculatorUtils.ts`（内容均为两个空行） | app/stores/damageCalculator/calcUtils.ts；app/stores/damageCalculator/calcUtils/calculatorUtils.ts | 已确认（2026-06-11 核实文件大小与内容） | 与真实代码目录 `calcUtils/`（charUtils/enemyUtils/gameDataUtils/relicUtils 等）同名混居，import 路径极易写错且不报错 | bug 待修（删除两个空文件） |
| 文件名拼写错误：`VersionLocalStoarge.ts`（Stoarge），文件内导出的类名 `VersionLocalStorage` 拼写正确 | app/components/VersionLocalStoarge.ts 的 `VersionLocalStorage` | 已确认（2026-06-11 源码核实） | 按正确拼写搜文件搜不到；新 import 容易拼错路径 | 待决策（改名需同步所有 import，收益与扰动需权衡） |
| 版本敏感硬编码散点（主题配置 `topics/`、主题机制与岁时等手抄表、特例关卡表、localStorage 版本号、utils.ts 各中文名单等） | 详见 [version-sensitive-hardcode.md](version-sensitive-hardcode.md)（单一正文源，本表不重复展开） | 已确认（逐项核实记录见该清单） | 上游游戏数据更新时，主题配置的一部分有测试报警，其余需人工逐点检查，漏改即静默出错 | 设计如此 + 待自动化（手工名单的决策背景见 [adr/0005-manual-ingame-relic-name-lists.md](adr/0005-manual-ingame-relic-name-lists.md)；校验脚本需求见清单结尾） |
