import type {
  CharData,
  EnemyData,
  EnemyInput,
  LevelData,
  RelicDataExt,
  RelicWrapper,
  SkillData,
  StageData,
} from "~/types/gameData";
import type { CharInput, RogueInput } from "~/stores/damageCalculator/calcTypes";
import { CalculatorHelper, type BuffContext } from "../../calculator";
import type { BaseNode, ExpressionGroupNode } from "../../calculator/ast";
import type { EnemySpec } from "../../EnemySection/EnemySpecSelector";
import type { ITopicSpecItem } from "../../TopicSpecSection/TopicSpecSelector";
import {
  ENGINE_API_VERSION,
  type EngineInput,
  type EngineInputNeed,
  type EngineModifiers,
  type EngineNotice,
  type EnginePanelModifiers,
  type EngineTokenInput,
} from "../../engine-api/types";
import { getRelicCondition, isRelicConditionMet } from "../../relics/conditions";
import { panelRelics, type PanelPhase } from "../../relics/on-panel";
import { dropSpEffects, filterRelics, filterStageRunes, initialSpOf, initialSpShort, type EffectContext } from "./effects";
import { resolveOperatorData, resolveTokenTalents, toBlackboard } from "./operator-data";
import { asTokenRelic, pickTokenFrame, tokenSkillId } from "./tokens";
import { maxLevelOf, operatorAttributes } from "~/stores/damageCalculator/calcUtils/charUtils";

/**
 * 计算器状态 → 引擎输入。唯一允许接触 `BuffContext` 的地方。
 *
 * 不用 store 里现成的 `globalAnalysisResult`：它经过 `CalculatorHelper.analyzeChar`，
 * 那里会调用干员脚本的 `applyTalent`，把脚本里写死的天赋写进乘区。
 * 这里从空的上下文开始，只走藏品、难度、主题机制、关卡词条、敌人词条这几段；
 * 信赖、潜能、模组白值、天赋、技能都直接按解包数据算。
 */
export interface AdapterState {
  /** `char_xxx`。`charData` 里没有这个字段，用 `findCharId` 从干员表反查 */
  charId: string;
  charInput: CharInput;
  charData: CharData;
  enemyData: EnemyData;
  /** store 里的 `enemyBase`（木桩的数值也在这里） */
  enemyBase: EnemyInput;
  stageData: StageData;
  levelData: LevelData;
  rogueInput: RogueInput;
  enemySpec?: EnemySpec;
  /** 选中并且生效的藏品，与 `CalcCenter` 的 `selectedRelics` 相同 */
  relics: (RelicDataExt & RelicWrapper)[];
  /** 选中并且生效的主题机制，与 `CalcCenter` 的 `topicSpecItems` 相同 */
  topicSpecItems: ITopicSpecItem[];
  dataVersion: string;
  /** 召唤物和它们的技能（store 里的 `token_table`、`skill_table`）。老版本的后端没有 `token_table`，这时引擎报未支持 */
  tokenTable?: Record<string, CharData>;
  skillTable?: Record<string, SkillData>;
  /** 要带哪几种召唤物的数据：引擎清单里这名干员的 `tokenIds` */
  tokenIds: string[];
  /** 要另外带上哪几样：引擎清单里这名干员的 `needs`，没有就不带 */
  needs?: EngineInputNeed[];
  /** 场景选项的值，原样写进输入。界面按清单算好（`engine-client/scenario.ts` 的 `resolveScenario`） */
  scenario: EngineInput["scenario"];
  sim?: Partial<EngineInput["sim"]>;
}

export const DEFAULT_SIM: EngineInput["sim"] = { maxFrames: 15000, deployFrame: 60 };

/** 按名字在干员表里找 `char_xxx`。表里还有同名的装置（Mon3tr 有一个 `trap_624_xb2mtr`），跳过 */
export function findCharId(characterTable: Record<string, CharData>, charData: CharData): string | undefined {
  return Object.keys(characterTable).find((id) => id.startsWith("char_") && characterTable[id].name === charData.name);
}

/** 组里除「基数」以外的各项 */
const contributions = (node: ExpressionGroupNode): number[] =>
  node.children.filter((child: BaseNode) => child.tooltip !== "基数").map((child: BaseNode) => child.calculate());

