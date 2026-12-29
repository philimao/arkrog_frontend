---
last-verified: 2026-12-29
sources:
  - app/modules/Tool/DamageCalculator/topics/shared.ts
  - app/modules/Tool/DamageCalculator/topics/rogue_1.ts
  - app/modules/Tool/DamageCalculator/topics/rogue_2.ts
  - app/modules/Tool/DamageCalculator/topics/rogue_3.ts
  - app/modules/Tool/DamageCalculator/topics/rogue_4.ts
  - app/modules/Tool/DamageCalculator/topics/rogue_5.ts
  - app/modules/Tool/DamageCalculator/topics/rogue_6.ts
  - app/modules/Tool/DamageCalculator/EnemySection/enemyUtils.ts
  - app/modules/Tool/DamageCalculator/EnemySection/EnemySpecSelector.tsx
  - app/modules/Tool/DamageCalculator/TopicSpecSection/components/use-rogue5-topic-spec-items.ts
  - app/modules/Tool/DamageCalculator/TopicSpecSection/components/use-rogue6-topic-spec-items.ts
  - app/modules/Tool/DamageCalculator/TopicSpecSection/components/Rogue4Selector.tsx
  - app/modules/Tool/DamageCalculator/utils.ts
  - app/modules/Tool/DamageCalculator/calculator/helper.ts
  - app/modules/Tool/DamageCalculator/calculator/blackboard.ts
  - app/modules/Tool/DamageCalculator/calculator/stage-rune.ts
  - app/modules/Tool/DamageCalculator/EnemySection/Environment.tsx
  - app/modules/Tool/DamageCalculator/calculator/charImpl/近卫/司霆惊蛰.ts
  - app/modules/Tool/DamageCalculator/calculator/charImpl/狙击/维什戴尔.ts
  - app/modules/Tool/DamageCalculator/EnemySection/enemy-list.ts
  - app/modules/Tool/DamageCalculator/OperatorSection/professions.ts
  - app/stores/damageCalculator/localStorage.ts
  - app/stores/damageCalculator/calcConstants.ts
  - app/stores/damageCalculator/calcUtils/gameDataUtils.ts
  - app/stores/damageCalculator/calcUtils/relicUtils.ts
  - app/components/VersionLocalStoarge.ts
  - test/DamageCalculator/topic-difficulty.test.ts
  - test/DamageCalculator/topic-navigation.test.ts
  - test/DamageCalculator/topic-mechanics.test.ts
  - test/DamageCalculator/relic-routing.test.ts
  - test/DamageCalculator/stage-level-file.test.ts
  - ../arkrog_backend/utils/gamedata/buildCharacterRawBundle.js
---

# 版本敏感硬编码清单

本清单登记所有"上游一变、这里必须人改"的散点硬编码。每项已于 `last-verified` 日期打开源码核实位置与内容。共同特征是**漏改时程序不报错，只会静默出错**。主题配置的一部分已有测试对照解包夹具，但要先重新生成夹具才会报警（见 [11-topic-config.md](11-topic-config.md) 第 7 节）。

与本清单相关的两篇：游戏数据如何从解包仓库流到前端见 [../../../../../docs/data-pipeline.md](../../../../../docs/data-pipeline.md)；已确认的存量抄写错误（怪葫芦、寅诗等）登记在 [known-issues.md](known-issues.md)，本清单只管"会过期的位置"，不重复记录"已经错了的值"。

> ⚠️ 维护本清单本身也是版本敏感的：新增散点硬编码的 PR 必须同步在此加一行（见 [../../../../../CONTRIBUTING.md](../../../../../CONTRIBUTING.md) 的触发映射表）。

