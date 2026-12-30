import { useLayoutEffect, useRef, useState } from "react";
import { styled } from "styled-components";
import { useDamageCalculatorStore } from "~/stores/damageCalculatorStore";
import type { SkillLevelData } from "~/types/gameData";
import { numeral } from "../layout/parts";
import { allowedBlackboardKeyMap, parseBlackboardDescription } from "../utils";
import { skillFacts } from "./skill-facts";

const StyledSummary = styled.div`
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 7px;
  font-size: 13px;
  line-height: 17px;
  color: var(--light-gray);
  & > div {
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    gap: 2px 12px;
  }
  & b {
    ${numeral}
    font-size: 17px;
    color: white;
  }
`;

/** 技能的几个数：初始、消耗、持续多久 */
function Facts({ skill }: { skill: SkillLevelData }) {
  const facts = skillFacts(skill);
  if (!facts.length) return null;
  return (
    <div>
      {facts.map(({ before, value, after }) => (
        <span key={before + after}>
          {before} <b>{value}</b> {after}
        </span>
      ))}
    </div>
  );
}

const StyledInline = styled(StyledSummary)`
  flex-direction: row;
  align-items: baseline;
  width: max-content;
  padding-left: 18px;
  gap: 14px;
  white-space: nowrap;
  & > div {
    flex-wrap: nowrap;
  }
`;
const StyledAvailable = styled.div`
  flex: 1 0 0;
  min-width: 0;
  display: flex;
  justify-content: flex-end;
  overflow: clip;
  & > div {
    flex: none;
  }
`;

/** 输出条件先占满所需空间。摘要保留自然宽度，隐藏期间也能感知字体和内容变化。 */
function InlineSummary({ children }: { children: React.ReactNode }) {
  const slot = useRef<HTMLDivElement>(null);
  const content = useRef<HTMLDivElement>(null);
  const [fits, setFits] = useState(false);
  useLayoutEffect(() => {
    const available = slot.current!;
    const row = content.current!;
    const measure = () => setFits(row.getBoundingClientRect().width <= available.getBoundingClientRect().width);
    const observer = new ResizeObserver(measure);
    observer.observe(available);
    observer.observe(row);
    measure();
    return () => observer.disconnect();
  }, []);
  return (
    <StyledAvailable ref={slot}>
      <StyledInline ref={content} style={{ visibility: fits ? "visible" : "hidden" }}>
        {children}
      </StyledInline>
    </StyledAvailable>
  );
}

/** 技能的几个数和模组全名，主题开关占据第三行时放到输出条件的右侧。 */
export function SkillSummary({ inline = false }: { inline?: boolean }) {
  const { skill, uniEquip, uniEquipName, equips, uniEquipId } = useDamageCalculatorStore((state) => state.charInput);
  const Summary = inline ? InlineSummary : StyledSummary;
  return (
    <Summary>
      {skill && <Facts skill={skill} />}
      <div>{uniEquip ? `${equips.find((item) => item.uniEquipId === uniEquipId)?.typeName2 ?? ""}-${uniEquipName}` : "未装配模组"}</div>
    </Summary>
  );
}

const StyledNotes = styled.div`
  padding: 12px 14px;
  display: flex;
  flex-direction: column;
  gap: 14px;
  background: var(--black-gray);
  font-size: 13px;
  line-height: 21px;
  color: var(--light-gray);
  & h4 {
    margin-bottom: 4px;
    font-size: 14px;
    font-weight: 700;
    color: white;
  }
  & h4 > small {
    margin-left: 10px;
    font-size: 12px;
    font-weight: 400;
    color: var(--light-mid-gray);
  }
  & p {
    white-space: pre-wrap;
  }
  & strong {
    margin: 0 2px;
  }
`;

/** 技能和模组的说明全文。`withFacts` 是上面没有摘要的时候，把技能的几个数也写上 */
export function SkillNotes({ withFacts, skillOnly = false }: { withFacts: boolean; skillOnly?: boolean }) {
  const { skill, skillLevel, skillLevels, uniEquip, uniEquipName, uniEquipLevel, potential } = useDamageCalculatorStore((state) => state.charInput);
  return (
    <StyledNotes>
      {skill && (
        <section>
          <h4>
            {skill.name}
            <small>{skillLevels.find(({ key }) => key === skillLevel)?.name}</small>
          </h4>
          {withFacts && (
            <StyledSummary>
              <Facts skill={skill} />
            </StyledSummary>
          )}
          {skill.description && <p>{parseBlackboardDescription(skill.description, skill.blackboard)}</p>}
        </section>
      )}
      {uniEquip && !skillOnly && (
        <section>
          <h4>
            {uniEquipName}
            <small>Lv.{uniEquipLevel + 1}</small>
          </h4>
          <p>{uniEquip.attributeBlackboard.map(({ key, value }) => `${allowedBlackboardKeyMap[key] ?? key}${value >= 0 ? "+" : ""}${value}`).join("　")}</p>
          {uniEquip.parts.map((part, i) => {
            const traits = part.overrideTraitDataBundle.candidates;
            if (traits)
              return traits
                .filter((trait) => trait.additionalDescription)
                .map((trait) => <p key={trait.additionalDescription}>{parseBlackboardDescription(trait.additionalDescription!, trait.blackboard)}</p>);
            const talent = part.addOrOverrideTalentDataBundle.candidates?.findLast(
              (item) => item.requiredPotentialRank <= potential && (item.description || item.overrideDescription || item.upgradeDescription),
            );
            const text = talent?.description || talent?.overrideDescription || talent?.upgradeDescription;
            return talent && text ? <p key={i}>{parseBlackboardDescription(text, talent.blackboard)}</p> : null;
          })}
        </section>
      )}
    </StyledNotes>
  );
}
