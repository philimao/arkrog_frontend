import { styled } from "styled-components";
import { useDamageCalculatorStore } from "~/stores/damageCalculatorStore";
import { GridContainer } from "../../components/Shared";
import ExpressionDisplay from "../../components/ExpressionDisplay";
import { allowedBlackboardKeyMap, camelToSnake } from "../utils";
import { displayAttrKeys, StyledEnemyTag, StyledEnmeyLevelBadge } from "./EnemyDisplay";
import { enemyTagMap, levelTypeMap } from "./enemyUtils";

const StyledInputWrapper = styled.div`
  display: flex;
  align-items: center;
  min-height: 2.75rem;
  background: var(--black-gray);
  font-weight: bold;
  & > *:last-child {
    font-family: "NovecentoWide", sans-serif;
  }
`;

const StyledGridContainer = styled(GridContainer)`
  flex-grow: 1;
  background: rgba(24, 24, 24, 0.7);
  padding: 1rem;
  margin-bottom: 0;
  grid-template-columns: repeat(2, 1fr);
  gap: 0.5rem 1rem;
  font-size: 0.8rem;
`;

/** 当前敌人的级别和种类 */
export function EnemyTags() {
  const enemyBase = useDamageCalculatorStore((state) => state.enemyBase);
  return (
    <>
      <StyledEnmeyLevelBadge $levelType={enemyBase.levelType}>{levelTypeMap[enemyBase.levelType]}</StyledEnmeyLevelBadge>
      {enemyBase.enemyTags.length > 0 && <StyledEnemyTag>{enemyTagMap[enemyBase.enemyTags[0]]}</StyledEnemyTag>}
    </>
  );
}

/** 当前敌人的八项属性，只看不改。伤害结果旁边的小卡和敌人抽屉用的是同一个 */
export default function EnemyPanel({ className }: { className?: string }) {
  const enemyBase = useDamageCalculatorStore((state) => state.enemyBase);
  const enemyExpression = useDamageCalculatorStore((state) => state.enemyExpression);

  return (
    <StyledGridContainer className={className}>
      {Object.keys(displayAttrKeys).map((key) => {
        const color = key === "maxHp" ? "text-ak-blue" : key === "atk" ? "text-ak-red" : "";
        const valueClass = "text-sm h-4 px-2 " + color;
        return (
          <StyledInputWrapper key={key}>
            <div className="ps-3 me-auto">{allowedBlackboardKeyMap[camelToSnake(key)]}</div>
            {enemyExpression[key] ? (
              <ExpressionDisplay className={valueClass} expression={enemyExpression[key]} mode="in_game" />
            ) : (
              <div className={valueClass}>{enemyBase.attributes[key as never]}</div>
            )}
          </StyledInputWrapper>
        );
      })}
    </StyledGridContainer>
  );
}
