---
last-verified: 2026-12-29
sources:
  - app/modules/Tool/DamageCalculator/calculator/blackboard.ts
  - app/modules/Tool/DamageCalculator/calculator/impls.ts
  - app/modules/Tool/DamageCalculator/calculator/helper.ts
  - app/modules/Tool/DamageCalculator/calculator/debug/print-relics-info.ts
  - app/modules/Tool/DamageCalculator/utils.ts
  - app/modules/Tool/DamageCalculator/manual-input.ts
  - app/modules/Tool/DamageCalculator/relics/layer-limit.ts
  - app/modules/Tool/DamageCalculator/topics/shared.ts
  - app/modules/Tool/DamageCalculator/relics/assigned-buffs.ts
  - app/modules/Tool/DamageCalculator/relics/availability.ts
  - app/modules/Tool/DamageCalculator/relics/conditions.ts
  - app/modules/Tool/DamageCalculator/relics/notes.ts
  - app/modules/Tool/DamageCalculator/relics/on-panel.ts
  - app/modules/Tool/DamageCalculator/relics/operator-hp.ts
  - app/modules/Tool/DamageCalculator/relics/same-key.ts
  - app/modules/Tool/DamageCalculator/relics/zone-buffs.ts
  - app/modules/Tool/DamageCalculator/RelicSection/use-selected-relics.ts
  - app/modules/Tool/DamageCalculator/RelicSection/RelicCard.tsx
  - app/modules/Tool/DamageCalculator/RelicSection/RelicItem.tsx
  - app/modules/Tool/DamageCalculator/RelicSection/RelicConditionCheckbox.tsx
  - app/modules/Tool/DamageCalculator/RelicSection/OperatorHpOption.tsx
  - app/modules/Tool/DamageCalculator/RelicSection/Shared.tsx
  - scripts/docs-gen/lib.mjs
  - scripts/docs-gen/damage-calculator.mjs
  - test/DamageCalculator/relic-routing.test.ts
  - test/DamageCalculator/relic-options.test.ts
  - test/DamageCalculator/relic-assigned-buffs.test.ts
  - test/DamageCalculator/engine/triggered-relics.test.ts
  - test/DamageCalculator/relic-cards.test.ts
  - test/DamageCalculator/relic-coverage.report.test.ts
  - app/stores/damageCalculator/calcUtils/relicUtils.ts
  - app/stores/damageCalculator/slices/calculatorSlice.ts
  - app/modules/Tool/DamageCalculator/TopicSpecSection/components/use-rogue5-topic-spec-items.ts
  - app/modules/Tool/DamageCalculator/TopicSpecSection/components/Rogue5Selector.tsx
  - app/modules/Tool/DamageCalculator/relics/status.ts
---

# 藏品 / 通宝增益接入手册

> 本文是「上游更新后，让一个新藏品或通宝在计算器里产生正确增益」的操作主路径，也是中期自动化目标（数据更新→验证→输出新增藏品 buff 量）的前置知识。读完应当能在**不通读源码**的前提下独立完成一次接入。
>
> 术语（藏品 / 通宝 / 乘区 / 通用黑板 / 独立黑板 / 伪黑板）见 [术语表](../../../../../docs/glossary.md)。乘区的精确语义与合成公式见 [02-buff-context-and-formulas.md](02-buff-context-and-formulas.md)。本文出现的所有源码路径相对于模块根 `app/modules/Tool/DamageCalculator/`。

## 0. 一句话心智模型

每个藏品（`RelicDataExt`）携带若干 **buff**（`RelicBuff`），每个 buff 携带一个 **blackboard 词条数组**（`{key, value, valueStr}[]`，这是上游解包数据）。计算时 `CalculatorHelper.applyRelic`（`calculator/helper.ts`）**逐 buff** 决定把它交给谁处理，处理者把数值写进 `BuffContext` 的某个**乘区**。你的接入工作，本质就是：**让某个 buff 的数值，写进正确的乘区**。

## 1. 新藏品如何到达前端（无需前端改动）

上游 `ArknightsGameData` 更新 → 后端 `update-data` 重建 → `/gamedata/bundle-ext` → 前端 `gameDataStore` 的 `relics` / `items`。前端 `getRelicsData`（`app/stores/damageCalculator/calcUtils/relicUtils.ts`）把 `ItemData` 与 `RelicData` 合并成 `RelicDataExt`，藏品即出现在选择器里——**数据层不需要改任何前端代码**。完整链路与缓存陷阱见 [data-pipeline.md](../../../../../docs/data-pipeline.md)。

需要前端改动的只有一件事：**这个藏品的 buff 效果能不能被算对**。下面是判定与接入。

## 2. 判定决策树：走通用黑板，还是注册独立黑板？

```mermaid
flowchart TD
  A[新藏品的每个 buff] --> B{relic.name 在 disallowedRelicNames<br/>或 buff 命中 disallowedValueStrs?}
  B -- 是 --> Z[拉黑：不计算；整件都没有别的效果时置灰]
  B -- 否 --> C{buff 的 blackboard 里存在<br/>key=='key' 的词条，且其 valueStr<br/>已在 blackboard.ts 注册?}
  C -- 是 --> D[独立黑板：isActive→apply]
  C -- 否 --> E{isBuffForEnemy buff?}
  E -- 是 --> F[通用敌人黑板<br/>commonEnemyRelicBlackboard]
  E -- 否 --> G[通用干员黑板<br/>commonCharRelicBlackboard]
  D & F & G --> H{apply 是否写进了任何乘区?}
  H -- 否 --> I[进 invalidRelics：未被消化]
  H -- 是 --> J[生效，按 tooltip=relic.name 溯源]
```

**接入决策的实操顺序：**

