import type { RelicBuff } from "~/types/gameData";

/** 「每进入新区域时加一次」（襁褓九头蛇）。加的是哪一种属性写在 `buff` 那一项里 */
const ZONE_INTO_BUFF = "zone_into_buff";

/**
 * 把「每进入新区域时加一次」换成「每一层加一次」的写法，进过几个新区域由用户填在层数里。
 * 换完就是解包里现成的 `layer_…` 那几种，上不上面板、算不算伤害、有没有层数框都照它们的规矩，不用另外登记。
 */
export function withZoneLayers<T extends { buffs: RelicBuff[] }>(relic: T): T {
  if (!relic.buffs.some(({ key }) => key === ZONE_INTO_BUFF)) return relic;
  return {
    ...relic,
    buffs: relic.buffs.map((buff) => {
      const target = buff.key === ZONE_INTO_BUFF && buff.blackboard.find(({ key }) => key === "buff")?.valueStr;
      return target ? { ...buff, key: `layer_${target}`, blackboard: buff.blackboard.filter(({ key }) => key !== "buff") } : buff;
    }),
  };
}
