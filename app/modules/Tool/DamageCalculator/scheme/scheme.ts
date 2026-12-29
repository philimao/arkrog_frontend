import type { DCalculatorState } from "~/stores/damageCalculator/calcTypes";
import { selectedSpecIds } from "~/stores/damageCalculator/calcUtils/specItems";
import { isNoEquip } from "~/stores/damageCalculator/calcUtils/charUtils";
import type { RelicBuff } from "~/types/gameData";
import { enemyLabel, currentEnemy } from "../EnemySection/enemy-list";
import { currentSpecs } from "../EnemySection/EnemySpecSelector";
import { getNavOfZone, levelTypeMap } from "../EnemySection/enemyUtils";
import { stageChoice, stageLabel } from "../EnemySection/stage-options";
import { resolveScenario, scenarioChoices, scenarioOperatorOf, scenarioOptionsOf, shownOptions } from "../engine-client/scenario";
import { getRelicCondition, isConditionOn, type ConditionSituation } from "../relics/conditions";
import { layerLabel } from "../relics/layer-limit";
import { OPERATOR_HP_LABEL } from "../relics/notes";
import { bestOperatorHp, resolveOperatorHp } from "../relics/operator-hp";
import { getDifficultyOptions, getLayerOptions } from "../topics";
import { ALL_TOPIC_TECHTREE_BUFF, allowedBlackboardKeyMap, camelToSnake } from "../utils";

/**
 * 一套方案：页面上现在摆的一切，写成给人看的字。锁定对比拿两套来比，复制结果拿一套来写。
 * 都是普通数据，和 store 没有牵连；界面上叫什么，这里就写什么
 */
export interface SchemeField {
  key: string;
  label: string;
  value: string;
}

/** 一件藏品、一个主题机制 */
export interface SchemeItem {
  id: string;
  name: string;
  /** 停用了的是 false */
  active: boolean;
  /** 「3 层」「人数 2」。没有层数的不写 */
  layer?: string;
  /** 勾选项。没有的不写 */
  condition?: { label: string; on: boolean };
}

export interface Scheme {
  operator: SchemeField[];
  output: SchemeField[];
  stage: SchemeField[];
  manual: SchemeField[];
  /** 敌人的八项，算完加成的 */
  enemy: SchemeField[];
  /** 打的是木桩 */
  isDummy: boolean;
  relics: SchemeItem[];
  mechanics: SchemeItem[];
  /** 摘要里用的几个词 */
  brief: { operator: string; skillIndex: number; skill: string; targets: number; stage: string[]; enemy: string };
}

type Source = Pick<
  DCalculatorState,
  | "charInput" | "charData" | "charSpecConfigs" | "engineCatalog" | "engineScenario" | "rogueInput" | "zones" | "stages" | "renderStages" | "stageData" | "levelData"
  | "enemyData" | "enemyBase" | "enemyConfig" | "enemySpec" | "enemyExpression" | "relicDataMap" | "relicWrapperMap" | "topicSpecItems"
  | "rogue4_inspiration_spec_items" | "rogue4_disaster_spec_items" | "rogue5_wrath_spec_items" | "rogue5_copper_spec_items" | "rogue6_utopia_spec_items" | "rogue6_scrap_spec_items"
>;

/** 敌人面板的八项，按页面上的先后 */
export const ENEMY_ATTRIBUTES = ["maxHp", "atk", "def", "moveSpeed", "magicResistance", "epResistance", "epDamageResistance", "damageResistance"];
const number = new Intl.NumberFormat("en-US", { maximumFractionDigits: 2 });
const signed = (value: number, unit = "") => `${value > 0 ? "+" : ""}${number.format(value)}${unit}`;

interface Item {
  id: string;
  name: string;
  buffs: RelicBuff[];
  userActive: boolean;
  hasLayer?: boolean;
  layer: number;
  conditionOn?: boolean;
}
function itemOf(item: Item, situation: ConditionSituation): SchemeItem {
  const condition = getRelicCondition(item);
  const label = layerLabel(item);
  return {
    id: item.id,
    name: item.name,
    active: item.userActive,
    ...(item.hasLayer && { layer: label === "层数" ? `${item.layer} 层` : `${label} ${item.layer}` }),
    ...(condition && { condition: { label: condition.label, on: isConditionOn(item, condition, situation) } }),
  };
}

