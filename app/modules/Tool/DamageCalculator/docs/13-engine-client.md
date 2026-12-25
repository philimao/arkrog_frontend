---
last-verified: 2026-12-25
sources:
  - app/modules/Tool/DamageCalculator/engine-api/types.ts
  - app/modules/Tool/DamageCalculator/engine-client/client.ts
  - app/modules/Tool/DamageCalculator/engine-client/scenario.ts
  - app/modules/Tool/DamageCalculator/engine-client/damage-types.ts
  - app/modules/Tool/DamageCalculator/engine-client/adapter/index.ts
  - app/modules/Tool/DamageCalculator/engine-client/adapter/effects.ts
  - app/modules/Tool/DamageCalculator/engine-client/adapter/operator-data.ts
  - app/modules/Tool/DamageCalculator/engine-client/adapter/tokens.ts
  - app/modules/Tool/DamageCalculator/calculator/CalcCenter.tsx
  - app/modules/Tool/DamageCalculator/OperatorSection/EngineResultDisplay.tsx
  - app/modules/Tool/DamageCalculator/OperatorSection/ScenarioOptions.tsx
  - app/modules/Tool/DamageCalculator/OperatorSection/FormulaResult.tsx
  - app/modules/Tool/DamageCalculator/OperatorSection/formula-fallback.ts
  - app/modules/Tool/DamageCalculator/OperatorSection/use-engine-result.ts
  - app/modules/Tool/DamageCalculator/OperatorSection/OperatorAttributes.tsx
  - app/modules/Tool/DamageCalculator/manual-input.ts
  - app/modules/Tool/DamageCalculator/relics/layer-limit.ts
  - app/modules/Tool/DamageCalculator/use-draft-text.ts
  - app/modules/Tool/DamageCalculator/OperatorSection/OperatorModifier.tsx
  - app/modules/Tool/DamageCalculator/skill-status.ts
  - app/stores/damageCalculator/calcTypes.ts
  - app/stores/damageCalculator/slices/charSlice.ts
  - app/stores/damageCalculator/calcUtils/charUtils.ts
  - test/DamageCalculator/engine/adapter.test.ts
  - test/DamageCalculator/engine/export-inputs.test.ts
  - test/DamageCalculator/engine/sweep-inputs.test.ts
  - test/DamageCalculator/engine/harness.ts
  - test/DamageCalculator/engine/add-bundle-operators.mjs
  - test/DamageCalculator/engine-client.test.ts
  - test/DamageCalculator/engine-scenario.test.ts
  - test/DamageCalculator/engine-panel.test.ts
  - test/DamageCalculator/formula-result.test.ts
  - test/DamageCalculator/operator-attributes.test.ts
  - test/DamageCalculator/engine-boundary.test.ts
  - test/DamageCalculator/public-wording.test.ts
  - test/DamageCalculator/manual-input.test.ts
  - test/DamageCalculator/training.test.ts
  - test/DamageCalculator/operator-display.test.ts
  - test/DamageCalculator/operator-modifier.test.ts
  - test/DamageCalculator/use-draft-text.test.ts
  - test/DamageCalculator/skill-status.test.ts
  - scripts/check-no-engine-in-build.mjs
---

# 逐帧引擎：留在前端的部分

计算器有两条算伤害的路径：期望公式（`calculator/`）和逐帧引擎，各算各的，互不影响。**伤害以引擎的结果为准**，公式的伤害数字收在折叠区里仅供对照；面板、敌人属性、藏品加成仍由公式那一套算，只有技能期面板的四项优先用引擎的，见 4.2（[ADR-0008](adr/0008-frame-engine-alongside-formula.md)）。

**引擎本体在后端，这个仓库里没有它的源码。** 引擎的规则不在这里，也不要写进这个仓库的代码注释、测试或文档。

文中没有写全的路径都以 `app/modules/Tool/DamageCalculator/` 为根。

## 1. 整体