const sum = (values: number[]): number => values.reduce((a, b) => a + b, 0);

/** 已经接好的敌人词条槽位，与 `CalculatorHelper.analyzeEnemySpec` 的 switch 对应 */
const ENEMY_SPEC_KEYS = [
  "enemy_damage_resistance",
  "in_game_buff_final_add.enemy_def",
  "in_game_buff_final_mul.enemy_atk",
  "in_game_buff_final_mul.enemy_max_hp",
];

/** 乘区里我方的部分 → 引擎的格式。干员和召唤物共用 */
function toModifiers(context: BuffContext): EngineModifiers {
  const { relic_rune_add: outerAdd, relic_rune_mul: outerMul, stage_rune_mul: stageMul } = context;
  const { in_game_buff_add: inAdd, in_game_buff_mul: inMul, global_buff_stack: stack } = context;
  const damageScale = stack.damage_scale.calculate();
  return {
    outer: {
      // 关卡词条是直接倍率，逐条乘；藏品和局外成长是增量，彼此相加
      runeMul: {
        atk: contributions(stageMul.atk),
        def: contributions(stageMul.def),
        maxHp: contributions(stageMul.max_hp),
      },
      add: { atk: outerAdd.atk.calculate(), def: outerAdd.def.calculate(), maxHp: outerAdd.max_hp.calculate() },
      mul: {
        atk: sum(contributions(outerMul.atk)),
        def: sum(contributions(outerMul.def)),
        maxHp: sum(contributions(outerMul.max_hp)),
      },
    },
    atkAdd: inAdd.atk.calculate(),
    atkMul: contributions(inMul.atk).reduce((a, b) => a + b, 0),
    atkFinalAdd: context.in_game_buff_final_add.atk.calculate(),
    atkFinalMul: context.in_game_buff_final_mul.atk.calculate(),
    defAdd: inAdd.def.calculate(),
    defMul: contributions(inMul.def).reduce((a, b) => a + b, 0),
    maxHpMul: contributions(inMul.max_hp).reduce((a, b) => a + b, 0),
    attackSpeedAdd: inAdd.attack_speed.calculate(),
    spRecoveryPerSecAdd: inAdd.sp_recovery_per_sec.calculate(),
    damageScale: {
      phy: damageScale * stack.damage_scale_phy.calculate(),
      mag: damageScale * stack.damage_scale_mag.calculate(),
      pure: damageScale * stack.damage_scale_pure.calculate(),
    },
  };
}

/** 只影响面板的那几项 */
const panelPart = ({ outer, atkAdd, atkMul, atkFinalAdd, atkFinalMul, defAdd, defMul, maxHpMul, attackSpeedAdd }: EngineModifiers): EnginePanelModifiers => ({
  outer,
  atkAdd,
  atkMul,
  atkFinalAdd,
  atkFinalMul,
  defAdd,
  defMul,
  maxHpMul,
  attackSpeedAdd,
});

/** 精英化阶段、等级、技能等级三项有没有都到顶。潜能、模组等级不看 */
export const isFullyTrained = ({ charInput, charData }: Pick<AdapterState, "charInput" | "charData">): boolean =>
  charInput.phaseLevel >= charData.phases.length - 1 &&
  charInput.level >= maxLevelOf(charInput.phase) &&
  charInput.skillLevel >= Math.max(...charInput.skillLevels.map(({ key }) => key));

/** 有一项没到顶时写进「当前假设」的那句话，排在最前面 */
export const TRAINING_NOTE: EngineNotice = { scope: "operator", id: "training", message: "不是满练度：按游戏数据推算，可能有小出入" };

/** 木桩没有自己的攻击间隔，统一按 2 秒打一下：挨打才反击、才攒技力的干员用得上。复制别的敌人得来的木桩也一样 */
const DUMMY = { id: "enemy_000_dummy", attackIntervalSec: 2 };

/** 敌人多久打一下。数据里没有攻击间隔的不发 */
function attackInterval(id: string, { baseAttackTime, attackSpeed }: { baseAttackTime?: number; attackSpeed?: number }): { attackIntervalSec?: number } {
  if (id === DUMMY.id) return { attackIntervalSec: DUMMY.attackIntervalSec };
  const seconds = ((baseAttackTime ?? 0) * 100) / (attackSpeed || 100);
  return seconds > 0 ? { attackIntervalSec: seconds } : {};
}

