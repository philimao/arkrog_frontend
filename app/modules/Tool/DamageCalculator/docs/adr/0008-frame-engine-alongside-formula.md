---
status: 现行
last-verified: 2026-12-24
sources:
  - app/modules/Tool/DamageCalculator/calculator/calculator.ts
  - app/modules/Tool/DamageCalculator/calculator/CalcCenter.tsx
  - app/modules/Tool/DamageCalculator/OperatorSection/EngineResultDisplay.tsx
  - app/modules/Tool/DamageCalculator/OperatorSection/FormulaResult.tsx
  - app/modules/Tool/DamageCalculator/OperatorSection/OperatorAttributes.tsx
  - app/modules/Tool/DamageCalculator/calculator/simulate/random-probability.ts
  - app/modules/Tool/DamageCalculator/engine-api/types.ts
  - app/modules/Tool/DamageCalculator/engine-client/client.ts
---

# ADR-0008：自建逐帧引擎，伤害以引擎为准；引擎放在后端，用 TypeScript，不用 Rust/WASM

| | |
|---|---|
| 状态 | 现行。2026-12-23 立，当时引擎放在前端；2026-12-24 改第 2 条，引擎搬到后端；同日改第 1 条，引擎结果成为主结果，公式的伤害数字收起。接替 [ADR-0002](0002-expectation-formula-vs-frame-simulation.md)；[ADR-0001](0001-pure-ts-over-wasm.md) 继续有效 |
| 决策归属 | 引擎放在后端，是因为项目所有者要求引擎的规则不放进公开仓库；伤害以引擎为准，是所有者定的。其余各条由执行方先行推进，待所有者确认 |

## 背景

期望公式一次性求值，表达不好概率触发、限时覆盖和攻击节奏。它的问题也不只是粗：看代码发现，干员伤害有多处漏乘、重复乘或用错阶段。这些分散在各份手写脚本里，逐个修不解决结构问题。

备选有三个：继续修公式；复刻整个战场的大型模拟器；自建一个只做「站桩靶子 + 指定练度 + 藏品」的小内核。

## 决策

1. **新增一个逐帧引擎，伤害以它为准；公式的计算原样保留，伤害数字收进默认折叠的区域，仅供对照。** 引擎给不出数、公式有数时自动展开。引擎可以算同一格里的几个敌人（显示合计和每个各多少），公式只算一个，这时两边不对比。面板、敌人属性、藏品加成仍由公式那一套算，引擎的输入也从那里来；例外是干员区「技能面板」的攻击力、防御、生命、攻速，引擎给了就用引擎的，因为多数公式脚本没有写技能加成（[第 4.2 节](../13-engine-client.md#42-干员区的技能面板)）。最初（2026-12-23）是两者并排展示，2026-12-24 改成现在这样；布局见 [13-engine-client.md 第 4.1 节](../13-engine-client.md#41-结果区怎么摆)。引擎不依赖 React、store 和 `BuffContext`，输入输出是带版本号的纯数据。
2. **引擎放在后端，用 TypeScript 写，暂不引入 Rust/WASM。** 2026-12-24 起引擎在后端仓库，前端只留公开的类型、适配层、调用端和界面，见 [13-engine-client.md](../13-engine-client.md)。没有选 Rust/WASM 有两个理由：放在前端的 WASM 仍然会随页面发出去，只是不公开源码；速度上也没有必要，同一套规则的小样里，WASM 只比数据导向写法的 TypeScript 快 1.4～2.2 倍。
3. **干员的数值从解包数据读，按干员 id（`char_xxx`）注册。** 不复用 `calculator/charImpl/` 里的常量，那里有写死、写错的。
4. **引擎对不对，不拿公式路径当标准。** 公式路径有已确认的缺陷，与它一致等于复刻缺陷。引擎的规则不在这个仓库里。
5. **不支持的输入显式报出。** 不认识的技能、模组、藏品效果都要出现在结果里，不沿用藏品黑板的静默跳过。
6. **冻结项不动。** 概率判定的实现与 `calculator/simulate/random-probability.ts` 的 `checkProbability` 保持一致（[ADR-0006](0006-exact-golden-values-and-frozen-prng.md)）；金值基线不改。

对 ADR-0002 四条重启条件的回应：

| 原条件 | 回应 |
|---|---|
| 离散化规范成文，并与公式路径的口径对齐 | 规范已成文，在后端仓库。不与公式路径对齐，理由见第 4 条 |
| 定义伤害记录到三段输出的聚合口径 | 已定义；对外的外形是 `engine-api/types.ts` 的 `EnginePublicSummary` |
| 概率判定走 `checkProbability` | 保持 |
| 与期望路径在无概率用例上差异为零 | **放弃这个标准**，理由见第 4 条。公式路径只用来对比 |

## 后果

正面：

- 干员的数值来自数据而不是抄写，模组、天赋跟着界面选择走。
- 攻击节奏、技力、概率有统一的实现，不再由每份脚本各写一遍。
- 前端打包体积和页面计算量不受引擎影响；引擎的规则不随页面发布。

负面：

- **两套结果并存。** 同一个技能，公式和引擎可能给出不同数字。页面以引擎的为准，公式的收起来，点开时写明差多少。
- **引擎依赖后端。** 连不上或服务忙时，引擎没有结果，页面自动展开公式的估算；公式没有实现的技能就没有伤害数。
- **两个仓库要对齐。** 类型文件各有一份，靠 `ENGINE_API_VERSION` 对齐；适配层变了，要给后端的测试重新导出输入。
- **战场是简化的。** 一名干员打一个站桩敌人，敌人不死、不行动。界面上显示当前假设和没有算进去的东西。
- **没有选 Rust。** 所有者最初的设想是参照 Rust 引擎做高性能引擎。如果看重的是 Rust 本身，那是产品目标，应由所有者提出并推翻第 2 条。
- **引擎的数据要维护。** 游戏更新可能让它过时，维护办法见后端仓库。

## 推翻条件

**搬回前端。** 所有者决定引擎的规则可以公开。

**改用 Rust/WASM（只推翻第 2 条的语言部分）。** 服务器的计算成本或延迟成了实际问题，并且查明瓶颈在内核；至少两个人能维护 Rust 代码。需求变成藏品组合搜索、多干员同场时，也应重新讨论。

**下线公式的伤害计算。** 它现在的用处是引擎给不出数时顶上、和引擎对照。引擎覆盖了全部在用的干员技能、并且不再需要这两样时，才考虑。面板和加成分析不在其内，引擎的输入靠它们。
