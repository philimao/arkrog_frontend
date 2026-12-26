import type { CharData, RelicBuff, RelicWrapper } from "~/types/gameData";
import type { CharInput } from "~/stores/damageCalculator/calcTypes";

/**
 * 藏品上的勾选项：「这个条件现在成不成立」。选择列表的卡片上是游戏说明下面的一行，小图标上是右下角的一个框。
 *
 * 带条件的藏品，公式一直按「最佳情况一直生效」算（ADR-0007）。登记在这里的，由用户决定条件算不算成立，没勾就不算。
 * 按效果键（buff 黑板里 `key` 那一项的 valueStr）登记，不按藏品名：同一个效果在几个主题里往往有好几件同名藏品。
 * 怎么登记一件新的，见 docs/03-relic-adaptation-guide.md 第 5.2 节。
 */
export interface RelicCondition {
  /** 勾选框后面的字。藏品自己的说明就在上面，只写条件本身，越短越好 */
  label: string;
  /**
   * 用户没动过时勾不勾。能勾的先按最高档：加成的勾上，减成的不勾。
   * 写成函数的要看处境：现在这样一定成立不了的不勾，用户照样能自己勾上
   */
  defaultOn: boolean | ((situation: ConditionSituation) => boolean);
  /** 条件成立时还会有、但没有算进来的。接在假设「……一直成立算」后面 */
  note?: string;
  /** 公式路径不算这个效果（伤害倍率归逐帧引擎），引擎也还没有接：勾不勾结果都一样，界面上标「未计入」 */
  notComputed?: boolean;
}

/** 定默认勾不勾时要看的。不知道的（测试夹具、还没有选干员）不写，按成立得了算 */
export interface ConditionSituation {
  charData?: CharData;
  charInput?: CharInput;
  /** 全部选中并且生效的藏品 */
  relics?: { buffs: RelicBuff[] }[];
  /** 场景选项「阻挡敌人」。这名干员没有这个选项时不写 */
  blocking?: boolean;
}

const valueStrOf = ({ blackboard }: RelicBuff, name: string) => blackboard.find((bb) => bb.key === name)?.valueStr;

/** 洁白的舞鞋：远程位的干员能放到低地，那时挡得住人 */
const allowsLowGround = ({ buffs }: { buffs: RelicBuff[] }) =>
  buffs.some((buff) => buff.key === "deck_card_buff" && valueStrOf(buff, "selector.buildable") === "ranged" && buff.blackboard.some((bb) => bb.key === "buildable_type"));

/** 干员自己的阻挡数，算上模组。藏品加的不看：那时默认不勾，用户自己勾 */
function ownBlockCount({ charData, charInput }: ConditionSituation): number {
  const phase = charInput?.phase ?? charData?.phases?.at(-1);
  const block = phase?.attributesKeyFrames[0]?.data.blockCnt ?? Infinity;
  return block + (charInput?.uniEquip?.attributeBlackboard.find(({ key }) => key === "block_cnt")?.value ?? 0);
}

/** 挡不挡得住这么多人 */
const canBlock =
  (count: number) =>
  (situation: ConditionSituation): boolean => {
    const { charData, relics = [], blocking } = situation;
    if (blocking === false) return false;
    if (charData?.position === "RANGED" && !relics.some(allowsLowGround)) return false;
    return ownBlockCount(situation) >= count;
  };

/** 按目标生命一直是 1 算的：国王套里的几件。和「目标生命已满」不能同时成立 */
const LIFE_POINT_IS_ONE = new Set(["AttackSpeedUp[LifePoint]", "rogue_2_attack_speed_up[life_point]", "rogue_2_atk_up[life_point][king_suit]", "rogue_2_block_cnt[life_point]"]);
const noLifePointOne = ({ relics = [] }: ConditionSituation) => !relics.some(({ buffs }) => buffs.some((buff) => LIFE_POINT_IS_ONE.has(valueStrOf(buff, "key") ?? "")));

const JUST_EVADED: RelicCondition = { label: "刚触发过闪避", defaultOn: true };
const FIRST_MINUTE: RelicCondition = { label: "开战后 60 秒内", defaultOn: true };