| 位置（路径 + 符号） | 硬编码内容 | 触发更新的上游变更类型 | 漏改症状 | 是否已被 generated/ 覆盖 |
|---|---|---|---|---|
| TopicSpecSection/components/use-rogue5-topic-spec-items.ts 的 `WRATH_CONFIG`、`WRATH_ORDER`、`WRATH_LEVELS`（消费方 `getRogue5Wraths`，难度档位由 topics/rogue_5.ts 的 `getRogue5WrathLevel` 决定，登记在下一节） | 界园全部岁时/天象的名称、三档（朦胧/真切/入髓）数值与黑板 key 手抄表；部分条目 `disabled: true` 表示计算器不支持 | 游戏版本调整岁时数值；新增/改名岁时；难度档位规则变化 | 计算与游戏内数值不符且无报错；新岁时不显示 | 否 |
| TopicSpecSection/components/Rogue4Selector.tsx 的 `disasters` 与 `fragments`（模块级 const；难度档位由 topics/rogue_4.ts 的 `getRogue4DisasterLevel` 决定，登记在下一节） | 萨卡兹主题全部年代、灵感的数值与黑板手抄表 | 游戏版本调整年代/灵感数值；新增条目 | 同上 | 否 |
| TopicSpecSection/components/use-rogue6-topic-spec-items.ts 的 `UTOPIA_CONFIG`、`VARIATION_CONFIG`、`SCRAP_CONFIG`、`getUtopiaLevel` | 黑流树海的实托邦三档数值、乌托邦、零件手抄表；实托邦档位门槛 N2 / N6 / N12 | 游戏版本调整数值或档位门槛；新增条目 | 同上。零件由 `test/DamageCalculator/rogue6-scraps.test.ts` 对照快照，其余没有测试 | 否 |
| calculator/charImpl/ 下各干员文件的 `calculator` switch 分支 | 技能倍率、SP 消耗、持续时间、攻击间隔等十级数组全部手抄（如 近卫/司霆惊蛰.ts 的 `skillScales` / `spCosts`，狙击/维什戴尔.ts 的 `atkScales`），不读 `skill.blackboard` 解包数据；模组特性/天赋数值同样写死在 `applyTalent`（背景见 [known-issues.md](known-issues.md) 模组加成条目） | 游戏技能平衡性调整；模组数值调整；干员新增模组 | 计算结果静默偏离游戏实际值，UI 无任何提示 | 部分——[generated/char-impl-coverage.md](generated/char-impl-coverage.md) 只覆盖"哪个干员 × 哪个技能已实现"，**不校验数值本身** |
| EnemySection/EnemySpecSelector.tsx 的 `EnemySpecConfigs` | 特殊敌人（敌人特殊词条）的伪黑板配置：选项档位、`bbKey` 直写 BuffContext 槽位路径、数值全部手抄（语义见 [05-topic-spec-and-enemy-spec.md](05-topic-spec-and-enemy-spec.md)；存量笔误见 [known-issues.md](known-issues.md) 怪葫芦条目） | 新版本特殊敌人上线；现有敌人机制/数值改动 | 特殊敌人词条缺失或按旧数值计算 | 否 |
| utils.ts 的 `allowedBlackboardKeyMap`、`allowedBlackboardValueStrs`、`blackboardValueStrsForEnemy`、`blackboardValueStrsForChar`、`layerValueStrs`、`inGameRelicNames`、`disallowedRelicNames`、`disallowedValueStrs`、`allyTraps` 及八组层数同步名单（`gin_layer_sync`、`assertions_layer_sync`、`thought_layer_sync`、`tujixieyi_layer_sync`、`baoleixieyi_layer_sync`、`yuanchengxieyi_layer_sync`、`pohuaixieyi_layer_sync`、`sizhuke_layer_sync`） | 通用黑板的白名单/黑名单/局内藏品中文名名单/层数同步组——全部按藏品中文名或 buff key/valueStr 手工维护（各名单语义见 [03-relic-adaptation-guide.md](03-relic-adaptation-guide.md)；决策背景见 [adr/0005-manual-ingame-relic-name-lists.md](adr/0005-manual-ingame-relic-name-lists.md)） | 新藏品/通宝上架；上游改藏品名；新 buff 黑板 key | 白名单漏登记 → buff 词条被静默丢弃"没效果"；`inGameRelicNames` 漏登记 → 加成被错放进局外乘区（对攻击力是先加后乘的区别）；层数同步组漏登记 → 联动藏品层数不同步 | 是——[generated/allowed-keys.md](generated/allowed-keys.md)（`pnpm docs:gen` 从源码导出，CI 校验一致性）；独立黑板注册清单另见 [generated/relic-blackboard-registry.md](generated/relic-blackboard-registry.md) |
| stores/damageCalculator/localStorage.ts 的 `calculatorStorage`（`new VersionLocalStorage("calculator-local-state", 2)`，类实现在 app/components/VersionLocalStoarge.ts 的 `VersionLocalStorage`——文件名拼写见 [known-issues.md](known-issues.md)） | localStorage 持久化结构的版本号 `2`。改了已有字段的意思或形状要人工 bump，只加可选字段的不用 | `CalculatorLocalState`、`SavedTopic` 里已有字段的结构变更 | 忘 bump：旧数据按新结构读出。`calcUtils/savedTopic.ts` 会逐项核对，认不出的退回默认值。bump 的代价是大家存的练度和选择一起清空 | 是：`saved-topic.test.ts` 的旧存档、坏存档用例 |
| arkrog_backend 仓库 utils/gamedata/calculatorOperators.js 的 `CALCULATOR_OPERATOR_IDS`（后端提交 `7b966af` 起；之前是环境变量 `ACTIVE_CHARS`，过渡期两边取并集） | **属后端仓库**：伤害计算器可用干员的 id 名单，bundle 构建时据此裁剪 character/skill/uniequip/token 表 | 后端能算新干员、准备上架 | 前端拿不到该干员数据，干员列表不出现——注意前端按 charImpl 文件名过滤的旧逻辑已注释，上架开关只在后端（流程见 [../../../../../docs/data-pipeline.md](../../../../../docs/data-pipeline.md)） | 否 |
| stores/damageCalculator/calcUtils/gameDataUtils.ts 的 `getStageList`（局部 `invalidStages`）、`handleUpdateStageId`（局部 `stageWithBoatIds` / `stageWithRollingAncestorIds`）、`mergeDuplicateStages` | 三组特例表：无效关卡剔除 `["ro5_e_t_9_a"]`；带船关（ro4_b_4_c/d、ro4_b_5_c/d、ro4_b_7）自动注入藏品 `rogue_4_relic_final_6`（阿纳萨）；异格关（ro4_b_4_b/d、ro4_b_5_b/d）自动注入 `rogue_4_relic_explore_7`（滚动先祖）；夕江对擂/南武群英会按指定 stageId 合并去重 | 新版本带船/异格类 boss 关上线；上游关卡表增删 | 新带船关不自动带船 → 相关加成整体缺失；无效/重复关卡混入关卡列表。验证藏品列表时还要注意：这些注入项不是用户选的 | 否 |

