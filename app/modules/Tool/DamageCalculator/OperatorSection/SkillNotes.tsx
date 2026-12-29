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
const Facts = ({ skill }: { skill: SkillLevelData }) => (
  <div>
    {skillFacts(skill).map(({ before, value, after }) => (
      <span key={before + after}>
        {before} <b>{value}</b> {after}
      </span>
    ))}
  </div>
);

/** 技能的几个数和模组的名字，两行 */
export function SkillSummary() {
  const { skill, uniEquip, uniEquipName, equips, uniEquipId } = useDamageCalculatorStore((state) => state.charInput);
  return (
    <StyledSummary>
      {skill && <Facts skill={skill} />}
      <div>{uniEquip ? `${equips.find((item) => item.uniEquipId === uniEquipId)?.typeName2 ?? ""}-${uniEquipName}` : "未装配模组"}</div>
    </StyledSummary>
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
