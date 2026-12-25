import type { OperatorHp, RelicBuff, RelicWrapper } from "~/types/gameData";

/**
 * 「干员当前生命」选项：满血 / 30%。
 *
 * 有的藏品生命越高加成越高（满血时最大），有的生命越低加成越高（30% 时最大），两类不能同时吃满。
 * 按效果键登记它在哪一头吃满；在另一头，解包给的加成都是 0，所以不匹配时整条不算。
 *
 * 选项存在藏品的界面状态 `RelicWrapper.hpState` 上（同一主题里这几件存同一个值），
 * 这样公式和逐帧引擎拿到藏品列表就能判断，不用再多传一个参数。没有选过时是 undefined，按下面的默认规则取。
 */
export const OPERATOR_HP_BUFFS: Record<string, OperatorHp> = {
  "rogue_2_hp_ratio_to_attr_add[atk]": "full", // 古乔治营养原浆
  "rogue_2_hp_ratio_to_attr_add[attack_speed]": "low", // 紧急活性剂
  "passive_hp_ratio_to_attr_add[atk]": "low", // 热辣可可
};

type HpRelic = { buffs: RelicBuff[] } & Partial<Pick<RelicWrapper, "hpState">>;

const bestHpOfBuff = (buff: RelicBuff): OperatorHp | undefined => {
  const key = buff.blackboard.find((bb) => bb.key === "key")?.valueStr;
  return key ? OPERATOR_HP_BUFFS[key] : undefined;
};

/** 这件藏品在哪一头吃满；与干员生命无关的返回 undefined */
export function bestOperatorHp(relic: { buffs: RelicBuff[] }): OperatorHp | undefined {
  for (const buff of relic.buffs) {
    const best = bestHpOfBuff(buff);
    if (best) return best;
  }
}

/**
 * 干员当前生命取哪一头。`relics` 要给全部选中并且生效的藏品。
 *
 * 用户选过的照用户的；没选过时，只带低血类的按 30%，其余按满血——
 * 只带一类时等于各自的最佳情况，和有这个选项之前的结果一样。
 */
export function resolveOperatorHp(relics: HpRelic[]): OperatorHp {
  const involved = relics.filter((relic) => bestOperatorHp(relic));
  const chosen = involved.find((relic) => relic.hpState)?.hpState;
  if (chosen) return chosen;
  return involved.length > 0 && involved.every((relic) => bestOperatorHp(relic) === "low") ? "low" : "full";
}

/** 按当前生命，这条效果吃不吃得到 */
export function isActiveAtOperatorHp(buff: RelicBuff, relics: HpRelic[]): boolean {
  const best = bestHpOfBuff(buff);
  return !best || best === resolveOperatorHp(relics);
}

/** 选中并且生效的藏品里，这件按当前生命整件都没有加成，界面上变灰。`selected` 要给全部选中并且生效的藏品；没选的、用户手动停用的不算 */
export function isInactiveAtOperatorHp(relic: { id: string }, selected: (HpRelic & { id: string })[]): boolean {
  const buffs = selected.find(({ id }) => id === relic.id)?.buffs ?? [];
  return buffs.length > 0 && buffs.every((buff) => !isActiveAtOperatorHp(buff, selected));
}