## 主题配置（`topics/`）

各主题的数据集中在 `topics/rogue_N.ts`，字段语义、来源与证据等级见 [11-topic-config.md](11-topic-config.md)。下表的「哪个测试会报警」都以**先用新数据重新生成夹具**为前提。

| 位置（路径 + 符号） | 依据 | 上游怎样变化时要改 | 哪个测试会报警 |
|---|---|---|---|
| 各主题 `difficulty.max`、`perLayer.atk` / `maxHp`（文件顶部的 `PER_LAYER*`） | 解包难度条目的数量与 `addDesc` | 内容拓展加难度；调整每层数值 | `topic-difficulty.test.ts`「难度名与档数」「逐层增幅等于 addDesc 里的数字」。文案句式变了会解析成 0，同样报警 |
| 各主题 `perLayer.maxLayer` | wiki 的区域层级 | 新增更深的区域 | 只检查默认层在下拉范围内；层号本身对不对**没有测试** |
| 各主题 `difficulty.rules` | 解包 `ruleDesc`；只写「提升」的数字与低难度减益取自 wiki 或游戏内面板 | 新增、调整词条 | 已登记词条的文案被改掉时报警（公共片段少于 6 个字）。**新增词条、只改数字、`only` 词条的变化都不会报警**，要人工看夹具 diff |
| `rogue_1.ts`～`rogue_6.ts` 的 `techTree` | 解包成长节点合计 | 新的内容拓展批次；调整节点数值 | 「局外成长档位等于成长节点的合计」 |
| `rogue_3.ts` 中 `requiresTech` 的三条词条 | 解包成长节点的 `enableGrade` 与 `rawDesc` | 门槛或数值变化 | 「随难度自动生效的三个成长节点」 |
| `rogue_4.ts` 的 `getRogue4DisasterLevel`、`rogue_5.ts` 的 `getRogue5WrathLevel` | 解包 N6、N12 的 `ruleDesc` | 年代、岁时的档位门槛变化 | 「档位门槛与难度文案一致」 |
| `shared.ts` 的 `COUNTED_OBJECT_ENEMIES` | wiki rogue_4 难度表的例外名单；tomimi 的铁矛头、黄铜镜读数 | 新增器物类敌人；敌人换 id | 现有名单的行为有用例；**新增敌人没有测试** |
| `rogue_5.ts` 的 `NOT_GENERIC`、`YIN_LU_CAN_FENG` 与 `perLayerExclude` | wiki 的例外说明；便符由 tomimi「山海必争」读数证实不吃逐层增幅（2026-12-23） | 新增装置类敌人；例外名单变化 | 同上 |
| 各主题 `navigation.bossZones`、`bossSuffix`、`zoneDisplayLayer`、`duelZoneIndexes` | wiki 区域一节 | 新结局、新区域、新增险路恶敌 | `topic-navigation.test.ts`：没收录、重复收录、登记了不存在的 id 会报警。归错层、名称过时不会 |
| `rogue_2.ts`、`rogue_3.ts` 的 `navigation.zoneLayer` | wiki 的进入条件：绀碧摇篮继承进入前的层，默认取四；永恒之尘通常在通过第 5 层后进入，默认取六 | 这两个区域的进入条件或层级变化 | `topic-navigation.test.ts` 锁定现值；**上游变化不报警** |
| 各主题 `navigation.stageLayer`、`shopStages`、`stageZone`、`extraZones` | rogue_1～3 的关卡层来自 tomimi，取最低可出现层；其余见文件注释 | 新增不期而遇、行商、特殊挑战关卡 | 新关卡没有默认层时**不报警**，表现为沿用当前层，敌人数值按错误的层算 |
| `EnemySection/enemyUtils.ts` 的 `getNavOfZone` 缺省层数规则与类型码约定 | 前六个区域是第一到第六层，第七个起减一 | 区域结构或关卡 id 约定变化 | 关卡没收录会报警；层号不会 |
| `rogue_1.ts` 的 `mechanics` | 幻觉数值只有 wiki；剧目文案来自解包 | 调整数值；新增幻觉、剧目 | **没有**。`topic-mechanics.test.ts` 只锁定配置自身，不对照上游 |
| `rogue_2.ts`、`rogue_3.ts` 的 `mechanics` | 解包文案与 buff，手抄 | 同上 | **没有**，同上 |
| `shared.ts` 的 `entryEmpowerBuffs` | rogue_1 N14、rogue_2 N18 的 `ruleDesc` | 该词条数值变化 | **没有** |
| `app/stores/damageCalculator/calcConstants.ts` 的 `rogueInput` 默认难度与 `tech` | 惯例取最高难度与点满 | 难度或成长档位增加后要跟着改 | 只检查档位存在、难度不越界；**没跟到最高不会报警** |

