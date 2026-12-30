import { useLayoutEffect, useRef, useState } from "react";
import { styled } from "styled-components";
import { Tag } from "~/components/ui/Tag";
import { SegmentedControl } from "~/components/ui/SegmentedControl";
import { HelpTip } from "~/components/ui/HelpTip";
import ExpressionDisplay from "~/modules/Tool/components/ExpressionDisplay";
import { useDamageCalculatorStore } from "~/stores/damageCalculatorStore";
import type { EnemyInput } from "~/types/gameData";
import { useCompact } from "../layout/media";
import { Chevron, StyledLink, fitNumeral, numeral } from "../layout/parts";
import { MANUAL_LIMITS, clampManual } from "../manual-input";
import { useLiveText } from "../use-live-text";
import { allowedBlackboardKeyMap, camelToSnake } from "../utils";
import { currentEnemy, enemyLabel } from "./enemy-list";
import EnemySpecSelector, { FixedSpecTags } from "./EnemySpecSelector";
import { enemyTagMap, levelTypeMap } from "./enemyUtils";

/** 敌人面板的八项，和木桩上能填的范围 */
const ATTRIBUTES: Record<string, { min: number; max?: number; help?: string }> = {
  maxHp: { min: 0 },
  atk: { min: 0 },
  def: MANUAL_LIMITS.enemyDef,
  magicResistance: MANUAL_LIMITS.enemyMagicResistance,
  moveSpeed: { min: 0 },
  epResistance: { min: 0 },
  epDamageResistance: { min: 0 },
  // 三种：局外减伤（精英敌人、终结的骨架，取最大值）；敌人自己的词条；年代印痕
  damageResistance: { min: 0, max: 1, help: "三种减伤取概率并集" },
};
const labelOf = (key: string) => allowedBlackboardKeyMap[camelToSnake(key)];
const COLORS: Record<string, string> = {
  maxHp: "text-ak-blue",
  atk: "text-ak-red",
};
const format = (value: number) => value.toLocaleString("en-US", { maximumFractionDigits: 2 });

const StyledCard = styled.div`
  container-type: inline-size;
  padding: 8px 14px 9px;
  @media (width < 360px) {
    padding-inline: 7px;
  }
  background: var(--dark-gray);
  & > header {
    min-height: 26px;
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 5px 8px;
    & > h3 {
      font-size: 16px;
      font-weight: 700;
    }
    & > small {
      margin-left: auto;
      color: var(--light-gray);
      font-size: 12px;
    }
    & > button {
      margin-left: auto;
      font-size: 12px;
    }
    & > button + button {
      margin-left: 6px;
    }
  }
`;
const StyledLevelTag = styled(Tag)<{ $type: string }>`
  && {
    border-radius: 0;
    font-weight: 700;
    ${({ $type }) => ($type === "ELITE" ? "background: var(--ak-red);" : $type === "BOSS" ? "background: var(--ak-dark-purple);" : "")}
  }
`;
const StyledValues = styled.dl`
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 2px 16px;
  & > div {
    min-width: 0;
    min-height: 30px;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 4px;
  }
  & dt {
    display: flex;
    align-items: center;
    gap: 4px;
    font-size: 12px;
    white-space: nowrap;
    color: var(--light-gray);
  }
  & dd {
    ${numeral}
    min-width: 0;
    font-size: 15px;
    white-space: nowrap;
    text-align: right;
    flex: 1;
    container-type: inline-size;
  }
  & dd > div,
  & dd input:not(:focus) {
    font-size: min(15px, var(--fit));
  }
  @container (width < 640px) {
    /* 最后两格给六字属性名和说明图标留足宽度。 */
    grid-template-columns: repeat(2, minmax(0, 1fr)) minmax(66px, 1fr) minmax(83px, 1fr);
    gap: 6px 4px;
    & > div {
      flex-direction: column;
      justify-content: flex-start;
      gap: 0;
    }
    & dt {
      gap: 1px;
      font-size: 11px;
    }
    & dd {
      width: 100%;
      text-align: center;
    }
    & dt button::after {
      bottom: -3px;
    }
  }
  /* 实际敌人可能有很长的数值，木桩保持固定的四列。 */
  &:has([data-wide]) {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
  & dd[data-wide] {
    white-space: normal;
    overflow-wrap: anywhere;
  }
`;

const StyledInput = styled.input`
  display: block;
  width: 100%;
  min-width: 0;
  height: 28px;
  background: transparent;
  color: inherit;
  text-align: inherit;
  font: inherit;
  letter-spacing: inherit;
  border-bottom: 2px solid transparent;
  &:focus {
    outline: none;
    background: var(--black-gray);
    border-bottom-color: var(--ak-blue);
    font-size: 16px;
  }
`;

const StyledChoice = styled.div`
  padding: 8px 0;
  display: flex;
  align-items: center;
  gap: 12px;
  font-size: 13px;
  color: var(--light-gray);
`;