```mermaid
flowchart LR
    S["计算器状态<br/>（store）"] --> A["适配层<br/>buildEngineInput"]
    A -->|EngineInput| C["调用端<br/>runEngineLatest"]
    C -->|POST /calc-engine/run| B["后端引擎"]
    B -->|EnginePublicResult| C
    C --> E["engineState"]
    E --> U["界面<br/>EngineResultDisplay"]
    B -.->|GET /calc-engine/catalog| K["EngineCatalog"]
    K -.-> A
    K -.-> U
```

编排都在 `calculator/CalcCenter.tsx`：取清单、判断技能接没接入、拼输入、发请求、写 `engineState`。

| 前端做 | 前端不做 |
|---|---|
| 把界面上的选择拼成引擎输入 | 模拟、结算、汇总 |
| 判断每条藏品、词条能不能交给引擎，不能的列出来 | 判断某个干员机制有没有实现（引擎在结果里说） |
| 发请求、取消、缓存、重试 | 决定模拟多长、概率怎么掷（服务端定） |
| 显示结果、假设和没算进去的东西 | 保留一份引擎能力的名单（问清单接口） |

## 2. 适配层

| 文件（`engine-client/adapter/`） | 做什么 |
|---|---|
| `index.ts` | `buildEngineInput`：计算器状态 → `EngineInput`。`findCharId`：按名字反查 `char_xxx` |
| `effects.ts` | `classifyBuff`、`filterRelics`、`filterStageRunes`：给藏品、主题机制、关卡词条的每条效果分类 |
| `operator-data.ts` | `resolveOperatorData`：按练度、潜能、模组取生效的特性和天赋 |
| `tokens.ts` | `pickTokenFrame`：召唤物的面板。`asTokenRelic`：从召唤物的角度看一件藏品 |

### 2.1 数从哪来