1. **先假设走通用黑板**。打开浏览器、开启 `debugRelic` 日志（见 [07-debugging.md](07-debugging.md)），选上这个藏品，看 console 里它走了哪条分支、有没有进 `invalidRelics`。
2. 如果 buff 的所有数值 key 都在 `allowedBlackboardKeyMap`（`utils.ts`）里、且选择器（职业/子职业/部署位/敌人/标签/关卡类型）能被通用黑板的 `isActive` 覆盖 → **通用黑板已经算对了，无需写代码**，至多补几个名单（见第 5 节）。
3. 如果效果有特殊条件或特殊数值语义（例如"编队中每有一名伺烛客则…"、"存在某藏品时才生效"、"按层数指数叠加"）通用黑板表达不了 → **注册独立黑板**（第 4 节）。
4. 如果效果当前无法计算或价值过低 → **拉黑**。整件都不算用 `disallowedRelicNames`，只停掉其中一条 buff 用 `disallowedValueStrs`，区别见 5.1 节。
5. **算得出数值不等于算对了。** 通用黑板只看有没有认识的 key，会把敌方减益减到干员自己身上、把召唤物的加成加给本体、把限时效果当常驻。这类藏品界面上不置灰，看起来已经适配。对照藏品说明，核对它落在哪个乘区、对谁生效。

> **建模口径与暂缓范围（[ADR-0007](adr/0007-relic-adaptation-scope-and-best-case.md)）**：
> - **条件型增伤/易伤**（闪避后、敌人浮空时、对被阻挡目标等）按"**最佳情况恒生效**"建模——把 `damage_scale` 倍率原样写入 `global_buff_stack.damage_scale_phy/mag`（与文学/见厉同口径）。计算器是"理论上限"语义。
> - **限制触发次数 / 极短时间窗口型**（技能后 1 秒内 +X% 等）：**暂缓**（最佳情况会高估稳态、缺触发频率模型）。通用黑板能吃下它的数值时，必须主动登记进 `disallowedValueStrs`，做法见 5.1 节。
> - **额外伤害类**（藏品自身造成的独立伤害，`atk_scale`/`extra_aoe_damage` 等）：**暂缓**至计算器演进为模拟引擎驱动版本。
> - **条件可以交给用户勾**：登记了勾选项的藏品（5.2 节），没勾就不算；没登记的照旧恒生效。
> - **按生命比例取值的加成**（古乔治营养原浆、紧急活性剂、热辣可可）：由界面上的「干员当前生命」决定吃哪一头，只带一类时默认就是它的满加成，见 5.3 节。
> - 多 buff 藏品只接其中可建模的 buff（按 key 分别注册），其余 buff 自然落入 `invalidRelics`。

## 3. 通用黑板机制详解

`applyRelic` 对每个 buff 的三级分发（顺序固定，`calculator/helper.ts`）：

| 级 | 条件 | 处理者 | 不生效时 |
|---|---|---|---|
| 0 | `isRelicInBlacklist(relic.name)` | —（整个藏品作废） | 进 `invalidRelics` |
| 1 | `isRelicBlackboard(buff)`（key 已注册，见第 4 节） | 该 key 的独立黑板 | `isActive` 为假 → `invalidRelics` |
| 2 | `isBuffForEnemy(buff)` | `commonEnemyRelicBlackboard` | 无 `enemyData` 或 `isActive` 假 → `invalidRelics` |
| 3 | 其余 | `commonCharRelicBlackboard` | `isActive` 假 → `invalidRelics` |

### 3.1 敌我分流：`isBuffForEnemy`（`utils.ts`）

buff 作用于敌人，当且仅当：`buff.key` 以 `enemy` 开头，**或** 某 blackboard 词条 `valueStr` 以 `enemy_` 开头，**或** 以 `trap_` 开头（且不在 `allyTraps`）。否则走干员黑板。

### 3.2 key 白名单与选择器

- **数值 key 白名单**：`allowedBlackboardKeyMap`（`utils.ts`）既是 key→中文翻译表，又是白名单。`isBlackboardActiveForChar` 的最后一关要求 buff **至少有一个 key 在表内**，否则判不生效。**新藏品"没效果"，最常见原因就是它带了一个没登记的 key。**
- **干员选择器**（`isBlackboardActiveForChar`）支持：`selector.profession`（职业）、`selector.sub_profession`（子职业）、`selector.buildable`（近战/远程部署位）。
  - `selector.sub_profession` 的值可以是**竖线分隔的列表**（如 `executor|stalker|dollkeeper`），按 `|` 拆开后整项匹配。
  - 职业和站位的比较不分大小写（rogue_6 有一批藏品写成大写）。独立黑板里只看职业时用 `calculator/blackboard.ts` 的 `matchProfession`，规则相同。
  - 没选干员时一律视为生效。独立黑板不会自动经过 `isBlackboardActiveForChar`，要在 `isActive` 里自己判断；只看子职业时可用 `calculator/blackboard.ts` 的 `matchSubProfession`，规则相同。
- **敌人选择器**（`commonEnemyRelicBlackboard.isActive`）支持：`selector.enemy`、`selector.char`（trap 类 ID）、`selector.enemy_level_type`（可以是竖线列表，如南武盛景的 `NORMAL|ELITE|BOSS`；主题机制的 `topic_enemy_damage_resistance` 仍只认一个级别）、`selector.boss_option`、`tag`、`validator.roguelike_event_type`（`BATTLE_BOSS`/`DUEL`）、`validator.roguelike_sky_zone_event_type`（界园岁兽残识）。
  - `selector.boss_option`：值为 `boss` 时只对领袖生效。维多利亚王冠用它给领袖额外加成。
  - `buff.key` 为 `global_buff_with_condition` 且带 `profession` 条件时，丢弃 `compare` 为 `GE` 的那组。维多利亚王冠（重铸）按编队职业数二选一，计算器不知道编队，按「未满 8 种」计。别的条件不受影响，两组会同时生效，新藏品用到这个键时要重新判断。

### 3.3 局内 / 局外判定（干员黑板）

`commonCharRelicBlackboard.apply` 里：

