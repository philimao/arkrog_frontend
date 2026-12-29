import { formatExact, type ResultView } from "../OperatorSection/result-view";
import { mainPhase, targetDps } from "./metrics";
import type { Scheme, SchemeField, SchemeItem } from "./scheme";

const line = (fields: SchemeField[], keys?: string[]) =>
  (keys ? keys.flatMap((key) => fields.find((field) => field.key === key) ?? []) : fields).map(({ label, value }) => `${label} ${value}`).join(" · ");

/** 自己就说得清是什么的，不写名字 */
const PLAIN = ["phase", "level", "potential", "skillLevel", "equip"];
const PLACE = ["topic", "difficulty", "zone", "stage", "combat", "layer"];

const itemText = ({ name, active, layer, condition }: SchemeItem) => {
  const notes = [layer, condition && `${condition.label}：${condition.on ? "是" : "否"}`, !active && "已停用"].filter(Boolean);
  return notes.length > 0 ? `${name}（${notes.join("，")}）` : name;
};

/** 复制出去的文字：先是用谁、打谁、带了什么，再是伤害。`assumptions` 是计算假设 */
export function copyText(scheme: Scheme, view: ResultView, { formula, assumptions }: { formula: boolean; assumptions: string[] }): string {
  const { operator, output, stage, manual, relics, mechanics, enemy, isDummy, brief } = scheme;
  const main = mainPhase(view);
  const several = view.enemyCount > 1;
  const target = several ? targetDps(view) : null;
  const extra = stage.filter(({ key }) => key === "levelType" || key.startsWith("spec."));
  const filled = manual.filter(({ value }) => !/^0%?$/.test(value));
  const damage = [
    main.dps !== null && `${main.label} DPS${several ? "（合计）" : ""} ${formatExact(main.dps)}`,
    target !== null && `主目标 DPS ${formatExact(target)}`,
    ...view.phases.slice(0, -1).map(({ label, dps }) => dps !== null && `${label} DPS ${formatExact(dps)}`),
    ...view.phases.map(({ key, label, total }) => key === "skill" && total !== null && `${label}总伤 ${formatExact(total)}`),
    view.range && `随机波动 ${formatExact(view.range.min)}～${formatExact(view.range.max)}`,
  ].filter(Boolean);
  return [
    `${brief.operator} S${brief.skillIndex} ${brief.skill}`,
    [...stage.filter(({ key }) => PLACE.includes(key)).map(({ value }) => value), line(stage, ["boss"])].filter(Boolean).join(" · "),
    [`敌人 ${brief.enemy}`, line(extra), isDummy && line(enemy)].filter(Boolean).join(" · "),
    output.length > 0 && line(output),
    "",
    [...operator.filter(({ key }) => PLAIN.includes(key)).map(({ key, value }) => (key === "equip" && value === "未装配" ? "未装配模组" : value)), line(operator.filter(({ key }) => ![...PLAIN, "name", "skill"].includes(key))), line(stage, ["tech"])].filter(Boolean).join(" · "),
    filled.length > 0 && `手动加成：${line(filled)}`,
    "",
    relics.length > 0 ? `藏品（${relics.length}）：${relics.map(itemText).join("、")}` : "无藏品",
    mechanics.length > 0 && `主题机制：${mechanics.map(itemText).join("、")}`,
    "",
    ...(formula ? ["公式估算"] : []),
    ...damage,
    ...(assumptions.length > 0 ? ["", "计算假设：", ...assumptions.map((text) => `- ${text}`)] : []),
  ]
    .filter((text) => typeof text === "string")
    .join("\n");
}
