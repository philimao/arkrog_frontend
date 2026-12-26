---
last-verified: 2026-12-26
sources:
  - test/DamageCalculator/relic-coverage.report.test.ts
  - test/DamageCalculator/relic-routing.test.ts
  - test/DamageCalculator/navigation-race.test.ts
  - app/stores/damageCalculator/slices/calculatorSlice.ts
  - app/stores/damageCalculator/slices/relicSlice.ts
  - test/DamageCalculator/data/relic-triage.json
  - test/DamageCalculator/data/relic-should-compute.json
  - test/DamageCalculator/reports/relic-triage.md
  - app/modules/Tool/DamageCalculator/calculator/blackboard.ts
  - app/modules/Tool/DamageCalculator/calculator/debug/print-relics-info.ts
  - app/modules/Tool/DamageCalculator/utils.ts
  - app/modules/Tool/DamageCalculator/relics/assigned-buffs.ts
  - app/modules/Tool/DamageCalculator/relics/availability.ts
  - app/modules/Tool/DamageCalculator/relics/initial-sp.ts
---

# 藏品、通宝分诊

公式路径算不出数的藏品、通宝，每一件都登记了归哪一类、为什么。本篇说明类别的含义、现在的数字，以及游戏数据更新后怎么查漏和补登记。

| 文件 | 内容 | 怎么改 |
|---|---|---|
| `test/DamageCalculator/data/relic-triage.json` | 登记表：名字、id、主题、类别、理由 | 手改 |
| `test/DamageCalculator/data/relic-should-compute.json` | 「该算而没算」的明细：`pending` 是没做的，`done` 是分诊时补上的 | 手改 |
| [reports/relic-triage.md](../../../../../test/DamageCalculator/reports/relic-triage.md) | 给人看的表：计数、每一件的说明原文和理由 | 由脚本生成，不要手改 |

## 1. 类别

适配范围的口径是 [ADR-0007](adr/0007-relic-adaptation-scope-and-best-case.md)。一件藏品有几种效果时，按下表从上到下取第一个符合的。只影响技力的，除了已在黑名单里的，一律归技力，不再细分是不是限次。

| 类别 | `category` | 含义 |
|---|---|---|
| 该算而没算 | `shouldCompute` | 对攻击力、攻速、伤害倍率、敌人防御或法抗有常驻或条件型加成，现在没有值 |
| 探针假阴性 | `probeFalseNegative` | 实际已经生效，单独套一件看不出来。依据是 `relic-routing.test.ts` 的「覆盖探针的假阴性」（国王的铠甲、烟花之手）、`relic-options.test.ts` 的「能不能选」（国王的护戒、水晶、圆饼）和 `navigation-race.test.ts`（谒日之祈） |
| 归不进去 | `uncertain` | 拿不准算不算、怎么算 |
| 暂缓：已在黑名单 | `deferredBlacklisted` | 动态、临时，或加成对象不是干员本人：名字在 `utils.ts` 的 `disallowedRelicNames` 里，或唯一的效果在 `disallowedValueStrs` 里 |
| 暂缓：限次或时间窗口 | `deferredWindow` | 只触发固定次数，或只在很短时间内有效 |
| 暂缓：藏品独立伤害 | `deferredOwnDamage` | 藏品自己造成的伤害，不是干员攻击的倍率 |
| 技力 | `skillPoint` | 技力回复、初始技力、技力消耗。`formula` 字段写公式路径怎么处理 |
| 干员生存 | `operatorSurvival` | 生命、减伤、闪避、护盾、屏障、回血、抵抗、迷彩 |
| 控制敌人 | `enemyControl` | 晕眩、减速、推拉、恐惧，不改伤害数值 |
| 不影响伤害 | `noDamageImpact` | 经济、招募、关卡流程、部署费用、再部署 |

技力类里，公式路径现在只算持续的自然回复（`modify_sp_recover[normal]` 和术师、医疗、狙击三种职业版）、攻回技能的定时回复（`modify_sp[attack_or_damage]`）和国王的延伸这类「每几秒回几点」。初始技力、技力消耗、按次数触发的回复都不算。初始技力只影响第一次开技能，公式路径不看它；2026-12-26 起可以选，加进计算请求里技能的初始技力（`relics/initial-sp.ts`）。