```
inGame = inGameRelicNames.includes(relic.name)
         || ["buff","ability"].some(kw => buff.key.includes(kw))
```

- **局外**（`relic_rune_*`）：常态。属性百分比写进 `relic_rune_mul`，攻速一律写进 `relic_rune_add`。
- **攻击、防御的平值**：`buff.key` 含 `_attribute_add`，或绝对值不小于 10 的，写进加算区（局外 `relic_rune_add`，局内 `in_game_buff_add`）。生命值没有这层判断，一律按百分比写。
- **局内**（`in_game_buff_*`）：满足上式才算。攻击/防御/生命百分比走 `in_game_buff_mul`。

> ⚠️ 局内/局外只差一层"先加后乘"，但数值会偏。**新藏品若是局内生效但名字没进 `inGameRelicNames`、key 也不含 `buff`/`ability`，会被错算进局外乘区。** 见 [02](02-buff-context-and-formulas.md) 的合成顺序。

### 3.4 层数双轨（容易错）

通用干员黑板里层数取法**不统一**：

| 写入 | 层数因子 | 受 `layer_` 前缀控制? |
|---|---|---|
| 局外 `atk`/`max_hp`/`def`（裸 key）、`attack_speed` | `layer` | 是（`buff.key` 以 `layer_` 或 `char_squad` 开头时取 `relic.layer`，否则 1） |
| 局内分支全部 | `relic.layer` | 否，无条件乘 |
| `multiplier@atk` | `layer` | 是 |
| `multiplier@max_hp` / `multiplier@def` | `relic.layer` | 否，无条件乘 |

UI 是否显示层数输入由 `relicHasLayer`（`relicUtils.ts`：`buff.key` 以 `layer_char`/`char_squad` 开头，或 valueStr 在 `layerValueStrs`，或 key 含 `stack`；数据里写的上限只有 1 层的不给）独立判定，**可能与计算层逻辑脱节**。给一个本不该叠层的藏品填了层数，会得到错误结果。

> ⚠️ **通用黑板不封顶。** 层数填多少就乘多少，不看解包的 `max_stack_cnt`。封顶靠输入框：`relics/layer-limit.ts` 从数据里取这件自己的上限，`setRelicLayer` 照着夹，没写上限的夹到 999。新藏品用了别的键写上限时要在那里补（见 [known-issues.md](known-issues.md)）。需要上限的在独立黑板里用 `cappedLayer` 截断，参照轰鸣之手、老磨盘。
>
> ⚠️ **有层数框不等于层数起作用。** `relicHasLayer` 看到黑板里有 `stack` 字样就给层数框，通用黑板的攻速却只认上面两种前缀；`global_buff_normal` 这类叠层攻速要注册独立黑板（鸣脊兽、老磨盘）。录武官、子武剑现在仍是有框而层数不起作用。
>
> 「每进入新区域时加一次」（`zone_into_buff`，襁褓九头蛇）加载时由 `relics/zone-buffs.ts` 的 `withZoneLayers` 换成 `layer_…` 的写法，之后和别的带层数的一样，不用注册黑板。

### 3.5 数值正负双语义（敌人乘区）

`commonEnemyRelicBlackboard.apply` 与独立黑板 `defdown[support]`、`atkdown[support]` 对 `atk`/`max_hp`/`def` 用：

```
value = Math.sign(v) === 1 ? v : 1 + v
```

即**正数当倍率**（`1.3` = +30%），**负数当增量**（`-0.3` → `1 + (-0.3) = 0.7` = ×0.7），写进 `in_game_buff_final_mul.enemy_*`（真乘区）。上游两种写法都存在，照抄别的 case 前先确认数据是哪种符号，否则翻倍或减半。

**`char_attribute_final_scaler` 的再部署时间**也是两种写法：正数是倍率（祭日之契 `1.5` = +50%），负数是增量（垂降劫掠装置 `-0.5`）。乘区按增量相加，所以通用干员黑板会把正数减 1。别的 `buff.key` 不做这个换算。

## 4. 注册独立黑板（核心）

### 4.1 注册键的准确来源

独立黑板按 key 注册到 `relicBlackboardMap`（`calculator/impls.ts`）。查找时（`getRelicBlackboard` / `isRelicBlackboard`）：

```
key = buff.blackboard.find(b => b.key === "key")?.valueStr ?? "char"
```

> ⚠️ **注册键 = buff 的 blackboard 里那个 `key === "key"` 的词条的 `valueStr`**——不是 `buff.key`，也不是藏品 id。先用 `debugRelic` 日志或断点把这个 valueStr 抄准，再去注册。

### 4.2 注册方式（靠模块副作用）

在 `calculator/blackboard.ts` 顶层直接调用 `registerRelicBlackboard(key, { isActive, apply })` 即可——**不需要在别处导入**，`calculator/index.ts` 的 `export *` 会触发本文件的注册副作用。

```ts
registerRelicBlackboard("<上面抄准的 valueStr>", {
  isActive(input): boolean {
    // input: { buff, relic, charData?, charInput?, enemyData?, relics }
    // 返回这个 buff 此刻是否生效（职业/敌人/前置藏品等条件）
    return true;
  },
  apply(input): void {
    // input: { buff, relic, context, relics }
    const { context, buff, relic } = input;
    const v = getByKeySafe(buff.blackboard, "atk"); // 取词条
    context.in_game_buff_mul.atk.addChild(
      new NumericLiteralNode(v.value * relic.layer, relic.name), // tooltip 必须 = relic.name
    );
  },
});
```

**两条铁律：**

1. **`apply` 选哪个乘区，决定数值对不对。** 乘区对照见下表，精确语义见 [02](02-buff-context-and-formulas.md)。
2. **`NumericLiteralNode` 的第二个参数（tooltip）必须填 `relic.name`。** 加成溯源（`CalculatorHelper.printRelic`）和通宝有效性判定（`getRogue5Coppers`）都靠 `child.tooltip === relic.name` 字符串匹配。写错字（例如把硬编码字符串拼错）会丢失溯源与有效性判定。