/** `topicName` 是主题的名字。还没选干员时返回 null */
export function describeScheme(state: Source, topicName: string): Scheme | null {
  const { charInput, charData, rogueInput, stageData, enemyBase } = state;
  if (!charInput || !charData || !stageData || !enemyBase) return null;
  const { topic } = rogueInput;
  const input = rogueInput[topic];

  const options = scenarioOptionsOf(state.engineCatalog, charInput.skillKey);
  const scenario = resolveScenario(options, state.engineScenario ?? {}, charData.position);
  const output = shownOptions(options, scenarioOperatorOf(charInput), scenario).map((option): SchemeField => ({
    key: option.key,
    label: option.label,
    value: scenarioChoices(option).find(({ value }) => value === scenario[option.key])?.label ?? "",
  }));

  const wrappers = input.relics.flatMap((id) => {
    const wrapper = state.relicWrapperMap[topic]?.[id];
    return wrapper ? [{ ...state.relicDataMap[topic][id], ...wrapper }] : [];
  });
  const active = wrappers.filter(({ userActive }) => userActive);
  const situation: ConditionSituation = { charData, charInput, relics: active, ...(typeof scenario.blocking === "boolean" && { blocking: scenario.blocking }) };
  const hpRelics = active.filter((relic) => bestOperatorHp(relic));
  if (hpRelics.length > 0) output.push({ key: "operatorHp", label: "干员当前生命", value: OPERATOR_HP_LABEL[resolveOperatorHp(hpRelics)].trim() });

  const specs = [
    ...state.rogue4_inspiration_spec_items, ...state.rogue4_disaster_spec_items, ...state.rogue5_wrath_spec_items,
    ...state.rogue5_copper_spec_items, ...state.rogue6_utopia_spec_items, ...state.rogue6_scrap_spec_items,
  ];
  const mechanics = [...selectedSpecIds(rogueInput).flatMap((id) => specs.find((item) => item.id === id) ?? []), ...state.topicSpecItems];

  const { name, phaseLevel, level, potential, skillKey, skills, skillLevels, skillLevel, equips, uniEquipId, uniEquipLevel, attributeModifier } = charInput;
  const skillIndex = skills.findIndex(({ skillId }) => skillId === skillKey) + 1;
  const skill = charInput.skill?.name ?? "";
  const equip = equips.find((item) => item.uniEquipId === uniEquipId);
  const operator: SchemeField[] = [
    { key: "name", label: "干员", value: name },
    { key: "phase", label: "精英化", value: `精英 ${phaseLevel}` },
    { key: "level", label: "等级", value: `Lv.${level}` },
    { key: "potential", label: "潜能", value: `潜能 ${potential + 1}` },
    { key: "skill", label: "技能", value: `S${skillIndex} ${skill}` },
    { key: "skillLevel", label: "技能等级", value: skillLevels.find(({ key }) => key === skillLevel)?.name ?? "" },
    { key: "equip", label: "模组", value: equip && !isNoEquip(uniEquipId) ? `${equip.typeName2}-${equip.uniEquipName} Lv.${uniEquipLevel + 1}` : "未装配" },
  ];
  if (topic === "rogue_4") operator.push({ key: "thoughtLoad", label: "思维负荷", value: rogueInput.rogue_4.thoughtLoad === "NORMAL" ? "清晰" : "混乱" });
  if (topic === "rogue_5")
    operator.push(
      { key: "candleHolder", label: "伺烛客", value: charInput.candleHolder ? "是" : "否" },
      { key: "dygmnyTile", label: "在化境地块上", value: charInput.dygmnyTile ? "是" : "否" },
    );

  const enemyData = currentEnemy(state.enemyData, state.levelData?.enemies ?? []);
  const enemyName = enemyData ? enemyLabel(enemyData) : enemyBase.name;
  const isDummy = enemyBase.name === "木桩";
  const { difficulty, boss } = stageChoice(state.renderStages, stageData, (id) => !!state.stages[topic]?.[id]);
  const combat = stageData.isElite ? "紧急" : difficulty ? "普通" : "";
  const bossMode = boss && (stageData.id === boss.enhanced ? "加强" : "普通");
  const difficultyLabel = getDifficultyOptions(topic).find(({ value }) => value === input.difficulty)?.label ?? "";
  const layer = getLayerOptions(topic).find(({ id }) => id === input.layer)?.name ?? "";
  const tech = ALL_TOPIC_TECHTREE_BUFF[topic].find(({ label }) => label === input.tech);
  const stage: SchemeField[] = [
    { key: "topic", label: "主题", value: topicName },
    { key: "difficulty", label: "难度", value: difficultyLabel },
    { key: "tech", label: "科技树", value: tech?.name ?? `×${input.tech}` },
    { key: "zone", label: "区域", value: getNavOfZone(topic, state.zones, state.stages[topic]).find(({ id }) => id === input.zone)?.name ?? "" },
    { key: "stage", label: "关卡", value: stageLabel(stageData) },
    ...(combat ? [{ key: "combat", label: "作战难度", value: combat }] : []),
    ...(bossMode ? [{ key: "boss", label: "领袖模式", value: bossMode }] : []),
    { key: "layer", label: "层数", value: layer },
    { key: "enemy", label: "敌人", value: enemyName },
    ...(isDummy ? [{ key: "levelType", label: "敌人类型", value: levelTypeMap[enemyBase.levelType] }] : []),
    // 只有一项的不用选，写在敌人名字后面，不算配置
    ...currentSpecs(state).flatMap(({ select, options, value }) =>
      options.length > 1 ? [{ key: `spec.${select.label}`, label: select.label, value: options.find(({ key }) => String(key) === String(value))?.label ?? "" }] : [],
    ),
  ];

  const attributes = enemyBase.attributes as unknown as Record<string, number>;
  return {
    operator,
    output,
    stage,
    manual: [
      { key: "atkOutPercent", label: "局外攻击力", value: signed(attributeModifier.atkOutPercent, "%") },
      { key: "atkInPercent", label: "局内攻击力", value: signed(attributeModifier.atkInPercent, "%") },
      { key: "atkFinal", label: "固定攻击力", value: signed(attributeModifier.atkFinal) },
      { key: "atkSpd", label: "攻击速度", value: signed(attributeModifier.atkSpd) },
    ],
    enemy: ENEMY_ATTRIBUTES.map((key) => ({
      key,
      label: allowedBlackboardKeyMap[camelToSnake(key)],
      value: number.format((isDummy ? undefined : state.enemyExpression?.[key]?.calculate()) ?? attributes[key]),
    })),
    isDummy,
    relics: wrappers.map((relic) => itemOf(relic, situation)),
    mechanics: mechanics.map((item) => itemOf(item as Item, situation)),
    brief: {
      operator: name,
      skillIndex,
      skill,
      targets: Number(scenario.enemyCount ?? 1),
      stage: [layer, difficultyLabel, combat, bossMode === "加强" ? "加强" : "", stageLabel(stageData)].filter(Boolean),
      enemy: enemyName,
    },
  };
}