- **白值**（基础、信赖、潜能、模组）、特性、天赋、技能黑板：直接读解包数据，不经过 `calculator/charImpl/` 的干员脚本。
- **乘区和敌人面板**：用公式路径的分析管线。`buildEngineInput` 从空的 `BuffContext` 开始，依次走 `CalculatorHelper` 的 `analyzeRelics`、`analyzeRogueDifficulty`、`analyzeTopicSpec`、`analyzeEnemySpec`，再用 `calculateEnemyAttr` 得到敌人面板。所以改公式这几段会同时影响引擎的输入。
- **不用 store 里现成的 `globalAnalysisResult`**：它经过 `analyzeChar`，干员脚本会把写死的天赋写进乘区。
- 适配层是唯一接触 `BuffContext` 的地方，出去的 `EngineInput` 是纯数据。
- **练度**：`operator` 里的 `phase`、`level`、`base`、`talents`、`skill`、`equip` 都按界面选的取，等级之间的白值是插值，规则见[模块 06 第 3.1 节](06-data-schema.md#31-练度怎么联动)。召唤物用干员的阶段和等级，超出它自己的范围时夹住。清单点名的召唤物，低练度下也照样带数据，这时它在不在场由引擎看天赋判断。
- **不是满练度时多一句提示**：精英化阶段、等级、技能等级有一项没到顶（`isFullyTrained`），`notices.assumptions` 最前面加一条 `TRAINING_NOTE`，页面显示在「当前假设」的第一条。潜能、模组等级不看。
- 召唤物走同一条管线，换成它自己的面板；手填加成、干员特殊配置只给干员本人。

### 2.2 效果分类

引擎只收「挂上就一直生效的数值」。`classifyBuff` 对每条效果给四种结论：

| 结论 | 意思 | 用户看到 |
|---|---|---|
| `use`（收） | 进乘区。带 `assumption` 的，是按某种情况算的 | 有假设的显示在「当前假设」 |
| `skip`（跳过） | 与这次计算无关：经济、招募、关卡流程、层数怎么攒的说明（`NON_COMBAT_KEYS`，按效果键登记，不按藏品名），选择器对不上当前干员或敌人的，套装标记。带 `assumption` 的，是按条件不成立算的，目前只有厉-无皎之昧的沙尘暴 | 无；有假设的显示在「当前假设」 |
| `ignored`（忽略） | 有战斗效果，但不影响一名干员打一个站桩敌人；或者条件没勾选 | 无 |
| `unsupported`（未支持） | 可能影响输出，但没有算 | 「没有算进结果」 |

**认不出来的一律算未支持**，不静默跳过。

一件里有好几条效果时逐条分类，能算的照算。**技力例外**：同一件里只要有一条改技力的效果是未支持，这件里别的改技力的效果也不算，合成一条报出来（`effects.ts` 的 `partialSpReason`），和技力无关的效果照常算，召唤物跟着干员一样处理。只算一半会算反：厉-神农守是「打中回 2 点技力，每秒回复 -1」，只收后一半，技能就永远放不出来。

带条件的效果只收下面几类，每条都带一句假设：

| 类别 | 登记在 | 假设 |
|---|---|---|
| 勾选项，已勾 | `relics/conditions.ts` 的 `RELIC_CONDITIONS` | 条件一直成立 |
| 干员当前生命，吃得到 | `relics/operator-hp.ts` 的 `OPERATOR_HP_BUFFS` | 干员一直是满血，或一直是 30% 生命 |
| 给了当前干员的几件、支柱-枯法 | `effects.ts` 的 `CONDITIONAL_VALUE_STRS` | 已经叠了几层、敌人在辅助的攻击范围内、首次部署期间 |
| 国王套 | 同上 | 目标生命一直是 1 |

逐类的处理和提示原文、新增一件时改哪里，见[模块 03 第 5.5 节](03-relic-adaptation-guide.md#55-逐帧引擎怎么对待这几类)。

关卡词条由 `filterStageRunes` 分：敌我属性类的收，`IRRELEVANT_RUNE_KEYS` 里的忽略，其余报未支持。

### 2.3 手填的数

服务端逐字段查范围，有一个数超出就整个拒收。用户能手填的几处，失去焦点时就夹到范围里，并把夹过的数写回输入框。范围都在 `manual-input.ts` 的 `MANUAL_LIMITS`：

| 输入框 | 范围 |
|---|---|
| 攻击力变化百分比（局外、局内） | -100～10000 |
| 攻击力变化最终值 | ±1000000 |
| 攻击速度变化值 | ±1000 |
| 干员等级 | 1～当前阶段的满级 |
| 藏品层数 | 0～它自己的上限，数据里没写的到 999 |
| 通宝投出的次数 | 1～它自己的上限，数据里没写的到 999 |
| 木桩的防御、法抗、减伤 | 0～1000000、0～100、0～1 |

每件自己的上限由 `relics/layer-limit.ts` 从解包数据里取；层数同步的几件各按各的夹。四个加成框显示的就是 store 里当前干员的值，换干员跟着变，组件里只留正在输入、还没提交的字。层数框、通宝次数框同样显示 store 里的数（`use-draft-text.ts`）：层数会联动，另存一份就过时了。

服务端查的是手填、藏品、主题机制的**合计**，所以改范围、或者游戏更新加了藏品之后，要重跑 6.3 节的扫描。

## 3. 接口

地址以 `VITE_API_BASE_URL` 为根，不要求登录。

| 接口 | 请求 | 成功时的 `data` |
|---|---|---|
| `GET /calc-engine/catalog` | 无 | `EngineCatalog` |
| `POST /calc-engine/run` | `EngineInput` 的 JSON | `EnginePublicResult` |

类型都在 `engine-api/types.ts`，字段含义看那里的注释。成功的响应是 `{ "code": 0, "data": … }`；引擎的错误是 `{ "success": false, "message", "code" }`，`code` 是 `CALC_` 开头的字符串。

发请求时去掉 `sim`（服务端自己定），`notices.ignored` 清空（服务端用不到，省体积）。

干员或技能没有接入**不算错误**：照样是 200，`data.status` 是 `"unsupported"`，`summary` 是 null。

### 3.1 失败怎么处理

失败一律变成 `EngineRequestError`，`message` 可以直接显示。

| 情况 | 前端怎么处理 |
|---|---|
| 409 `CALC_VERSION_MISMATCH` | 提示刷新页面；之后不再发任何请求，直到刷新 |
| 503 `CALC_BUSY`、`CALC_UNAVAILABLE` | 自动重试，还不行就显示服务器的话 |
| 400 `CALC_INVALID_INPUT`、413 `CALC_BODY_TOO_LARGE` | 是页面拼错了：界面上一句通用的话，细节记到控制台 |
| 500 `CALC_ENGINE_ERROR`、504 `CALC_TIMEOUT` | 显示服务器的话，不重试 |
| 限流：429，或限流服务自己出错的 503，`code` 是**数字** | 显示服务器的话，不重试 |
| 连不上；响应不是认识的 JSON | 各有一句固定的话，不重试 |

限流由后端按访客和登录用户分别计数，两个接口分开算，额度以后端为准。重试只认 `CALC_` 开头的两个忙碌码：限流时重试只会更糟。

### 3.2 版本

`ENGINE_API_VERSION` 由输入、结果、清单共用，现在是 13。`engine-api/types.ts` 前后端各有一份，内容完全相同，**以后端仓库的为准**：要改先改后端的，再整个文件复制过来，不要只改这边。

对不上有两处会发现：清单的 `schemaVersion` 和页面不同，或者服务端拒收输入（409）。两种都按「请刷新页面」处理，用户看不到任何引擎结果，所以**版本号只在破坏性变更时升**：删字段、改名、改变字段的含义或类型、加必填的输入字段。下面这些不升，这边的代码也不用改：

| 后端加了 | 页面怎么办 |
|---|---|
| 场景选项 | 照清单显示、照清单发（第 5 节） |
| 结果、清单里的可选字段 | 无视。不要写「只许有这些字段」的检查 |
| 伤害类型 | 显示。认识的有名字（`engine-client/damage-types.ts`），不认识的用键名 |
| 新的选项类型（`kind`） | 不显示、不发，服务端按默认值算；要显示就在 `scenarioChoices` 里加 |

发版时两边要尽量同时上：旧页面遇到新后端会要求刷新，新页面遇到旧后端刷新了也没用。

## 4. 调用端

`engine-client/client.ts` 的 `runEngineLatest` 只认最后一次输入：

- **防抖**：输入停 `RUN_DEBOUNCE_MS`（250 毫秒）才发。
- **取消**：新的调用会取消上一次，没发的不发，在路上的中断。被取代的那次得到 `null`，调用方什么都不用做。`cancelEngineRun` 主动取消。
- **缓存**：以请求体文本为键，留最近 `RUN_CACHE_SIZE`（64）次的成功结果。命中时不等防抖也不发请求。失败的不缓存。
- **重试**：最多 `BUSY_RETRIES`（2）次，间隔 `BUSY_RETRY_MS`（1 秒）；服务器给了 `Retry-After` 就按它，不超过 `BUSY_RETRY_MAX_MS`（3 秒）。

`loadEngineCatalog` 与计算互不影响；同时调用共用一个请求，失败后再调用会重新请求。

`engineState.status` 的取值：

| 状态 | 什么时候 | 界面 |
|---|---|---|
| `waiting` | 清单没取到，或干员、关卡数据没到 | 等久了显示「正在连接引擎服务…」或「正在等干员和关卡的数据…」 |
| `catalogError` | 清单取不到 | 原因，加「重试」按钮（把状态改回 `waiting`） |
| `unsupported` | 清单里没有这个技能，没有发请求。**只有这时才说「没有接入」** | 「还没有接入」和已接入的名单；不造成伤害的技能显示清单给的说明 |
| `computing` | 正在算 | 先留着上一次的数；等久了变淡并显示「计算中…」，换了技能的收起来 |
| `ok` | 有结果 | 三段数字、面板、没算进去的、当前假设。引擎答不支持（`result.status`）时没有数字，显示它给的原因 `reason`，另外没算进去的列在下面；旧版本的后端没有 `reason`，取 `unsupported` 的最后一条 |
| `error` | 这一次没算出来 | 原因；改一下输入就会再算 |
| `outdated` | 版本不符 | 请刷新页面。进了就不再变 |

引擎出任何错，都不影响公式计算。

### 4.1 结果区怎么摆

从上到下：

1. **场景**（`ScenarioOptions.tsx`）：面板表下面、伤害结果上面，占整行。当前技能在清单里没有选项、没接入、清单还没取到时整块不显示。
2. **伤害结果**（`EngineResultDisplay.tsx`），引擎的结果：标题；DPS 和总伤；每段多长、打几下；每个敌人各挨多少（选了几个敌人时）；平时和技能期的面板（结果带 `panel` 时，旧版本的后端没有）；没算进去的、假设、怎么读。
3. **旧的公式估算（仅供对照）**（`FormulaResult.tsx`），默认收起：公式的六个数（`ResultDisplay.tsx`），和引擎差多少。

选了几个敌人时，结果里多一个 `summary.enemies`（没选、没有稳态、旧版本的后端都没有），页面据此：

- 标题旁写「N 个敌人合计」，大数字和次数都是合计。
- 每段时长下面列出每个敌人的 DPS。挨着的几个显示出来完全一样的合成一行，如「第 2～6 个各」。
- 公式折叠区写明公式只算一个敌人，不显示和引擎差多少。

合计和每个敌人的数只看结果里的 `enemies`，不看选项。选了几个敌人而引擎给不出数时（如玛恩纳三技能阻挡着 3 个），折叠区照样写明公式只算一个，这时才去读选项 `enemyCount`。

场景那一块只看清单和当前技能，不看引擎有没有给出结果：答不支持的原因可能就是某个选项，收起来就改不回去了。

引擎给不出数、公式又有不是 0 的数时，折叠区自动展开，引擎那一块在原因下面说一句「下面是公式估算的结果」。判断在 `formula-fallback.ts`：

- 给不出数：`unsupported`、`catalogError`、`error`、`outdated`；`ok` 但引擎答不支持，或者没有完整的循环。
- `computing` 按留着的上一次结果或原因判断，免得每改一次输入就开合一次；`waiting` 不算。
- 用户点开或合上之后照用户的，直到「要不要自动展开」变了。

### 4.2 干员区的「技能面板」

`OperatorAttributes.tsx`。「局外面板」「局内面板」不用引擎的数。「技能面板」分三种情形：

| 情形 | 攻击力、防御、生命、攻速 | 说明文字 |
|---|---|---|
| 引擎有技能期面板（`panel.skill`） | 引擎的数，没有算式可以展开 | 「攻击力、防御、生命、攻速来自逐帧引擎，是技能期里加成全部生效时的数（会慢慢叠上去的，刚开技能时更低）。其余各项是公式估算的。（公式脚本没有写技能加成的，后一句是「其余各项是公式估算的，没有算技能加成。」）」 |
| 没有，公式脚本写了技能加成（银灰、丰川祥子） | 公式的数 | 无 |
| 没有，公式脚本没有写 | 公式的数，和局内面板一样 | 「这一页是公式估算的，没有算技能加成。」 |

- 其余十项一直是公式的数。
- 「脚本没有写技能加成」的判断：十四项全和局内面板相等。不看 `hasFormula`，它说的是伤害实现了没有，多数脚本实现了伤害，却没有写 `applySkill`。
- 用哪一次的引擎结果和「伤害结果」是同一个判断（`use-engine-result.ts`）：重新计算时沿用上一次的；上一次是别的技能的，等久了收起来。

**写死在前端的文字只说结果是什么，不说引擎的规则从哪来**，有用例查（`engine-panel.test.ts`）。后端返回的提示原样显示，文字归后端管。有几个内部说法在这个仓库里一处都不能出现，见 `public-wording.test.ts`。

## 5. 清单管什么

`EngineCatalog` 是前端知道「引擎能算什么」的唯一来源，不要在前端另抄一份名单。

| 字段 | 用在哪 |
|---|---|
| `operators[].skills[].id` | 要不要发请求；技能下拉置不置灰（`skill-status.ts` 的 `isSkillSelectable`：公式和引擎**都**没有才置灰） |
| `operators[].skills[].scenarioOptions` | 「场景」那一块摆哪几个选项，请求的 `scenario` 里写哪些键 |
| `operators[].tokenIds` | 拼输入时带哪几种召唤物的数据 |
| `noDamageSkills` | 不造成伤害的技能，以及给用户看的说明 |

清单没取到时哪个技能都不置灰，也不说「没有接入」。

### 5.1 场景选项

选项叫什么、什么类型、默认是什么，都写在清单里。**这边不认识任何一个具体的选项**（唯一的例外是公式折叠区读 `enemyCount`，见 4.1），后端加一个，页面自动多一个下拉。处理都在 `engine-client/scenario.ts`：

| `kind` | 下拉 | 发出去的值 |
|---|---|---|
| `boolean` | 是 / 否。默认值可以按近战位、远程位分开写，按干员的 `position` 取 | `true` / `false` |
| `choice` | 清单给的几项，各有名字，可以带小字说明 | 那一项的 `value` |
| `count` | `min` 到 `max` 的整数 | 数字 |

store 的 `engineScenario` **只记用户改过的**，完整的一份由 `resolveScenario` 现算：改过的用用户选的，没改过的用默认值。界面和请求用的是同一份。

- **换干员**（`setActiveCharName`）：全部清掉，回到默认值。带着上一名干员的选择，容易让人不知不觉算错。重新选中同一名干员不算换。
- **同一名干员换技能**（`setSkillKey`）：用 `keepScenario` 整理，新技能还有这个选项、值也仍然合法的留着，其余的去掉。去掉之后再换回来，是默认值。

## 6. 测试

| 文件（`test/DamageCalculator/`） | 测什么 |
|---|---|
| `engine/adapter.test.ts` | 适配层：取数、分类、假设，和公式路径对同一批藏品是否一致 |
| `engine-client.test.ts` | 调用端：防抖、取消、缓存、重试、各种失败 |
| `engine-scenario.test.ts` | 场景选项：三种类型的取值和默认值，换干员、换技能时怎么整理；伤害类型 |
| `formula-result.test.ts` | 公式折叠区默认收起，引擎给不出数而公式有数时自动展开；几个敌人时写明公式只算一个 |
| `operator-attributes.test.ts` | 「技能面板」的三种情形，重新计算时不闪回公式的数 |
| `engine-panel.test.ts` | 引擎面板照清单摆下拉；面板有就显示；引擎答不支持时显示它给的原因；几个敌人时每个各挨多少；结果里有不认识的伤害类型、字段时照常显示 |
| `engine-boundary.test.ts` | 引擎源码没有回到前端：目录不存在，也没有文件 import 它 |
| `public-wording.test.ts` | 会公开的文件里没有内部说法 |
| `skill-status.test.ts` | 技能在两条路径上的状态，置灰和提示 |
| `training.test.ts`、`operator-display.test.ts` | 练度：插值、联动、旧的本地状态；没解锁的技能和模组置灰 |
| `manual-input.test.ts` | 手填的数：离谱的夹住，正常的原样通过；层数按每件自己的上限夹 |
| `operator-modifier.test.ts`、`use-draft-text.test.ts` | 手填加成的框、层数框显示 store 里的值 |
| `engine/export-inputs.test.ts` | 不是回归测试，是下面的导出脚本，平时跳过 |
| `engine/sweep-inputs.test.ts` | 不是回归测试，生成 6.3 节扫描用的请求体，平时跳过 |

引擎本身的测试在后端仓库。

### 6.1 导出脚本

后端没有 store 和适配层，它的引擎测试只吃冻结的输入。输入由这里生成：

```bash
ENGINE_INPUTS_DIR=<目录> corepack pnpm exec vitest run test/DamageCalculator/engine/export-inputs.test.ts
```

读 `<目录>/requests.jsonl`（后端定的请求清单），写 `<目录>/inputs.jsonl`。有一条生成不出来就什么都不写，并列出失败的。格式见文件头注释。

**什么时候重新导出**：后端改了请求清单；或者这边的改动会改变引擎输入——适配层、store、`calculator/` 的分析管线、藏品名单、`ENGINE_API_VERSION`、下面的数据快照。脚本最后会报「新增、变化、去掉」各多少条，变化的条数应当说得出原因。

### 6.2 夹具

| 文件（`test/DamageCalculator/data/`） | 是什么 | 怎么更新 |
|---|---|---|
| `engine-catalog.json` | 后端清单接口的 `data` | 从后端仓库的 `test/calc-engine/snapshots/catalog.json` 复制。后端给引擎加了干员或技能、改了某名干员的召唤物或场景选项、升了 `ENGINE_API_VERSION` 之后要同步 |
| `adapter-samples.json` | 适配层用例的摆法：干员、技能、关卡、敌人、藏品 | 手写，键是中文描述 |
| `engine-validation/backend-bundle.json` | 后端游戏数据的快照 | `engine/add-bundle-operators.mjs` 往里加干员、`engine/add-bundle-relics.mjs` 往里加藏品，都只增不改 |
| `engine-validation/backend-levels.json` | 用到的关卡文件（只留词条和敌人） | 目前没有脚本，新增关卡要手工从后端接口取 |

`engine-catalog.json` 忘了同步的表现：导出时新干员的召唤物没有带上，后端那边会报缺召唤物数据。

### 6.3 扫描：真实页面拼得出的配置服务端收不收

用真实的 store 动作摆出近三万种配置，写成会真正发出去的请求体，再由后端逐条过大小上限、输入校验，并实际算一遍：

```bash
# 1. 在这个仓库生成（约 2 分半，约 95 MB，放在仓库外面）
SWEEP_FILE=<输出.jsonl> DATA_PATH=<解包仓库> corepack pnpm exec vitest run test/DamageCalculator/engine/sweep-inputs.test.ts
# 2. 在后端仓库的根目录扫（1 分多钟；机器忙的时候个别条目可能算不完，先单独重跑再下结论）
node --import tsx test/calc-engine/tools/check-sweep.mts <输出.jsonl>
```

第 2 步退出码 0 表示没有超限、没有被拒收、引擎没有抛错或超时。收了但给不出伤害数、或者数不对的，另外分组列出来，要自己看。

- **扫了什么**：六个主题；全部接入的技能 × 三档难度 × 敌人和木桩；每件可选的藏品单独带、一次带很多件；主题机制单独选和全选；场景选项、干员特殊配置、敌人词条逐个取值；每个技能在精英 0 满级、精英 1 满级、精英 2 的 1 级和满级下，配最低、最高（精英 1 起再加 7 级）的技能等级和 1 潜、6 潜，没解锁的跳过；满练下逐个模组、逐级；各个输入框填离谱的数；把每个合计往两头推到最坏的组合（只带推它的藏品和机制，层数和手填都顶格）；敌人数上限的组合（见下）。
- **敌人数上限的组合**：清单里每个有「同一格里有几个敌人」的技能，敌人数取它自己的上限，乘上手填攻速（0、+100、+600）、每秒技力回复（0、+5）和其余场景选项的每种搭配，打木桩、一个高防的、一个高法抗的。别的几组一次只改一个选项、或者手填时用默认场景，碰不到这几项乘在一起的情形。其中技力回复 +5 是唯一一处页面摆不出来的：没有手填框，全部藏品合起来不到 +2，故意多留了余量，直接写进输入。为什么要单扫这一组、结果怎么读，写在后端的说明里。
- **`DATA_PATH`** 是解包仓库的根目录：离线数据包里的藏品是裁剪过的，全量的从解包读。没有就直接报错，不会悄悄少扫。
- **关卡**只有 `engine-validation/backend-levels.json` 里的那些，每个主题摆一关，另外把有的敌人各打一遍。
- **什么时候重跑**：游戏数据更新、加了主题或干员、改了适配层或 `MANUAL_LIMITS`、后端改了校验的范围。
- 摆不出来的配置（store 动作报错）在 `<输出>.failures.json`，那是页面自己的问题。

## 7. 构建检查

```bash
corepack pnpm build && node scripts/check-no-engine-in-build.mjs
```

`check-no-engine-in-build.mjs` 在构建产物里找几个只在引擎源码里出现的标识符（脚本里只存哈希），命中就以退出码 1 结束。改了 `engine-client/`、`engine-api/` 或打包配置，以及每次发布之前跑。

它只能认出「引擎被整个打包进来」，没有命中不等于证明了产物里没有别的不该公开的内容。平时靠 `engine-boundary.test.ts` 防止源码回到仓库。