**写给生成脚本看的约定。** 清单 [relic-blackboard-registry.md](generated/relic-blackboard-registry.md) 由 `scripts/docs-gen/` 从源码文本提取，写法不对时不报错，只会漏项或说明为空：

- **key 必须是双引号字符串字面量**，且 `registerRelicBlackboard(` 与 key 在同一行、位于行首。用常量注册，功能正常，但清单里没有这一项。
- **说明取自紧挨在上方的单行 `/** … */`**（`docCommentAbove`）。中间可以有空行；多行 JSDoc 或 `//` 注释会让说明变成「—」。需要长说明时，先写若干行 `//`，再写一行单行 JSDoc：

  ```ts
  // 详细说明写在这里，可以多行。
  /** 藏品名（一句话说明，进清单） */
  registerRelicBlackboard("rogue_2_relic_fight_131", { … });
  ```

- key 需要与别处的常量一致时，注册仍写字面量，另加一处断言。`topics/shared.ts` 的两个 key 就是这样，断言在 `blackboard.ts` 末尾。

### 4.3 乘区选择对照表（apply 写哪里）

| 想要的效果 | 写入乘区 | 现成案例（blackboard.ts） |
|---|---|---|
| 干员攻击力 ×% | `in_game_buff_mul.atk` | `rogue_2_atk_up_in_range`（支柱-援护） |
| 干员攻速 +N | `in_game_buff_add.attack_speed` | `rogue_4_caster_hand[pair]`（波纹之手） |
| 干员攻速 +N（局外/化境） | `relic_rune_add.attack_speed` | `rogue_5_character_sp_zone_attri_up`（画人间） |
| 技力回复 +N/s | `in_game_buff_add.sp_recovery_per_sec` | `modify_sp[attack_or_damage]` |
| 法术/物理增伤（堆叠区） | `global_buff_stack.damage_scale_mag` / `_phy` | `damage_scale[caster]`（苦难巫咒）、`rogue_6_char_shield_damage_scale`（战术背心） |
| 敌人易伤 ×% | `in_game_buff_final_mul.enemy_damage_scale_phy` 等 | `enemy_damage_scale[phy]` |
| 敌人防御/法抗降低 | `in_game_buff_final_mul.enemy_def` / `enemy_magic_resistance` | `defdown[support]`（枯法） |
| 敌人攻击降低 | `in_game_buff_final_mul.enemy_atk` | `atkdown[support]`（支柱-破兵） |
| 敌人法抗加减固定值 | `in_game_buff_add.enemy_magic_resistance` | `rogue_2_relic_fight_155`（断杖-破解） |
| 敌人减伤（局内，多个来源相乘合并） | `in_game_buff_final_mul.enemy_damage_resistance` | `topic_enemy_damage_resistance`（主题机制） |
| 敌人减伤（局外取 max） | `relic_rune_mul.enemy_damage_resistance` | `enemy_damage_resistance[inf]` |
| 敌人生命上限 ×（局外） | `relic_rune_mul.enemy_max_hp` | `rune_mul_enemy_max_hp` |
| 沙尘暴里减的攻击力（和天赋、藏品的局内百分比相加，不是最后另乘） | `in_game_buff_mul.atk`，写负数 | `env_001_storm`（厉-无皎之昧）、`topic_char_atk`（“倾斜沙丘”） |
| 干员攻击力最后另乘 | `in_game_buff_final_mul.atk` | `char_attribute_final_scaler`（血肉畸变） |

### 4.4 五个梯度案例（照着改）

- **最简（无条件、定值）**——`rogue_2_attack_speed_up[life_point]`（国王的新枪）：`isActive` 只核对职业（`matchProfession`），`apply` 直接 `in_game_buff_add.attack_speed.addChild(new NumericLiteralNode(50, relic.name))`。
- **带职业选择器**——`rogue_3_rangedATKUp`（岩角号）：`isActive` 读 `selector.profession`，命中 `charData.profession` 才生效；`apply` 写 `in_game_buff_mul.atk`，数值 `atk.value * relic.layer`。
- **带层数 / 指数**——`rogue_3_relic_book_7`（断杖-波纹）：`apply` 写 `global_buff_stack.damage_scale_mag`，数值 `1 + damage_scale_factor.value * relic.layer`（tooltip 曾硬编码为 `"断杖-波纹"`，而 rogue_3 的断杖-和声用同一个 key，结果算不到它名下、界面也置灰，2026-12-23 改为 `relic.name`）。
- **依赖其他藏品 / 编队**——`rogue_4_caster_hand[pair]`（波纹之手）：`isActive` 用 `input.relics.some(r => r.id === reliance_relics.valueStr)` 判断前置藏品存在、且子职业匹配；伺烛客类 `rogue_5_character_in_candle_holder_common_buff[stack]` 用 `input.charInput?.candleHolder === true` 判断。
- **写敌人乘区**——`rune_mul_enemy_max_hp`：`isActive` 读 `selector.enemy` 对比 `enemyData.id`，`apply` 写 `relic_rune_mul.enemy_max_hp`。

### 4.5 改写型独立黑板：通用黑板会算错的几种情形

下面这些藏品通用黑板都算得出数值，但结果是错的，所以注册了独立黑板。遇到同类藏品照此处理：