## 2. 现在的数字

80.2.0 数据，六个主题合计 1876 件，930 件能算，946 件算不出（同一件沿用到几个主题里会各算一次）。

| 主题 | 总数 | 能算 | 不影响伤害 | 干员生存 | 技力 | 限次或窗口 | 独立伤害 | 黑名单 | 控制敌人 | 该算而没算 | 假阴性 | 归不进去 |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| rogue_1 | 245 | 121 | 79 | 11 | 11 | 0 | 9 | 5 | 6 | 3 | 0 | 0 |
| rogue_2 | 256 | 123 | 84 | 12 | 14 | 0 | 9 | 3 | 6 | 2 | 3 | 0 |
| rogue_3 | 305 | 130 | 121 | 11 | 14 | 0 | 11 | 4 | 7 | 4 | 3 | 0 |
| rogue_4 | 350 | 187 | 115 | 13 | 14 | 0 | 4 | 5 | 7 | 3 | 2 | 0 |
| rogue_5 | 436 | 222 | 130 | 23 | 19 | 0 | 14 | 8 | 12 | 3 | 2 | 3 |
| rogue_6 | 284 | 147 | 67 | 20 | 15 | 3 | 9 | 11 | 6 | 3 | 1 | 2 |

登记表按 id 是 947 个，比上表多 1 个：花-圣诏封神在 rogue_5 里有两个 id，计数时按名字只算一次。

2026-12-24 的变动：黑流树海「给了某一名干员」的 7 件按给了当前干员算，从「该算而没算」转成能算；国王的护戒、水晶、圆饼放开选择，转到「假阴性」；坚御之手等 5 件（唯一的效果被停掉）和河谷祭祈（原来错算到我方）从「能算」转到「黑名单」。

2026-12-25：无惧之刃、长明灯引、四方绘料、四时丹青毫、艺影、商影、同行者（都只给某一名干员）改成上面板，当作给了当前这名。上面的数字没有变。

同一天，要触发、要看处境的 29 种（《归来》《拳经三问》、封神令、不灭的火炬等）带上勾选项或层数，算进伤害。它们本来就「能算」，数字不变；只有翱翼从「能算」转到「黑名单」：只有起飞的单位才有，能选的干员里没有出手时在飞的。

「该算而没算」的 18 件（合并同名同效果后 12 条）卡在四处：

- **无视防御的百分比没有乘区**：撕扯之手、裂岩之手、猎人的洞察、残弩-新典训、养育者基因种。
- **`atk_scale` 槽位没有干员脚本读**：浓缩抑制剂、残弩-神准。现在写进去只会改面板显示。
- **名字在黑名单里，但同构的藏品已经算了**：Scout的狙击镜对 Blaze的电锯，奴隶猎捕器对万星园之辉。
- **公式路径不算**：溃决之手。界面上可选、带勾选项（默认勾上），标「未计入」。它是伤害倍率，公式路径不再加乘区，勾上会提示没有算进结果。

逐件的键、打算写进的乘区和取值，在生成的表里。

「给了某一名干员」的还有 8 件没有按同样的办法做：残弩-新典训（无视防御，见上）、锈刃-新典训（再部署）、折戟-新典训（复活）、铁卫-新典训、医者-新典训、零食盒、静谧扩香石、幸运饼干（技力）。要做的话，先在 `relics/assigned-buffs.ts` 登记。

### 技力类的构成

以下按登记表的条目数（同名同效果合并），共 46 条。一条有两种效果时归入先列出的一种。

