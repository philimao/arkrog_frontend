import type { EngineNotice, EnginePublicResult } from "../engine-api/types";

/** 「未计入」里的一条：哪几样，为什么 */
export interface Uncounted {
  names: string[];
  reason: string;
}

/** 这些来源的 `id` 就是用户自己选的东西的名字 */
const NAMED_SCOPES = ["relic", "topic", "enemySpec"];
/** 其余来源叫什么。`id` 是内部用的编号，不显示 */
const SCOPE_NAMES: Record<string, string> = {
  stageRune: "关卡词条",
  equip: "模组",
  talent: "天赋",
  trait: "特性",
  skill: "技能",
  operator: "干员",
  scenario: "场景",
  sim: "模拟",
  timing: "出手时间",
};

/** 一条提示说的是哪一样 */
function nameOf({ scope, id, message }: EngineNotice): string {
  // 敌人词条的编号后面还接着黑板键，只要前面的名字
  if (scope === "enemySpec") return id.split(".")[0];
  if (NAMED_SCOPES.includes(scope)) return id;
  // 天赋、特性里没有算的多半是模组改的那一项，说「Y 模组」比说「天赋」清楚
  const equip = /^(?:[A-ZΑ-Ωα-ω] )?模组/.exec(message)?.[0];
  if (equip) return equip;
  // 干员特殊配置的编号就是页面上的配置名，潜能的是「潜能.」加属性：开头的汉字比「干员」说得清楚
  const label = scope === "operator" && /^[\u4e00-\u9fff]+/.exec(id)?.[0];
  return label || (Object.hasOwn(SCOPE_NAMES, scope) ? SCOPE_NAMES[scope] : "其他");
}

/**
 * 原因去掉结尾的「没有算进结果」：标题已经说了。
 * - 自己成一个分句的，整个分句去掉，「它的作用」「这一条」「同样」只是指代，跟着去掉
 * - 整句只有一个分句的，只去掉这几个字，剩下的就是没有算的那一项
 * - 去掉就不成句的（「它加的攻击力也没有算进结果」）、整句只说了没有算的，原样留着
 */
export function trimReason(message: string): string {
  const text = message.replace(/。$/, "");
  const clause = text.replace(/[，；：](?:它的[^，；：]{1,3}|这一[条项]|同样)?没有算(?:进结果|进去)?$/, "");
  if (clause !== text || /[，；：]/.test(text)) return clause;
  return text.replace(/(?<=[^也都])没有算(?:进结果|进去)?$/, "");
}

/** 原因开头又是这一样的名字，不说两遍。「技能期」「技能外」是另一个词，不拆 */
function withoutName(message: string, name: string): string {
  const rest = message.slice(name.length);
  if (!message.startsWith(name) || /^[期外]/.test(rest)) return message;
  return rest.replace(/^[的：\s]+/, "");
}

/** 没有算进结果的，全部。原因相同的并成一条 */
export function uncountedOf(unsupported: EngineNotice[]): Uncounted[] {
  const byReason = new Map<string, Set<string>>();
  for (const notice of unsupported) {
    const name = nameOf(notice);
    const reason = trimReason(withoutName(notice.message, name));
    byReason.set(reason, (byReason.get(reason) ?? new Set()).add(name));
  }
  return [...byReason].map(([reason, names]) => ({ names: [...names], reason }));
}

/** 没有算进结果的里面，用户自己选的那些（藏品、主题机制、敌人词条、关卡）的名字 */
export const uncountedPicks = (unsupported: EngineNotice[]): string[] => [
  ...new Set(unsupported.filter(({ scope }) => NAMED_SCOPES.includes(scope) || scope === "stageRune").map(nameOf)),
];

/** 这次计算按什么情况算的，每句只留一次 */
export const assumptionsOf = ({ assumptions, estimated }: EnginePublicResult): string[] => [
  ...new Set([...assumptions, ...estimated].map(({ message }) => message)),
];