| 藏品（key） | 通用黑板错在哪 | 独立黑板怎么算 |
|---|---|---|
| 乌萨斯弯刀（重铸）（`rogue_1_encore_relic_c01`） | 敌方增益被当成我方攻防血 +135% | 敌方攻防血 ×(1.35 + 0.05 × 层数)，层数 0～6 |
| 支柱-破兵（`atkdown[support]`） | 减了辅助干员自己的攻击力 | 敌方攻击力 ×0.85 |
| 断杖-破解（`rogue_2_relic_fight_155`） | 减了术师自己的法抗 | 敌方法抗 −12，按场上 1 名术师计 |
| 残弩-连珠（`rogue_3_relic_book_6`） | `selector.profession` 在这里是「按谁计数」，被当成「对谁生效」 | 全体攻速 +12 × 层数，层数填场上狙击人数，上限 8 |
| 刻勋之手（`rogue_2_relic_fight_131`） | 攻速不跟层数 | 攻击、生命、攻速都按层数，上限 99 |
| 厄运火杆（`rogue_6_enemy_hp_savage`） | 敌人生命 -40% 被当成我方生命 +60% | 敌方生命 ×0.6，只在同一件藏品 `layer_pass_stage` 列出的关卡里生效 |
| 医者-地缘策略（`rogue_6_medic_book_2`） | `selector.profession` 在这里是「谁的范围」，被当成「对谁生效」 | 地面干员阻挡数 +1 × 层数，层数填罩住该干员的医疗人数 |
| “见衡”（`rogue_5_attri_down[unbalance]`） | 敌人防御、法抗 -30% 被减成我方的 | 敌方防御、法抗 ×0.7，带勾选项，默认勾上 |
| 襁褓巨龙（`rogue_6_start_3`） | 敌人生命 -50% 被当成我方生命 +50% | 敌方生命 ×0.5，只在前两个区域的普通、紧急作战里（按关卡 id 判断） |
| 花-驰道长等 9 件（`rogue_5_left_or_right_most_tile_col[attri_up]`） | 花-驰道长左右两列各写一份，被算了两遍 | 左右都有时只取一侧，其余转给通用黑板 |
| 鸣脊兽、老磨盘（`rogue_5_attack_speed_up_not_in_skill`、`rogue_5_attribute_up_when_take_damage`） | 攻速不跟层数 | 攻速 × 层数，封顶是 `max_stack_cnt` |
| 不灭的火炬（`rogue_3_rangedATKSpeedUp`） | 攻速不跟层数 | 攻速 +30 × 层数，层数填周围 4 格有几名干员 |
| 界园的《归来》、设计师量尺、“法术杀手”（`rogue_2_attr_up[evade]`） | 三件相加 | 一起触发时只有最高的一份起作用（`relics/same-key.ts` 的 `supersededBy`）。别的主题里《归来》换了键（`rogue_2_attr_up_2[evade]`），和《光耀卡西米尔》相加 |
| 久居之手（`rogue_4_special_hand[time]`） | 不封顶 | 攻击力 × 层数，单独带最多 5 层；萨卡兹那件带着锈刃-久居时最多 8 层（`residentLayer` 从选中的藏品里找） |
| 后土残片（`rogue_5_atk_up_when_skill_start[global]`） | 选择器写的是「谁开技能」，被当成「对谁生效」 | 全体攻击力 +40%，条件由勾选项说明 |
| 电弧的掌机（`rogue_5_token_attri_up_aura`） | 召唤物的加成给了干员本人 | 只给召唤物，层数填场上有几名召唤物 |
| 断杖-新典训（`rogue_6_caster_attack`） | 会减成术师自己的法抗 | 敌方法抗 -5 × 层数，上限 5 层 |
| 诛戮之手（`rogue_6_damage_scale_in_range`） | 漏掉增伤，反而把需要另一件藏品才触发的再部署 −50% 算了进去 | 物理、法术增伤 ×2，按最佳情况恒生效 |

**几件藏品用同一个效果键**时，常驻的加成几份都算；由触发挂到干员身上的，要查同时是不是只启用一份。只启用一份的登记进 `relics/same-key.ts` 的 `ONE_AT_A_TIME`，黑板的 `apply` 里先问 `supersededBy`。

