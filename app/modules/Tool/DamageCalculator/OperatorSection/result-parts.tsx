import { css, styled } from "styled-components";
import { damageTypeStyle } from "../engine-client/damage-types";
import type { DamagePart } from "./result-view";

/** 伤害结果的简洁版、详细版共用的几个小件 */

/** 数字。数字字体里没有的字（「～」「…」）用后面的字体 */
export const numeral = css`
  font-family: "NovecentoWide", sans-serif;
  font-weight: 400;
  font-variant-numeric: tabular-nums;
`;

export const Numeral = styled.span`
  ${numeral}
  font-size: 0.875rem;
`;

const StyledMark = styled.span`
  flex: none;
  display: inline-block;
  width: 1rem;
  height: 1rem;
  line-height: 1rem;
  text-align: center;
  font-size: 0.75rem;
  font-weight: 700;
  color: black;
`;

/** 伤害类型的小方块：颜色加一个字 */
export function DamageMark({ type }: { type: string }) {
  const { label, mark, color } = damageTypeStyle(type);
  return (
    <StyledMark role="img" aria-label={label} title={label} style={{ background: color }}>
      {mark}
    </StyledMark>
  );
}

const StyledBar = styled.div<{ $thick?: boolean }>`
  display: flex;
  height: ${({ $thick }) => ($thick ? "0.5rem" : "0.25rem")};
  background: var(--semi-black);
`;

/** 几种伤害各占多少的色带。`thick` 只给主数下面那一条 */
export function DamageBar({ parts, thick }: { parts: DamagePart[]; thick?: boolean }) {
  return (
    <StyledBar aria-hidden $thick={thick}>
      {parts.map(({ type, share }) => (
        <div key={type} style={{ width: `${share * 100}%`, background: damageTypeStyle(type).color }} />
      ))}
    </StyledBar>
  );
}

/** 一条占比，给每个敌人用 */
export const ShareBar = ({ share }: { share: number }) => (
  <StyledBar aria-hidden>
    <div style={{ width: `${share * 100}%`, background: "var(--light-mid-gray)" }} />
  </StyledBar>
);

const StyledMarks = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: 0.25rem 1rem;
  /* 一种都没有时也占着一行，免得数字来了跳一下 */
  min-height: 1.25rem;
  & > span {
    display: inline-flex;
    align-items: center;
    gap: 0.375rem;
  }
`;

/** 每种伤害一个方块、一个数 */
export const DamageMarks = ({ parts, text }: { parts: DamagePart[]; text: (part: DamagePart) => string }) => (
  <StyledMarks>
    {parts.map((part) => (
      <span key={part.type}>
        <DamageMark type={part.type} />
        <Numeral>{text(part)}</Numeral>
      </span>
    ))}
  </StyledMarks>
);