function DummyInput({ name, value, onCommit }: { name: string; value: number; onCommit: (value: number) => void }) {
  const input = useRef<HTMLInputElement>(null);
  const [editing, setEditing] = useState(false);
  const { text, setText, leave } = useLiveText(value, (draft) => {
    const next = Number(draft);
    if (Number.isFinite(next)) onCommit(clampManual(next, ATTRIBUTES[name]));
  });
  // 去掉分隔符后全选。WebKit 在触摸结束时会再放置光标，只在首次聚焦且尚未输入时补选。
  useLayoutEffect(() => {
    const el = input.current;
    if (!editing || !el) return;
    const initial = el.value;
    el.select();
    const frame = requestAnimationFrame(() => {
      if (document.activeElement === el && el.value === initial && el.selectionStart === el.selectionEnd) el.select();
    });
    return () => cancelAnimationFrame(frame);
  }, [editing]);
  return (
    <StyledInput
      ref={input}
      type="text"
      inputMode="decimal"
      autoComplete="off"
      aria-label={labelOf(name)}
      value={editing ? text : format(value)}
      onFocus={() => setEditing(true)}
      onChange={(evt) => setText(evt.target.value)}
      onBlur={() => {
        leave();
        setEditing(false);
      }}
      onKeyDown={(evt) => {
        if (evt.key === "Enter" && !evt.nativeEvent.isComposing) evt.currentTarget.blur();
      }}
    />
  );
}

const DUMMY = "木桩";

/** 选中的敌人：名字和标签，专属条件，八项属性。木桩能改类型和属性 */
export default function EnemyCard() {
  const { enemyData: picked, levelData, enemyBase, enemyExpression, setEnemyData, setEnemyBase } = useDamageCalculatorStore();
  const compact = useCompact();
  const [open, setOpen] = useState(true);
  const enemyData = currentEnemy(picked, levelData?.enemies ?? []);
  if (!enemyData || !enemyBase) return null;
  const isDummy = enemyBase.name === DUMMY;
  const attributes = enemyBase.attributes as unknown as Record<string, number>;

  /** 把敌人现在的面板（算完加成的）抄到木桩上。加成不会再作用到木桩 */
  const copyToDummy = () => {
    const copied = Object.fromEntries(Object.keys(ATTRIBUTES).map((key) => [key, Math.round(enemyExpression[key].calculate() * 100) / 100]));
    setEnemyData({
      ...enemyData,
      id: "enemy_000_dummy",
      name: { m_value: DUMMY, m_defined: true },
    });
    setEnemyBase({
      ...enemyBase,
      id: "enemy_000_dummy",
      name: DUMMY,
      attributes: { ...enemyBase.attributes, ...copied },
    } as EnemyInput);
    setOpen(true);
  };
  /** 换类型会按解包数据重建一遍，填过的数要放回去 */
  const setLevelType = (levelType: string) => {
    setEnemyData({
      ...enemyData,
      levelType: { m_defined: true, m_value: levelType as never },
    });
    setEnemyBase({
      ...useDamageCalculatorStore.getState().enemyBase,
      attributes: enemyBase.attributes,
    });
  };

  return (
    <StyledCard>
      <header>
        <h3>{enemyLabel(enemyData)}</h3>
        <StyledLevelTag $type={enemyBase.levelType}>{levelTypeMap[enemyBase.levelType]}</StyledLevelTag>
        {enemyBase.enemyTags.length > 0 && <Tag>{enemyTagMap[enemyBase.enemyTags[0]]}</Tag>}
        <FixedSpecTags />
        {isDummy ? (
          <small>{compact ? "点按数值可编辑" : "点击数值可编辑"}</small>
        ) : (
          <StyledLink type="button" onClick={copyToDummy}>
            复制到木桩
          </StyledLink>
        )}
        {compact && !isDummy && (
          <StyledLink type="button" aria-expanded={open} onClick={() => setOpen(!open)}>
            {open ? "收起" : "展开"}
            <Chevron open={open} />
          </StyledLink>
        )}
      </header>
      {(!compact || isDummy || open) && (
        <>
          {isDummy && (
            <StyledChoice>
              敌人类型
              <SegmentedControl
                label="敌人类型"
                height={32}
                options={[
                  { value: "NORMAL", label: "普通" },
                  { value: "ELITE", label: "精英" },
                ]}
                value={enemyBase.levelType === "NORMAL" ? "NORMAL" : "ELITE"}
                onChange={setLevelType}
              />
            </StyledChoice>
          )}
          <EnemySpecSelector />
          <StyledValues aria-label="敌人属性">
            {Object.entries(ATTRIBUTES).map(([key, { help }]) => {
              const expression = isDummy ? undefined : enemyExpression?.[key];
              const value = format(expression ? Math.round(expression.calculate() * 100) / 100 : attributes[key]);
              return (
                <div key={key}>
                  <dt>
                    {labelOf(key)}
                    {help && <HelpTip text={help} />}
                  </dt>
                  <dd className={COLORS[key]} style={fitNumeral(value)} data-wide={(!isDummy && value.length > 12) || undefined}>
                    {isDummy ? (
                      <DummyInput
                        name={key}
                        value={attributes[key]}
                        onCommit={(next) => {
                          if (next === attributes[key]) return;
                          if (!picked) setEnemyData(enemyData);
                          const now = useDamageCalculatorStore.getState().enemyBase;
                          setEnemyBase({ ...now, attributes: { ...now.attributes, [key]: next } });
                        }}
                      />
                    ) : expression ? (
                      <ExpressionDisplay mode="in_game" plain expression={expression} value={value} />
                    ) : value}
                  </dd>
                </div>
              );
            })}
          </StyledValues>
        </>
      )}
    </StyledCard>
  );
}