## 藏品与关卡规则

| 位置（路径 + 符号） | 依据 | 上游怎样变化时要改 | 哪个测试会报警 |
|---|---|---|---|
| calculator/blackboard.ts 的 `commonEnemyRelicBlackboard.isActive`：`global_buff_with_condition` | 只有带 `profession` 条件、且 `compare` 为 `GE` 的那组被丢弃，等于按「未编满 8 种职业」算。目前只有维多利亚王冠（重铸）用到 | 新藏品用同一个键表达别的条件，或用别的比较符 | `relic-routing.test.ts` 锁定现有藏品；**新藏品没有测试** |
| 同上：`selector.boss_option` | 只认取值 `boss`，按敌人 `levelType` 判断 | 出现别的取值，此时会被忽略，对全体敌人生效 | 同上 |
| calculator/blackboard.ts 中按藏品写死的上限与假设 | 乌萨斯弯刀（重铸）6 层、断杖-破解按 1 名术师；刻勋之手与残弩-连珠读解包上限，缺省 99 / 8 | 藏品数值或叠层规则变化 | `relic-routing.test.ts` 用的是截取的旧 buff，**上游变化不报警** |
| calculator/stage-rune.ts 的 `STAGE_ATTRIBUTE_RUNE_KEYS` | 现有关卡文件里改敌我面板的五个键 | 新增属性类键，或给全体干员的加值词条 | `stage-rune.test.ts` 锁定现有键；**新键没有测试** |
| relics/assigned-buffs.ts 的 `ASSIGNED_CHAR_BUFFS` | 黑流树海「给了某一名干员」的 7 件藏品的数值与职业限制，抄自解包 `charBuffData` | 数值调整；新增这类藏品 | `relic-assigned-buffs.test.ts` 对照本地解包（设 `DATA_PATH`；读不到就跳过）；**新增的不报警** |
| relics/conditions.ts 的 `RELIC_CONDITIONS`、relics/operator-hp.ts 的 `OPERATOR_HP_BUFFS` | 按效果键登记的条件、生命阈值 | 上游改 key；新增同类藏品 | `relic-options.test.ts`、`engine/triggered-relics.test.ts` 锁定现有 key；新增的不报警 |
| relics/same-key.ts 的 `ONE_AT_A_TIME` | 几件一起触发时只有一份起作用的效果键 | 新主题里又有几件藏品用同一个触发键（《归来》每个主题的键不一定相同） | `engine/triggered-relics.test.ts` 锁定现有的；**新增的不报警** |
| app/stores/damageCalculator/calcUtils/relicUtils.ts 的 `zeroInitLayerRelicNames` | 层数表示「已经叠了几层」的藏品，按**中文名**登记 | 新增这类藏品；藏品改名 | **没有** |
| utils.ts 的 `disallowedRelicNames`（“噤声”）与 `disallowedValueStrs`（支柱-次要战场、范式中和仪、坚御之手、慑空之手、翱翼、波纹之手的 rogue_6 版） | 加到干员身上会算错对象，或属于时间窗口型（[ADR-0007](adr/0007-relic-adaptation-scope-and-best-case.md)） | 藏品改名或换 buff key，会重新被当成常驻加成 | `relic-routing.test.ts` 锁定现有 key；上游改 key 不报警 |
| app/stores/damageCalculator/calcUtils/gameDataUtils.ts 的 `getStageFinalLevelId` | 游戏里的选法：`levelReplaceIds` 不为空时用最后一项 | 游戏改选法，或后端不再下发该字段（会退回 `levelId`，漏掉拓展加入的敌人） | `stage-level-file.test.ts` 只锁定规则；**没有**对照真实数据的检查 |
| EnemySection/enemy-list.ts 的 `ignoreEnemyNames`、`ignoreEnemyIds` | 不能打的占位单位，按中文名或 id 隐藏 | 新增占位单位；改名 | **没有** |

