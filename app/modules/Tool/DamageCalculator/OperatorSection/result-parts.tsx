import { styled } from "styled-components";
import { damageTypeStyle } from "../engine-client/damage-types";
import { numeral } from "../layout/parts";
import type { CSSProperties } from "react";
import type { DamagePart } from "./result-view";

/** 伤害结果的几个小件，简洁版、详细版共用 */

export const Numeral = styled.span`
  ${numeral}
`;

const StyledType = styled.span<{ $size: number }>`
  display: inline-flex;
  align-items: center;
  gap: 6px;
  white-space: nowrap;
  &::before {
    content: "";
    flex: none;
    width: ${({ $size }) => $size}px;
    height: ${({ $size }) => $size}px;
    background: var(--type-color);
  }
`;
/** 伤害类型：一个色块加名字 */
export function DamageType({ type, small }: { type: string; small?: boolean }) {
  const { label, color } = damageTypeStyle(type);
  return (
    <StyledType $size={small ? 6 : 10} style={{ "--type-color": color } as CSSProperties}>
      {label}
    </StyledType>
  );
}

const StyledBar = styled.div<{ $height: number }>`
  height: ${({ $height }) => $height}px;
  display: flex;
  background: var(--black-gray);
`;
/** 几种伤害各占多少的色带 */
export const DamageBar = ({ parts, height }: { parts: DamagePart[]; height: number }) => (
  <StyledBar aria-hidden $height={height}>
    {parts.map(({ type, share }) => (
      <div key={type} style={{ width: `${share * 100}%`, background: damageTypeStyle(type).color }} />
    ))}
  </StyledBar>
);

/** 一条长短，给每个敌人用。`main` 是主目标 */
export const LengthBar = ({ share, main }: { share: number; main?: boolean }) => (
  <StyledBar aria-hidden $height={6} style={{ background: "#363636" }}>
    <div style={{ width: `${share * 100}%`, background: main ? "var(--ak-blue)" : "#8a9aa0" }} />
  </StyledBar>
);
