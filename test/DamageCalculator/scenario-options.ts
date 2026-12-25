import type { ScenarioOption } from "~/modules/Tool/DamageCalculator/engine-api/types";

/** 手写的场景选项，每一种类型都有，都没写 `when`（旧版本的后端就是这样）。不靠真清单里正好有哪些 */
const blocking: ScenarioOption = { key: "blocking", label: "阻挡", kind: "boolean", default: { melee: true, ranged: false } };
const placed: ScenarioOption = { key: "placed", label: "摆好了", kind: "boolean", default: true };
const policy: ScenarioOption = {
  key: "policy",
  label: "怎么放",
  description: "攒着放还是马上放",
  kind: "choice",
  choices: [{ value: "asap", label: "马上放" }, { value: "burst", label: "攒满连放", description: "先攒满" }],
  default: "asap",
};
const count: ScenarioOption = { key: "count", label: "几个敌人", kind: "count", min: 1, max: 3, default: 1 };
/** 后端比页面新，发来了页面不认识的类型 */
const unknown = { key: "future", label: "以后的", kind: "slider", default: 5 } as unknown as ScenarioOption;
const all = [blocking, placed, policy, count, unknown];

export const everyKind = { blocking, placed, policy, count, unknown, all };