## 本清单与自动化校验的关系

本清单是未来自动化校验脚本的需求来源：计划中的"数据更新 → 自动验证"流程（见 [10-relic-buff-verification.md](10-relic-buff-verification.md) 与 [../../../../../docs/data-pipeline.md](../../../../../docs/data-pipeline.md)）应逐步把表中各项纳入机器对账——例如用解包数据 diff 检测 `WRATH_CONFIG` / `EnemySpecConfigs` / charImpl 技能数组是否过期。主题配置的难度档数、逐层增幅、局外成长与关卡收录已经做到（`test/DamageCalculator/gen-topic-fixtures.mjs` 加两个测试）。其余各项在脚本落地前，每次上游数据更新后都要人工巡检。

## 黑流树海 DLC1（2026-10-21）

核对数据源：`Kengxxiao/ArknightsGameData` 的 `bee3f83c5d60590b5e1cd42b8d09d00ce32ab10d`，`roguelike_topic_table.json` 中的 `details.rogue_6.items` 与 `modules.rogue_6.scrap`。回归快照见 `test/DamageCalculator/data/rogue6-dlc1-scraps.json`。

零件共 44 个，只有白模鸟（`P_01`，攻速 +50）与涂装黎博利（`P_04`，攻速 +35）进入伤害计算；通用黑板写入 `relic_rune_add.attack_speed`，两者叠加为 +85。其余零件仅展示、禁选，不把空黑板解释成已实现战斗效果。

DLC1 新增 14 个零件均不提供直接伤害属性：

| 分类 | 新增零件 | 效果范围 |
| --- | --- | --- |
| 自然物 `G_13`–`G_19` | 薄葬草、生逝、血橙、旅行绒、恋心草、无缘果、种荚 | 估价、交易、奖励；恋心草还改变漏怪扣生命，不改变敌人属性 |
| 加工品 `M_13`–`M_16` | 紧急逃生座椅、力反馈方向盘、鸣笛、坎诺特特快 | 地图移动、节点转换 |
| 概念体 `P_07`–`P_09` | 洛伦茨之眼、白模坎诺特、涂装坎诺特 | 视野、收藏品与加工品奖励 |

难度选择新增 N16（每层敌人攻血 +25%）；`zone_7` 的熄日区域默认按第六层计算。普通/紧急关卡有 `_dlc1` 时优先使用新版本；结局 Boss 普通/加强版本与 `final_7`、`final_10` 藏品联动。

关卡、区域、主题切换与输入恢复共享请求序号，过期响应不得覆盖后续导航。关卡加载期间修改普通藏品时，保留修改并提交仍有效的关卡；取消结局藏品时，丢弃对应的过期加强 Boss 请求。`test/DamageCalculator/navigation-race.test.ts` 覆盖这些交错顺序。