**同一件藏品的两条 buff 写同一个槽位**也要当心：冰中火用 `enemy_damage_scale[ep]` 和 `enemy_take_element_damage_up[fix]` 分别表示元素损伤和元素伤害，计算器只有一个元素倍率，所以后一个 key 发现前一条已经写过就跳过。注册新 key 之后，重跑[覆盖探针](14-relic-triage.md#3-数据更新后怎么查漏)，对比前后的 `coverage-*.json`，确认没有牵连别的藏品。

另有三块不对应藏品，只供主题机制使用：`topic_enemy_damage_resistance`、`topic_char_atk`（干员局内攻击力，“倾斜沙丘”）、`char_attribute_final_scaler`，见 [11-topic-config.md 第 4 节](11-topic-config.md#4-主题机制mechanics)。

算不出数的藏品各归哪一类、哪些该算而没算，见 [14-relic-triage.md](14-relic-triage.md)；适配完一件，要从登记表里销项。

落点由 `test/DamageCalculator/relic-routing.test.ts` 锁定。新增这类藏品时，把解包 buff 原文加进它的夹具，并写明应当落在哪个槽位。

## 5. 名单同步清单（改完独立黑板别忘了这些）

全部在 `utils.ts`（层数初值在 `relicUtils.ts`）。漏改都是**静默**的——不报错，只是数值不对或选项不显示。

| 场景 | 要改的数组 | 漏改症状 |
|---|---|---|
| buff 带了通用黑板不认识的数值 key | `allowedBlackboardKeyMap` | 整个 buff 被判不生效，藏品"没效果" |
| `buff.key` 以 `global` 开头、效果作用于干员 | `allowedBlackboardValueStrs` | 全局类 buff 不被纳入 |
| 效果实际施加于敌人（但 key 不以 enemy 开头） | `blackboardValueStrsForEnemy` | 被当成干员增益处理 |
| 效果带层数（且 key 不以 `layer_` 开头） | `layerValueStrs` | 层数不生效或叠层判定错 |
| 局内生效的藏品 | `inGameRelicNames` | 被错算进局外乘区，数值偏 |
| 同系列藏品层数应联动 | 对应的 `*_layer_sync`（如 `assertions_layer_sync`、`sizhuke_layer_sync`） | 改一件层数其余不跟随 |
| 决定不实现 / 无法实现 | `disallowedRelicNames`（按中文名）或 `disallowedValueStrs`（按 valueStr） | 一直进 `invalidRelics` 或算出错值 |
| 初始层数应为 0 | `relicUtils.ts` 的 `zeroInitLayerRelicNames` | 默认从 1 层起算 |
| 初始层数应为满层（战斗里自己叠上去的） | `relicUtils.ts` 的 `fullInitLayerValueStrs`（按 valueStr） | 默认只算 1 层，比最佳情况低 |
| `disallowedValueStrs` 加了一条 | `relics/notes.ts` 的 `UNCOUNTED_EFFECTS` 补上没算的是哪一样，界面接在「未计入」后面 | `relic-options.test.ts` 失败 |

> 这些名单是"必随版本漂移"的内容，已由 `pnpm docs:gen` 导出到 [generated/allowed-keys.md](generated/allowed-keys.md)。改名单后请重跑生成脚本。

### 5.1 两张黑名单的区别，以及时间窗口型怎么暂缓

| | `disallowedRelicNames` | `disallowedValueStrs` |
|---|---|---|
| 匹配 | 藏品中文名，整件作废 | buff 黑板里任一词条的 `valueStr`，只停这一条 buff |
| 检查位置 | `applyRelic` 开头 | 两个通用黑板的 `isActive`；`applyAnyRelics` 也跳过 |
| 界面 | 置灰，不可选 | 整件没有别的效果写进乘区就置灰；还有别的效果的可选，卡片角上标「部分计入」，说明后面写是哪一样 |
| 对已注册的独立黑板 | 有效 | **无效**：独立黑板先被分发，不经过这项检查 |

**时间窗口型**（[ADR-0007](adr/0007-relic-adaptation-scope-and-best-case.md) 第 2 条）如果带有 `atk`、`max_hp` 这类通用 key，不处理就会被当成常驻加成。做法是把它的 `valueStr` 登记进 `disallowedValueStrs`，行尾注释写清持续时间。现有例子：坚御之手（60 秒内递减）、慑空之手（5 秒）、rogue_6 的波纹之手（3 秒）。整件藏品只有这一个效果时，两张名单的结果一样，都会置灰；同名藏品在别的主题里是另一种效果的（波纹之手），只能用 `disallowedValueStrs`，按名字拉黑会误伤。

同一张名单也用来停掉「加成对象不是干员本体」的 buff：支柱-次要战场（召唤物）、范式中和仪（敌人在【国度】里的攻速）、猎犬咖啡的「敌人 3% 概率生命 +100%」。翱翼也在里面：只有起飞的单位才有，能选的干员里没有出手时在飞的。

能不能选由 `relics/availability.ts` 的 `getDisabledRelicIds` 统一判断：写进乘区的、带国王套标记的、带勾选项的可选，再加两张例外名单。

### 5.2 登记一个勾选项（条件成不成立由用户定）

适合「条件清楚、只有成立和不成立两种」的藏品。选择列表的卡片上，勾选框和条件是游戏说明下面的一行；小图标没有地方放字，框在右下角，悬停提示里有同样的一行；界园的通宝在自己的卡片上。状态是 `RelicWrapper.conditionOn`，用户没动过时不带，已选栏、选择列表、页面底部读写的是 store 里同一个值。

1. 找到带条件的那条 buff 的效果键（黑板里 `key` 那一项的 `valueStr`，同 4.1 节）。没有这一项、条件写在 `condition_key` 里的（私人巫术终端），键写成 `buff.key[条件=取值]`。两样都没有的登记不了，要先注册独立黑板。
2. 在 `relics/conditions.ts` 的 `RELIC_CONDITIONS` 加一行：键、条件 `label`、默认值 `defaultOn`。`label` 就是勾选框后面的字，写成「只阻挡着 1 名敌人」这样的短条件。`defaultOn` 怎么取见下表。
3. 勾上时上不上面板，按 5.6 节登记：部署完就定下来的（站在哪、旁边有谁、这一局的状态）上，打起来才触发的不上。
4. 不用改黑板：选中的藏品先由 `useSelectedRelics` 把没动过的勾选项按现在的处境定下来（`settleConditions`），`applyRelic` 在分发之前统一检查，没勾的那条 buff 不算，同一件藏品的其他 buff 照算。自己拼藏品列表的地方也要先过一遍 `settleConditions`。
5. 公式路径不算的效果也可以登记，写上 `notComputed: true`，界面标「未计入」。溃决之手就是这样。条件成立时干员身上还会多出别的加成、又没有算进来的，写进 `note`，会接在假设后面（猎犬病特效药：爆发自己给的攻速）。
6. 把解包原文加进 `test/DamageCalculator/data/relic-routing.json`，在 `engine/triggered-relics.test.ts` 里加一行：勾上、不勾各是多少，面板上有没有。

| 哪一类 | `defaultOn` | 例子 |
|---|---|---|
| 加成 | `true`。条件维持不住的也一样，由用户取消 | 《归来》、封神令；“见衡”每次失衡只有 10 秒，溃决之手的 +50% 只在击败前一瞬间 |
| 减成 | `false` | 未叙魔王残片、厉-无皎之昧 |
| 看处境才知道成不成立得了的 | 写成函数，收 `ConditionSituation`，现在这样一定成立不了的返回 `false` | 要阻挡 n 名敌人的用 `canBlock(n)`：场景选项「阻挡敌人」选了否、远程位又没带洁白的舞鞋、自己的阻挡数（含模组）不够，都不勾。魔王的旗帜要目标生命是满的，带着按目标生命 1 算的国王套时不勾 |

写成函数的只管用户没动过的时候。用户自己勾过，换干员、换场景选项都不再变。

限制：一件藏品只能有一个勾选项；同名藏品按各自的 id 存，互不联动。用户动过的勾选和层数会存在浏览器里，刷新后还在；没动过的不存，照当时的默认值来。

**默认值的口径**：项目负责人的要求是「可开关的内容先按最高档设」。怎么落到藏品上是执行时的解读，不是原话：勾选项照上表；战斗里自己叠上去的层数默认叠满；「干员当前生命」不动。层数逐类：

| 层数怎么来 | 初始 | 哪几件 |
|---|---|---|
| 战斗里自己叠上去的 | 满层 | 轰鸣之手、碎靶之手、断杖-新典训（5）、钝爪-新典训（6）、掠食之手（10）、久居之手（5） |
| 同上，但多半叠不满，是最佳情况，要用户按实际改小 | 满层 | 鸣脊兽（40，技能转得快的叠不满）、老磨盘（10，要受到 10 次伤害）、《拳经三问》（40，一场很难用 40 次技能） |
| 靠击败敌人永久累计的 | 1，**没有按最高档处理，等项目负责人定** | 刻勋之手、仇名录 |
| 手里有几件、编队或场上有几个人、跨战斗累计 | 不变（多数是 1），**没有按最高档处理，等项目负责人定** | 投币玩具、突击协议、折戟-战吼、圆石祭坛、米诺斯颂诗、不灭的火炬、电弧的掌机、悲伤的红、襁褓九头蛇等其余带层数的 |

层数框后面写着上限（`shownLayerCap`，如「/ 40」），看得出填的是不是满层；数据里没写上限或写 999 的不写。框里填的其实是人数、件数的，框前面写明填什么（`layerLabel`：「人数」「数量」「零件」「新区域」；后面还跟着上限的最多两个字，不然窗口 1024px 时会伸出卡片），其余写「层数」。久居之手取单独带时的上限 5 层。萨卡兹那件带着锈刃-久居能到 8 层，要手动填，没带时填多了也只算 5 层。

轰鸣之手、碎靶之手、掠食之手、久居之手、鸣脊兽、老磨盘、《拳经三问》都要打起来才叠，不上面板。

### 5.3 登记一件「加成随干员生命变化」的藏品

`relics/operator-hp.ts` 的 `OPERATOR_HP_BUFFS` 按效果键登记它在哪一头吃满：`full`（满血）或 `low`（30% 生命）。

1. 加一行键。前提是解包在另一头给的加成是 0（`min_*`、`max_*` 有一个是 0），不是 0 的话现在的「不匹配就整条不算」不成立。
2. 独立黑板的 `isActive` 里加 `isActiveAtOperatorHp(input.buff, input.relics)`，`apply` 照写那一头的最大加成。
3. 在 `relic-options.test.ts` 的「干员当前生命」里加用例。

带了登记过的藏品，选择藏品页和主页面底栏上沿都会出现「干员当前生命」（同一个组件 `RelicSection/OperatorHpOption.tsx`），两个选项后面跟着带了的、这时吃得到加成的藏品名。吃不到的藏品，图标和卡片里的内容变灰（`isInactiveAtOperatorHp`、`INACTIVE_LOOK`），和用户手动停用的（整格很淡、颜色还在）分得开。没选过时，只带低血类的按 30%，否则按满血；用户选过的优先，取消最后一件相关藏品后忘掉。现在登记了三个键，对应 8 件：古乔治营养原浆（水月、萨卡兹、界园）、紧急活性剂（水月、萨卡兹、界园、黑流树海）、热辣可可（黑流树海）。止痛片（生命越低技力回复越快）是同一类，但公式路径现在没有算它，没有登记。

### 5.4 「给了某一名干员」的藏品

黑流树海有几件把效果给「进阶的那名干员」或「下一个招募的干员」，数值在解包的 `charBuffData`，藏品的黑板里没有，后端也没有下发。`relics/assigned-buffs.ts` 的 `ASSIGNED_CHAR_BUFFS` 手抄了 7 件，`getRelicsData` 用 `withAssignedBuffs` 并进藏品数据，之后和普通藏品一样算，一律当作给了当前这名干员。

加一件：抄 `charBuffData` 的 buff 原文，补一条 `selector.profession`（解包没写，由进阶券决定；不限职业的写全 8 个，和别的藏品的写法一致，不然会连召唤物一起算），再按第 2 节判断走哪个黑板。没有算进伤害的，写上 `notComputed: true`，界面整件标「未计入」（指中狼）。然后带 `DATA_PATH` 跑 `relic-assigned-buffs.test.ts` 对账，在分诊登记表销项。

### 5.5 这几类怎么算进伤害

伤害由后端计算，说明在后端仓库。这里登记的条件、层数和「干员当前生命」会随计算请求一起发过去。

### 5.6 登记一种效果上不上面板

面板表显示的是游戏里干员身上的数，只算部署完就有的。会改动面板的每一种效果，都要写进 `relics/on-panel.ts` 的一张表：

1. **问一句**：只部署了他自己、没有敌人、满血、什么都没触发，他身上有没有这个加成？页面上填得了的处境（层数、人数、伺烛客、化境地块，还有勾选项里部署完就定下来的那些）当作已经满足。只给某一名干员的（随机一名、第 5 名部署的、待部署区最左侧的……），选中就当作给了当前这名：凝冰砥石、无惧之刃、长明灯引、四方绘料、四时丹青毫、艺影、商影、同行者都上面板。
   - 有：键写进 `ON_PANEL_EFFECTS`；没有 `key` 条目、写的就是属性的，看 `ON_PANEL_KEYS` 有没有它的 `buff.key`。
   - 没有，或者要看页面上没有地方填的东西：带勾选项的也一样，勾上只影响伤害。写进 `OFF_PANEL_EFFECTS`，值是「什么时候才有」，会原样给用户看，接在藏品名后面。
   - 刚部署完一定有、开技能时已经没了：写进 `OFF_PANEL_EFFECTS`，再加进 `BASE_ONLY_EFFECTS`。
2. 前端手写的主题机制看不出带条件，按条目 id 写进 `OFF_PANEL_MECHANICS`。
3. 带 `DATA_PATH` 重新生成夹具（命令在 `panel-effects.report.test.ts` 文件头），再跑 `panel-effects.test.ts`。漏登记的、两张表都有的、说不出什么时候才有的，它会列出来。

算不算进伤害是另一件事，见 5.5 节。

### 5.7 界面上能写什么

1. 游戏自己的说明（藏品的 `usage`、机制的 `description`）原样显示，一个字不改。
2. 控件、标签、数字、颜色、位置能说清的，不写句子：条件是勾选框后面的几个字，层数的上限是「/ 40」，没有加成的变灰。用不上的控件不显示。全站的写法见 [DESIGN.md](../../../../../DESIGN.md) 的「Voice & Content Strategy」。
3. 没有算进结果的必须标（`relics/status.ts`）：整件都没有算的是灰色「未计入」；只算了一部分的是橙色「部分计入」，说明后面写「没有算：」加是哪几样，不写为什么。选中的藏品还要按现在的干员、敌人再看一遍，并上这次结果里说没有算的（`selectedRelicStatuses`），所以结果区的「计算假设」里不再单独列藏品。用户停用的写「已停用」，盖过前两种。通宝、主题机制照旧用黄色「未计入」。结果区的「未计入」说的是和伤害有关、还没有算的，写成短语（「元素损伤」「有屏障时伤害提高」），不写键名；和伤害无关的（部署费用、地图、奖励、我方生存）不列。没有登记过的只写「有一部分效果」，怎么查、怎么登记见后端仓库的 `engine-client.md`。
4. 原文没写的数值只写数，如「+10%」。非解释不可的放标题旁的问号里，不超过 20 个字。
5. 怎么来的、什么时候出现、按什么口径算，写进代码注释和文档。`relic-cards.test.ts`、`topic-mechanics.test.ts` 核对卡片和面板上没有多出来的字。

## 6. 通宝（copper）

通宝是 rogue_5（界园）特有项，但在代码里**没有独立类型**，与藏品同表同构：

- **识别**：`Rogue5Selector.tsx` 用 `id.includes("copper")` 从 relics 表里捞出通宝。
- **生效路径**：通宝不进 `CalculatorInput.relics`，而是经主题特殊项（topicSpec）强转成 `RelicDataExt & RelicWrapper` 走 `analyzeTopicSpec` → 同一套 `applyRelic` 管道（详见 [05-topic-spec-and-enemy-spec.md](05-topic-spec-and-enemy-spec.md)）。
- **置灰判定**：`getRogue5Coppers`（`use-rogue5-topic-spec-items.ts`）对每个通宝跑 `applyAnyRelics`，收集产生了数值的 tooltip（按 `relic.name`）；名字没出现在结果里的通宝 `disabled = true`（UI 置灰，表示"计算器还没适配"）。
- **适配方式**：与藏品完全一致——能走通用黑板就走，不能就在 `blackboard.ts` 注册独立黑板。现有通宝独立黑板案例：`rogue_5_character_sp_zone_attri_up`（画人间）、`env_001_storm`（厉-无皎之昧）、`attri_up_filter_level_cost`（奔兽战车）。

> ⚠️ `applyAnyRelics`（`calculator/debug/print-relics-info.ts`，标了 `@deprecated`）**跳过 `isActive`**、无条件 apply 所有 buff，因此互斥 buff 会同时生效。它**只能用于"是否已实现黑板"的判定**（通宝置灰正是这个用途），**不能用于数值验证**。数值验证必须走 `analyzeRelics` 真实路径。
>
> ⚠️ 独立黑板里读 `input.relics` 时注意：**通宝路径下 `relics` 只包含已激活的主题特殊项，而非全部藏品。** 依赖 `relics` 扫描的逻辑（如波纹之手的前置藏品检测、奔兽战车的费用累加）在"藏品路径"和"通宝路径"下语义不同。

## 7. 失败模式排查表

| 症状 | 根因 | 排查入口 |
|---|---|---|
| 新藏品完全没效果 | buff 的数值 key 不在 `allowedBlackboardKeyMap`；或独立黑板注册键（`key=='key'` 词条的 valueStr）拼错，`isRelicBlackboard` 判否后落回通用黑板而通用黑板消化不了 | `debugRelic` 看分支与 `invalidRelics`；核对注册 valueStr |
| 结果区写着「有一部分效果」 | 这条效果没有登记 | 后端仓库的 `engine-client.md` 第 2.4 节 |
| 效果只生效一部分 | 通用黑板"部分消化"：只吃到 `atk` 等已知 key，丢掉特殊条件词条，且不报错 | 看 `invalidRelics` 是否**没有**它（说明被部分消化） |
| 数值翻倍 / 减半 | 正负双语义（3.5）抄错符号；或层数双轨（3.4）多乘/漏乘 `relic.layer` | 对照 4.3 与 3.4 |
| 局内藏品数值偏 | 名字没进 `inGameRelicNames`、key 不含 `buff`/`ability`，被算进局外乘区 | 3.3 |
| 有数值，但加到了错误的一方，或限时效果成了常驻 | 通用黑板照单全收 | 4.5 节、5.1 节 |
| 独立黑板清单里漏项或说明为「—」 | key 不是字面量，或注释不是紧邻的单行 JSDoc | 4.2 节 |
| 加成溯源 / 面板里看不到该藏品 | `apply` 的 `NumericLiteralNode` tooltip 没填 `relic.name`（拼错或硬编码错字） | 4.2 铁律 2 |
| 通宝一直置灰 | `applyAnyRelics` 跑下来没产生数值 = 没适配；或 tooltip 不等于 `relic.name` 导致有效性判定丢失 | 第 6 节 |

排查方法的完整版（`debugRelic` 日志怎么读、断点怎么打）见 [07-debugging.md](07-debugging.md)。把"新藏品 buff 量"做成自动报告的方案见 [10-relic-buff-verification.md](10-relic-buff-verification.md)。已确认的存量数据笔误见 [known-issues.md](known-issues.md)（自动验证对账前必读）。