export const RELIC_CONDITIONS: Record<string, RelicCondition> = {
  // 溃决之手（萨米）：对目标的伤害随目标生命从 100% 降到 20%，由 +0% 升到 +50%，20% 以下直接击败。
  // +50% 只在击败前一瞬间达到；默认按条件成立算，用户可以取消
  rogue_3_dmgScaleViaTargetHpRatio: {
    label: "目标只剩约 20% 生命",
    defaultOn: true,
    notComputed: true,
  },
  // “见衡”（界园）：敌人防御、法抗 -30%，每次失衡只持续 10 秒；默认按条件成立算，用户可以取消
  "rogue_5_attri_down[unbalance]": { label: "失衡后 10 秒内", defaultOn: true },

  // ── 站在哪、旁边有谁、这一局是什么状态：部署完就定下来的，勾上时面板上也有（`on-panel.ts`）
  "AtkUp[NoAllyInRange]": { label: "周围 4 格没有友方", defaultOn: true }, // 锈刃-遗世独立：特种攻击力 +70%
  "rogue_2_attribute_up_2[random_tile]": { label: "站在那一格上", defaultOn: true }, // 遗落之帜：攻击力 +50%，攻速 +50
  atk_up_locate_on_begin_tile: { label: "在侵入点周围 8 格", defaultOn: true }, // 封神令：攻击力 +100%
  rogue_3_tokenEvolution: { label: "召唤物在场", defaultOn: true }, // 空羽兽：有召唤物的干员攻击力 +60%
  rogue_5_attri_up_limit_game_time: FIRST_MINUTE, // 钝爪-百战：先锋攻击力、防御 +100%
  rogue_6_relic_after_play_time: FIRST_MINUTE,
  "char_attribute_add[FULLSTOMACH=true]": { label: "进战斗时用了灵感", defaultOn: true }, // 私人巫术终端：攻速 +35
  "rogue_4_attack_speed_up[life_point]": { label: "目标生命已满", defaultOn: noLifePointOne }, // 魔王的旗帜：攻速 +30、+50
  "modify_fragment_carry_char_attribute[atk]": { label: "这名干员有负荷", defaultOn: false }, // 未叙魔王残片：攻击力 -30%
  env_001_storm: { label: "在沙尘暴里", defaultOn: false }, // 厉-无皎之昧：攻击力 -60%

  // ── 打起来才触发的：只进伤害，不上面板
  "rogue_2_attr_up[evade]": JUST_EVADED, // 《光耀卡西米尔》攻击力 +70%，《归来》+130%，设计师量尺、“法术杀手”+30%
  "rogue_2_attr_up_2[evade]": JUST_EVADED, // 《归来》
  "rogue_5_attr_up[evade]": JUST_EVADED, // 《光耀卡西米尔》：攻速 +70
  "rogue_3_atk_speed_boost[when_take_dmg]": { label: "刚受到过伤害", defaultOn: true }, // 冰结的躯壳：近战攻速 +40
  rogue_3_relic_fight_34: { label: "刚从异常状态恢复", defaultOn: true }, // 探索者背包：攻击力 +60%
  "rogue_6_char_ep_break_fix[anger]": { label: "狂躁元素爆发期间", defaultOn: true, note: "爆发自己给的攻速 +50 没有算" }, // 猎犬病特效药：攻速再 +50
  "rogue_5_atk_up_when_skill_start[global]": { label: "化境地块上有人刚开技能", defaultOn: true }, // 后土残片：全场攻击力 +40%
  // 挡不住人的干员（远程位、阻挡数不够）默认不勾
  "AtkUp[BlockJustOne]": { label: "只阻挡着 1 名敌人", defaultOn: canBlock(1) }, // 荣耀绶带：攻击力 +100%
  "rogue_5_get_atk_when_blocked[stack]": { label: "阻挡着敌人", defaultOn: canBlock(1) }, // 手镯轮：攻击力 +50%
  "AtkAndDefUp[BlockTwoOrMore]": { label: "刚阻挡过 2 名以上敌人", defaultOn: canBlock(2) }, // 霜牡的肩甲：攻击力、防御 +40%
  "AtkSpeedUpAndEvade[BlockThreeOrMore]": { label: "刚阻挡过 3 名以上敌人", defaultOn: canBlock(3) }, // 雪牝的护手：攻速 +80
};

/** 登记用的键：黑板里的 `key`。没有 `key`、条件另写的，是「buff.key[条件=取值]」（私人巫术终端） */
function registeredKey(buff: RelicBuff): string | undefined {
  const condition = valueStrOf(buff, "condition_key");
  return valueStrOf(buff, "key") ?? (condition ? `${buff.key}[${condition}=${valueStrOf(buff, "condition_value")}]` : undefined);
}

const conditionOf = (buff: RelicBuff): RelicCondition | undefined => {
  const key = registeredKey(buff);
  return key && Object.hasOwn(RELIC_CONDITIONS, key) ? RELIC_CONDITIONS[key] : undefined;
};

/** 这件藏品的勾选项；没有登记的返回 undefined。一件藏品只有一个勾选框，登记时不要让同一件带上两个条件 */
export function getRelicCondition(relic: { buffs: RelicBuff[] }): RelicCondition | undefined {
  for (const buff of relic.buffs) {
    const condition = conditionOf(buff);
    if (condition) return condition;
  }
}

type ConditionalRelic = Partial<Pick<RelicWrapper, "conditionOn">>;

/** 这个勾选项现在勾没勾：用户动过的照用户的，没动过的看处境 */
export const isConditionOn = (relic: ConditionalRelic, { defaultOn }: RelicCondition, situation: ConditionSituation): boolean =>
  relic.conditionOn ?? (typeof defaultOn === "function" ? defaultOn(situation) : defaultOn);

/** 这条效果的条件成不成立。没有登记条件的恒为 true。要看处境的，先用 `settleConditions` 定下来 */
export function isRelicConditionMet(buff: RelicBuff, relic: ConditionalRelic): boolean {
  const condition = conditionOf(buff);
  return !condition || isConditionOn(relic, condition, {});
}

/** 把用户没动过的勾选项按现在的处境定下来，之后公式、引擎、面板看到的是同一个值。`relics` 要给全部选中并且生效的藏品 */
export function settleConditions<T extends ConditionalRelic & { buffs: RelicBuff[] }>(relics: T[], situation: Omit<ConditionSituation, "relics">): T[] {
  return relics.map((relic) => {
    const condition = getRelicCondition(relic);
    return condition ? { ...relic, conditionOn: isConditionOn(relic, condition, { ...situation, relics }) } : relic;
  });
}