export function buildEngineInput(state: AdapterState): EngineInput {
  const { charInput, charData, enemyData, stageData, levelData, rogueInput, enemySpec } = state;
  const unsupported: EngineNotice[] = [];
  const ignored: EngineNotice[] = [];
  const assumptions: EngineNotice[] = isFullyTrained(state) ? [] : [TRAINING_NOTE];
  const collect = <T>(r: { used: T[]; unsupported: EngineNotice[]; ignored: EngineNotice[]; assumptions?: EngineNotice[] }): T[] => {
    unsupported.push(...r.unsupported);
    ignored.push(...r.ignored);
    assumptions.push(...(r.assumptions ?? []));
    return r.used;
  };

  /* ---------- 藏品、难度、主题机制、词条 → 乘区（不含干员脚本） ---------- */
  const effectContext: EffectContext = { charData, charInput, enemyData, stageData, relics: state.relics };
  const allTopicItems = state.topicSpecItems as unknown as EffectContext["relics"];
  const filteredRelics = filterRelics("relic", state.relics, effectContext);
  const filteredTopicItems = filterRelics("topic", allTopicItems, effectContext);
  const relics = collect(filteredRelics);
  const topicItems = collect(filteredTopicItems);
  const runes = collect(filterStageRunes(levelData.runes ?? [], stageData.difficulty, state.charId));
  for (const spec of enemySpec?.value ?? [])
    for (const { bbKey } of spec.blackboard)
      if (!ENEMY_SPEC_KEYS.includes(bbKey))
        unsupported.push({ scope: "enemySpec", id: `${spec.label}.${bbKey}`, message: "敌人词条的这一项没有算进结果" });

  /** 一个我方单位得到的全部加成。召唤物也走这一遍，只是换成它自己的 `charData`、`charInput` */
  type Unit = Pick<EffectContext, "charData" | "charInput" | "relics"> & { topicItems: EffectContext["relics"]; allRelics?: EffectContext["relics"] };
  const contextFor = ({ allRelics = state.relics, ...unit }: Unit): BuffContext => {
    let result = CalculatorHelper.analyzeRelics({ ...unit, allRelics, enemyData, stageData });
    result = CalculatorHelper.analyzeRogueDifficulty({ rogueInput, enemyData }, result);
    result = CalculatorHelper.analyzeTopicSpec(
      { topicSpecItems: unit.topicItems as unknown as ITopicSpecItem[], enemyData, charData: unit.charData, charInput: unit.charInput, stageData },
      result,
    );
    return CalculatorHelper.analyzeEnemySpec({ enemySpec, enemyData, stageData, levelData: { ...levelData, runes } }, result);
  };
  const context = contextFor({ charData, charInput, relics, topicItems });
  /**
   * 面板上显示得出来的那部分，和算伤害用的分开走一遍：带条件的只进伤害（荣耀绶带），也有只上面板的（古乔治营养原浆，伤害按 30% 生命算时）
   */
  const shownAt = (phase: PanelPhase) => {
    const onPanel = panelRelics(state.relics, phase);
    return contextFor({ charData, charInput, relics: onPanel, topicItems: panelRelics(allTopicItems, phase), allRelics: onPanel });
  };
  const shown = { base: shownAt("base"), skill: shownAt("skill") };

  /* ---------- 白值：基础 + 信赖 + 潜能 + 模组。局外加成另放在 modifiers.outer 里 ---------- */
  const attributes = operatorAttributes(charInput);
  const favor = charData.favorKeyFrames[charData.favorKeyFrames.length - 1].data;
  const { relic_rune_add: outerAdd } = context;
  /** 局外的攻速并进白值，那是面板和伤害共用的，所以只并一直有的（技能面板上有的）；各自差的那部分放进局内攻速，总数不变 */
  const outerSpeed = ({ relic_rune_add }: BuffContext) => relic_rune_add.attack_speed.calculate();
  const sharedSpeed = outerSpeed(shown.skill);
  const base = {
    atk: attributes.atk + favor.atk,
    def: attributes.def + favor.def,
    maxHp: attributes.maxHp + favor.maxHp,
    baseAttackTime: attributes.baseAttackTime,
    attackSpeed: attributes.attackSpeed + favor.attackSpeed + sharedSpeed,
    spRecoveryPerSec: attributes.spRecoveryPerSec,
    blockCnt: attributes.blockCnt,
  };
  for (const rank of charData.potentialRanks.slice(0, charInput.potential)) {
    for (const { attributeType, formulaItem, value } of rank.buff?.attributes.attributeModifiers ?? []) {
      if (formulaItem !== "ADDITION") {
        unsupported.push({ scope: "operator", id: `潜能.${attributeType}`, message: "潜能的这一项没有算进结果" });
        continue;
      }
      if (attributeType === "ATK") base.atk += value;
      else if (attributeType === "DEF") base.def += value;
      else if (attributeType === "MAX_HP") base.maxHp += value;
      else if (attributeType === "ATTACK_SPEED") base.attackSpeed += value;
      else if (!["COST", "RESPAWN_TIME", "MAGIC_RESISTANCE"].includes(attributeType))
        unsupported.push({ scope: "operator", id: `潜能.${attributeType}`, message: "潜能的这一项没有算进结果" });
    }
  }
  const { uniEquip } = charInput;
  for (const { key, value } of uniEquip?.attributeBlackboard ?? []) {
    if (key === "atk") base.atk += value;
    else if (key === "def") base.def += value;
    else if (key === "max_hp") base.maxHp += value;
    else if (key === "attack_speed") base.attackSpeed += value;
    else if (key === "block_cnt") base.blockCnt += value;
    else if (!["magic_resistance", "cost", "respawn_time"].includes(key))
      unsupported.push({ scope: "equip", id: `${charInput.uniEquipId}.${key}`, message: "模组的这项属性没有算进结果" });
  }

  const { trait, talents, unsupported: dataUnsupported } = resolveOperatorData(charData, uniEquip, {
    phase: charInput.phaseLevel,
    level: charInput.level,
    potential: charInput.potential,
  });
  unsupported.push(...dataUnsupported);

  /* ---------- 召唤物：清单里写明要带的几种 ---------- */
  const hasConditionOn = state.relics.some((relic) =>
    relic.buffs.some((buff) => getRelicCondition({ buffs: [buff] }) && isRelicConditionMet(buff, relic)),
  );
  const tokens: Record<string, EngineTokenInput> = {};
  for (const id of state.tokenIds) {
    const tokenData = state.tokenTable?.[id];
    const tokenFrame = tokenData && pickTokenFrame(tokenData, charInput.phaseLevel, charInput.level);
    // 没有数据的不写，引擎看到缺了会报
    if (!tokenData || !tokenFrame) continue;
    // 模组直接加给召唤物的属性：面板那几样并进去，防御用不上，别的（部署费用、个数、再部署时间）照旧报给引擎
    const fromEquip = { atk: 0, max_hp: 0, attack_speed: 0, def: 0, respawn_time: 0 };
    let leftOver = false;
    for (const { key, value } of uniEquip?.tokenAttributeBlackboard?.[id] ?? []) {
      if (key in fromEquip) fromEquip[key as keyof typeof fromEquip] += value;
      if (!["atk", "max_hp", "attack_speed", "def"].includes(key)) leftOver = true;
    }
    if (leftOver) unsupported.push({ scope: "equip", id: `${charInput.uniEquipId}.${id}`, message: "模组对召唤物的加成没有算进结果" });
    // 手填的加成、伺烛客之类是给干员本人的
    const tokenInput: CharInput = {
      ...charInput,
      attributeModifier: { atkOutPercent: 0, atkInPercent: 0, atkFinal: 0, atkSpd: 0 },
      candleHolder: false,
      dygmnyTile: false,
      charSpec: [],
    };
    const tokenContext: EffectContext = { charData: tokenData, charInput: tokenInput, enemyData, stageData, relics: state.relics };
    const tokenRelics = filterRelics("relic", dropSpEffects(state.relics, filteredRelics.withoutSp).map(asTokenRelic), tokenContext);
    // 只给召唤物的（电弧的掌机），按什么情况算只有这一遍说得出来；干员那一遍说过的不重复
    for (const note of tokenRelics.assumptions) if (!assumptions.some(({ id }) => id === note.id)) assumptions.push(note);
    const gains = contextFor({
      charData: tokenData,
      charInput: tokenInput,
      relics: tokenRelics.used,
      topicItems: filterRelics("topic", dropSpEffects(allTopicItems, filteredTopicItems.withoutSp).map(asTokenRelic), tokenContext).used,
    });
    const skillId = tokenSkillId(charData, tokenData, charInput.skillKey);
    const levels = skillId ? state.skillTable?.[skillId]?.levels : undefined;
    const level = levels?.[Math.min(charInput.skillLevel, levels.length - 1)];
    tokens[id] = {
      name: tokenData.name,
      base: {
        atk: tokenFrame.atk + fromEquip.atk,
        baseAttackTime: tokenFrame.baseAttackTime,
        attackSpeed: tokenFrame.attackSpeed + fromEquip.attack_speed + gains.relic_rune_add.attack_speed.calculate(),
        spRecoveryPerSec: tokenFrame.spRecoveryPerSec,
        maxHp: tokenFrame.maxHp + fromEquip.max_hp,
      },
      maxDeployCount: tokenFrame.maxDeployCount,
      modifiers: toModifiers(gains),
      skill: skillId && level ? { id: skillId, spCost: level.spData.spCost, initSp: level.spData.initSp, blackboard: toBlackboard(level.blackboard) } : null,
      ...(state.needs?.includes("tokenDetail")
        ? {
            talents: resolveTokenTalents(tokenData, id, uniEquip, { phase: charInput.phaseLevel, level: charInput.level, potential: charInput.potential }),
            respawnSec: Math.max(0, tokenFrame.respawnTime + fromEquip.respawn_time),
          }
        : {}),
    };
    if (state.relics.length > 0 || state.topicSpecItems.length > 0)
      assumptions.push({
        scope: "operator",
        id: "tokenRelics",
        message: `藏品给${tokenData.name}的加成：不限职业的算，写明职业、部署位的不算，写明给召唤物的算。没有逐件核对，个别藏品可能有出入${hasConditionOn ? "。要勾选条件的加成只给干员本人" : ""}`,
      });
  }

  /* ---------- 敌人最终面板 ---------- */
  const enemy = CalculatorHelper.calculateEnemyAttr({ enemyBase: state.enemyBase, context });
  /**
   * 防御的初始值：去掉藏品、难度、敌人词条的加成再算一遍，只留关卡自带的。
   * 直接改敌人基础属性的藏品（`enemy_attribute_mul`，如雕词錾刀）算进初始值
   */
  const initialContext = CalculatorHelper.analyzeEnemySpec(
    { enemySpec: undefined, enemyData, stageData, levelData: { ...levelData, runes } },
    CalculatorHelper.analyzeRelics({
      charData,
      charInput,
      relics: relics.filter(({ buffs }) => buffs.some(({ key }) => key === "enemy_attribute_mul")),
      allRelics: state.relics,
      enemyData,
      stageData,
    }),
  );
  const baseDef = CalculatorHelper.calculateEnemyAttr({ enemyBase: state.enemyBase, context: initialContext }).attributes.def;
  const defMulOf = ({ relic_rune_mul: outer, in_game_buff_final_mul: inner }: BuffContext) => outer.enemy_def.calculate() * inner.enemy_def.calculate();
  // 木桩的防御是手填的，什么加成都不吃
  const defMul = state.enemyBase.name === "木桩" ? 1 : defMulOf(context) / defMulOf(initialContext);

  const { skill } = charInput;

  // 藏品、词条一共加的攻速。干员自己加的攻速不在这两项里
  const speedAdd = outerAdd.attack_speed.calculate() + context.in_game_buff_add.attack_speed.calculate();
  const modifiersOf = (from: BuffContext): EngineModifiers => {
    const all = toModifiers(from);
    return { ...all, attackSpeedAdd: all.attackSpeedAdd + (outerSpeed(from) - sharedSpeed) };
  };
  const modifiers = { ...modifiersOf(context), relicAttackSpeedAdd: speedAdd };
  const panelModifiers = { base: panelPart(modifiersOf(shown.base)), skill: panelPart(modifiersOf(shown.skill)) };
  const used = JSON.stringify(panelPart(modifiers));
  const spShort = initialSpShort(skill.spData.initSp, [...relics, ...topicItems]);
  return {
    schemaVersion: ENGINE_API_VERSION,
    dataVersion: state.dataVersion,
    sim: { ...DEFAULT_SIM, ...state.sim },
    operator: {
      id: state.charId,
      phase: charInput.phaseLevel,
      level: charInput.level,
      base,
      trait,
      talents,
      skill: {
        id: charInput.skillKey,
        spType: String(skill.spData.spType),
        spCost: skill.spData.spCost,
        initSp: initialSpOf(skill.spData.initSp, skill.spData.spCost * Math.max(1, skill.spData.maxChargeTime), [...relics, ...topicItems]),
        ...(spShort > 0 ? { initSpShort: spShort } : {}),
        spIncrement: skill.spData.increment,
        maxCharge: skill.spData.maxChargeTime,
        durationSec: skill.duration,
        durationType: String(skill.durationType),
        blackboard: toBlackboard(skill.blackboard),
      },
      equip: uniEquip ? { id: charInput.uniEquipId, level: uniEquip.equipLevel } : null,
      // 干员特殊配置只有旧公式看，页面上也不摆（`skill-status.ts` 的 `showsCharSpecs`）。走到这里的都是引擎接入了的技能，一律不发
      charSpecs: [],
      ...(Object.keys(tokens).length > 0 ? { tokens } : {}),
    },
    modifiers,
    // 多数时候都一样，就不发
    ...([panelModifiers.base, panelModifiers.skill].every((part) => JSON.stringify(part) === used) ? {} : { panelModifiers }),
    enemy: {
      id: enemy.id,
      def: enemy.attributes.def,
      magicResistance: enemy.attributes.magicResistance,
      damageReduction: enemy.attributes.damageResistance ?? 0,
      levelType: enemy.levelType,
      stunImmune: !!enemy.attributes.stunImmune,
      ...(enemy.attributes.sleepImmune ? { sleepImmune: true } : {}),
      // 敌人是木桩时 enemyData 为空（或还是上一个敌人的），按地面单位算
      flying: !!enemyData && state.enemyBase.id === enemyData.id && enemyData.motion?.m_value === "FLY",
      ...attackInterval(enemy.id, enemy.attributes),
      ...(baseDef === enemy.attributes.def ? {} : { baseDef }),
      ...(Math.abs(defMul - 1) < 1e-9 || !Number.isFinite(defMul) ? {} : { defMul }),
      // 清单里说要的才发；免疫的几项不免疫就不发
      ...(state.needs?.includes("maxHp") && Number.isFinite(enemy.attributes.maxHp) ? { maxHp: enemy.attributes.maxHp } : {}),
      ...(state.needs?.includes("levitateImmune") && enemy.attributes.levitateImmune ? { levitateImmune: true } : {}),
      ...(state.needs?.includes("palsyImmune") && enemy.attributes.palsyImmune ? { palsyImmune: true } : {}),
      ...(state.needs?.includes("freezeImmune") && enemy.attributes.frozenImmune ? { freezeImmune: true } : {}),
      ...(state.needs?.includes("trembleImmune") && enemy.attributes.disarmedCombatImmune ? { trembleImmune: true } : {}),
      ...(state.needs?.includes("seaMonster") && !!enemyData && state.enemyBase.id === enemyData.id && enemyData.enemyTags?.m_value?.includes("seamonster") ? { seaMonster: true } : {}),
      ...(state.needs?.includes("magicAttack") && !!enemyData && state.enemyBase.id === enemyData.id && enemyData.damageType?.includes("MAGIC") && !enemyData.damageType.includes("PHYSIC") ? { magicAttack: true } : {}),
      // 天赋看敌人重量的干员才用得上（予愿安洁莉娜），别人不发
      ...((state.needs?.includes("weight") || talents.some(({ blackboard }) => "mass_level" in blackboard)) && Number.isFinite(enemy.attributes.massLevel) ? { weight: enemy.attributes.massLevel } : {}),
    },
    ...(state.needs?.includes("theme") ? { theme: state.rogueInput.topic } : {}),
    scenario: { ...state.scenario },
    notices: { unsupported, ignored, assumptions },
  };
}