| 种类 | 条数 | 藏品 |
|---|---|---|
| 持续回复，或每隔固定时间回一次 | 12 | 永流之手、奥秘之手、修习雷针、支柱-联手、遥乡之引（两条）、零嘴背篓、烙印之谜（另有初始技力 +30）、止痛片、厉-恣狂情、静谧扩香石、幸运饼干 |
| 初始技力 | 8 | 钝爪-爆发、古高卢银币、爱丽舍钱袋、高卢银行支票、《第二经济改革法》、布雷奥甘肖像、以勒什呓语、忘生珍珑 |
| 攻击或命中回技力 | 7 | 折戟-浴血、扩散之手、炸裂之手、断杖-汲取、波纹之手（rogue_5）、“审判庭之火”、“讨魔义旗” |
| 受击、受治疗或治疗时回技力 | 6 | 铁卫-无锋（两条，rogue_5 的另有技力消耗 -20%）、“绽放”、荆棘环、铁卫-新典训、医者-新典训 |
| 技能结束回技力 | 3 | 黄金平原、第一法则、断杖-同调 |
| 其他事件触发 | 6 | 妙用涂鸦（敌人进目标点）、飞锦战旌（队友放技能）、匠影（部署）、异香角（击倒敌人）、雪与土的织带（两条，队友攻击或受击） |
| 技力消耗 | 4 | 钝爪-熟稔、支柱-勤奋、厉-梦奇物、零食盒 |

## 3. 数据更新后怎么查漏

```bash
RELIC_COVERAGE=1 DATA_PATH=<解包仓库> corepack pnpm exec vitest run test/DamageCalculator/relic-coverage.report.test.ts --pool=threads
```

约 8 秒。用例把探针结果和登记表按 id 对账，对不上就失败并列出名字。通过后重写 `reports/relic-triage.md`，失败时不重写。这里按整件查；一件里的哪一条效果没有登记，见后端仓库的 `engine-client.md` 第 2.4 节。

| 报错 | 含义 | 怎么办 |
|---|---|---|
| ① 算不出值、又没有登记 | 数据更新带来了新藏品，或改动让原来能算的算不出了 | 读说明和黑板，补一条登记。该算的先按[模块 03](03-relic-adaptation-guide.md) 适配 |
| ② 现在已经算得出值 | 适配之后忘了销项 | 从登记表里删掉这个 id |
| ② 解包里没有这件 | 上游删改了 id，或 `DATA_PATH` 指向了旧数据 | 先核对数据版本，再删 |
| ③ `pending` 与登记表不一致 | 只改了两份文件中的一份 | 两边同时加或同时删 |
| ③ `done` 的值对不上 | 已补上的藏品，写进乘区的值变了 | 确认是有意改动，再更新 `after` |

补登记时，同名同效果的写成一条，`ids` 列出所有 id；效果不同的分开写。`reason` 要指出依据：说明里的哪句话，或黑板里的哪个键。改完重跑，把生成的表一起提交，再更新本篇第 2 节的数字。

## 4. 这份分诊看不到什么

- **「能算」不等于「算对了」，也不等于「选了干员之后生效」。** 探针用的 `applyAnyRelics` 跳过 `isActive`。2026-12-23 用 `applyRelic` 按职业、站位、敌人、关卡逐情形核对过一遍，查出的五处已修，见[已知问题](known-issues.md)第二节。新藏品仍可能有同样的问题。
- **按 `valueStr` 停掉的效果不算「能算」。** `applyAnyRelics` 会跳过它们；整件都被停掉的登记在黑名单类，只停一条的（国王的延伸、猎犬咖啡）仍算「能算」，卡片上标「未计入」和是哪一样。结果区只列和伤害有关的，国王的延伸那条回血不列。
- **带条件的不看勾没勾。** 探针不经过勾选项和「干员当前生命」，按条件成立算。
- **只要有一条 buff 写进乘区，整件就算「能算」。** 其余没算的效果不在登记表里。
- **登记过的藏品如果数值或说明变了，仍然算不出，就不会报错。** 每次更新后看一眼生成的表的 diff：说明原文取自解包，会跟着变。
- 界面置灰用的是同一个判据（`relics/availability.ts` 的 `getDisabledRelicIds`，由 `initStore` 调用），所以登记表里的藏品基本都选不上。例外是国王套、带勾选项的溃决之手、改初始技力的（《第二经济改革法》等）、烟花之手，以及按 id 放行的 rogue_6 DLC1 藏品：`cargo_15`～`22`、`final_7`～`10` 不论有没有数值都可选。其中算不出数的七件里，谒日之祈会切换关卡，另外六件选了也没有效果。
