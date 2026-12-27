import { styled } from "styled-components";
import EnemyAvatar from "~/components/Character/Enemy/EnemyAvatar";
import { HelpTip } from "~/components/ui/HelpTip";
import { PHONE } from "~/components/ui/media";
import { useDamageCalculatorStore } from "~/stores/damageCalculatorStore";
import { GridContainer } from "~/modules/Tool/components/Shared";
import {
  allowedBlackboardKeyMap,
  camelToSnake,
} from "~/modules/Tool/DamageCalculator/utils";
import { useEffect, useRef, useState } from "react";
import ToolInput from "~/modules/Tool/components/ToolInput";
import type { EnemyInput } from "~/types/gameData";
import EnemySpecSelector, { FixedSpecTags } from "./EnemySpecSelector";
import { enemyTagMap, levelTypeMap } from "./enemyUtils";
import { clampManual, MANUAL_LIMITS } from "../manual-input";
import ExpressionDisplay from "../../components/ExpressionDisplay";

const StyledEnemyDisplayWrapper = styled.div`
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
  height: 100%;
`;

/** 第一行是名字和标签，下面左边头像、右边词条 */
const StyledEnemyDisplayTop = styled.div`
  display: grid;
  grid-template-columns: auto minmax(0, 1fr);
  column-gap: 1rem;
`;

const StyledEnemyHeader = styled.div`
  grid-column: 1 / -1;
  display: flex;
  flex-wrap: wrap;
  gap: 0 1rem;
  align-items: center;
`;

const StyledName = styled.div`
  font-size: 1.5rem;
  color: white;
  font-weight: bold;
  white-space: nowrap;
`;

/** 大小和 `~/components/ui/Tag` 一样，它们排在同一行。`Tag` 还没有精英的红、领袖的紫 */
export const StyledEnemyTag = styled.div`
  font-size: 0.75rem;
  line-height: 1.25rem;
  color: white;
  white-space: nowrap;
  border-radius: 0.25rem;
  padding: 0 0.5rem;
  background: var(--mid-gray);
`;

export const StyledEnmeyLevelBadge = styled(StyledEnemyTag)<{
  $levelType: string;
}>`
  background: ${({ $levelType }) => {
    if ($levelType === "BOSS") return "var(--ak-purple)";
    if ($levelType === "ELITE") return "var(--ak-red)";
    return "var(--mid-gray)";
  }};
`;

const StyledEnemyAvatar = styled(EnemyAvatar)`
  width: 10rem;
  height: 10rem;
  background: rgba(0, 0, 0, 0.2);
  box-shadow: inset 0 0 0 0.5rem white;
`;

const StyledControl = styled.div`
  display: flex;
  align-items: end;
`;

// const StyledPhase = styled.div`
//   display: flex;
//   gap: 1rem;
// `;

// const StyledPhaseItem = styled.button<{ $active: boolean }>`
//   color: ${(props) => (props.$active ? "var(--ak-blue)" : "white")};
//   font-weight: bold;
// `;

const StyledAttrFuncButton = styled.button`
  margin-left: auto;
  padding: 0 0.5rem;
  background: var(--dark-gray);
  color: white;
  font-size: 0.8rem;
`;

const StyledGridContainer = styled(GridContainer)`
  flex-grow: 1;
  background: rgba(24, 24, 24, 0.7);
  padding: 1rem;
  margin-bottom: 0;
  ${PHONE} {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
`;

const StyledInputWrapper = styled.div`
  & > div:first-child {
    font-size: 0.8rem;
    margin-bottom: 0.25rem;
    font-weight: bold;
    padding-left: 0.75rem;
    color: var(--light-mid-gray);
  }
  & > *:last-child {
    font-family: "NovecentoWide", sans-serif;
  }
`;

export const displayAttrKeys: Record<
  string,
  { min: number; max?: number; help?: string }
> = {
  maxHp: {
    min: 0,
  },
  atk: {
    min: 0,
  },
  def: MANUAL_LIMITS.enemyDef,
  moveSpeed: { min: 0 },
  magicResistance: MANUAL_LIMITS.enemyMagicResistance,
  // attackSpeed: {
  //   min: 0,
  //   max: 600,
  // },
  // baseAttackTime: {
  //   min: 0,
  // },
  epResistance: {
    min: 0,
  },
  epDamageResistance: {
    min: 0,
  },
  damageResistance: {
    min: 0,
    max: 1,
    // 三种：局外减伤（精英敌人、终结的骨架，取最大值）；敌人自己的词条；年代印痕
    help: "三种减伤取概率并集",
  },
};

