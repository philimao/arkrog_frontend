# test/DamageCalculator —— 测试现状

> ⚠️ `index.test.ts` 的 4 个用例失败是已知状态，不是你的改动造成的；**其余测试都应当通过**。

- 每个测试文件测什么、默认跳过的报告怎么跑、存量失败与类型错误的基线：[docs/testing.md 第 4 节](../../docs/testing.md#4-测试套件现状)。
- 主题测试（`topic-*.test.ts`）各防什么、游戏更新后怎么重跑 `gen-topic-fixtures.mjs`：[模块 11](../../app/modules/Tool/DamageCalculator/docs/11-topic-config.md) 第 6、7 节。
- 金值测试的夹具为什么失效、怎么重建：[模块 09](../../app/modules/Tool/DamageCalculator/docs/09-fixtures-and-baselines.md)。不要为了变绿去改金值基线或绕过断言。
- 逐帧引擎的源码和测试都在后端仓库。这里只有适配层、调用端的测试和给后端用的导出脚本（`engine/`），夹具怎么同步见[模块 13](../../app/modules/Tool/DamageCalculator/docs/13-engine-client.md#6-测试)。
- `legacy/` 是冻结的旧实现，`reports/` 是脚本生成的报告，都不要手改。