export default function EnemyDisplay() {
  const { enemyData, enemyBase, setEnemyData, enemyExpression, setEnemyBase } =
    useDamageCalculatorStore();

  /** 输入期间缓存敌人数据，在blur时应用到store中 */
  const [enemyCache, setEnemyCache] = useState<EnemyInput | null>(null);
  /** 缓存初始敌人数据，在恢复初始值时应用 */
  const enemyRef = useRef<EnemyInput | null>(null);

  /** blur后敌人面板更新时，同步缓存 */
  useEffect(() => {
    setEnemyCache(enemyBase);
    enemyRef.current = enemyBase;
  }, [enemyBase]);

  /** 复制敌人当前面板到木桩 */
  function assignToDummy() {
    setEnemyData({
      ...enemyData,
      id: "enemy_000_dummy",
      name: { m_value: "木桩", m_defined: true },
      // 只抄面板，机制不跟着来
      abilityList: undefined,
    });
    // 复制敌人数据(buff加成后)到enemyBase中, 当enemyBase敌人为木桩时, 敌人属性加成不会作用到木桩的enemyBase
    const copyEnemyInput: EnemyInput = JSON.parse(
      JSON.stringify({
        ...enemyBase,
        id: "enemy_000_dummy",
        name: "木桩",
      }),
    );
    Object.keys(displayAttrKeys).map((key) => {
      // 取两位小数，展示效果上更加友好
      const _key = key as keyof EnemyInput["attributes"];
      copyEnemyInput.attributes[_key] = (Math.round(
        enemyExpression[key].calculate() * 100,
      ) / 100) as never;
    });
    setEnemyBase(copyEnemyInput);
  }

  // TODO 木桩恢复初始值失效

  // TODO 免疫状态展示
  // const immunes = Object.entries(enemyBase.attributes).filter(([key, value]) => key.endsWith("Immune") && value);

  if (!enemyCache) return null;

  return (
    <StyledEnemyDisplayWrapper>
      <StyledEnemyDisplayTop>
        <StyledEnemyHeader>
          <StyledName>{enemyBase.name}</StyledName>
          <div className="flex gap-2">
            <StyledEnmeyLevelBadge
              $levelType={enemyBase.levelType}
              role={enemyBase.name === "木桩" ? "button" : "none"}
              onClick={() => {
                if (enemyBase.name === "木桩") {
                  setEnemyData({
                    ...enemyData,
                    levelType: {
                      m_defined: true,
                      m_value:
                        enemyBase.levelType === "NORMAL" ? "ELITE" : "NORMAL",
                    },
                  });
                }
              }}
            >
              {levelTypeMap[enemyBase.levelType]}
            </StyledEnmeyLevelBadge>
            {enemyBase.enemyTags.length > 0 && (
              <StyledEnemyTag>
                {enemyTagMap[enemyBase.enemyTags[0]]}
              </StyledEnemyTag>
            )}
            <FixedSpecTags />
          </div>
        </StyledEnemyHeader>
        <StyledEnemyAvatar name={enemyBase.name} />
        <EnemySpecSelector />
      </StyledEnemyDisplayTop>
      <StyledControl>
        {/* <StyledPhase>
          {Array(2)
            .fill(0)
            .map((_, i) => (
              <StyledPhaseItem $active={phase === i + 1} onClick={() => setPhase(i + 1)} key={i}>
                {i + 1 + "阶段"}
              </StyledPhaseItem>
            ))}
        </StyledPhase> */}
        {enemyBase.name !== "木桩" ? (
          <StyledAttrFuncButton onClick={() => assignToDummy()}>
            复制到木桩
          </StyledAttrFuncButton>
        ) : (
          <StyledAttrFuncButton
            onClick={() => setEnemyBase(enemyRef.current as EnemyInput)}
          >
            恢复初始值
          </StyledAttrFuncButton>
        )}
      </StyledControl>
      <StyledGridContainer>
        {Object.keys(displayAttrKeys).map((key) => {
          const color =
            key === "maxHp"
              ? "text-ak-blue"
              : key === "atk"
                ? "text-ak-red"
                : "";
          return (
            <StyledInputWrapper key={key}>
              <div className="flex items-center gap-1.5">
                <span>{allowedBlackboardKeyMap[camelToSnake(key)]}</span>
                {displayAttrKeys[key].help && (
                  <HelpTip text={displayAttrKeys[key].help} />
                )}
              </div>
              {enemyCache.name !== "木桩" ? (
                <ExpressionDisplay
                  mode="in_game"
                  className={color}
                  expression={enemyExpression[key]}
                ></ExpressionDisplay>
              ) : (
                <ToolInput
                  className={"h-8 font-bold text-xl " + color}
                  value={enemyCache.attributes[key as never]}
                  setValue={(value: string) => {
                    const updated = {
                      ...enemyCache,
                      attributes: {
                        ...enemyCache.attributes,
                        [key]: value,
                      },
                    };
                    setEnemyCache(updated);
                  }}
                  onBlur={() => {
                    // 解析浮点数，失败则设置为0，再应用数据边界
                    const number = clampManual(
                      parseFloat(enemyCache.attributes[key as never]),
                      displayAttrKeys[key],
                    );
                    const updated = {
                      ...enemyCache,
                      attributes: {
                        ...enemyCache.attributes,
                        [key]: number,
                      },
                    };
                    setEnemyBase(updated);
                  }}
                  onEnter={(evt) => {
                    evt.preventDefault();
                    evt.currentTarget.querySelector("input")!.blur();
                  }}
                />
              )}
            </StyledInputWrapper>
          );
        })}
      </StyledGridContainer>
    </StyledEnemyDisplayWrapper>
  );
}
