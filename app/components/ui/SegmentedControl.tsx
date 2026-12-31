import { useId } from "react";
import { css, styled } from "styled-components";
import { PHONE } from "./media";

const numericLabel = { className: "yyj-gsf", "data-numeric": true };

const StyledGroup = styled.div`
  display: inline-flex;
  flex-wrap: wrap;
  max-width: 100%;
  background: var(--black-gray);
`;

/** 每格里铺满一个透明的原生单选框：点哪里都行，方向键、读屏都用浏览器自带的 */
const StyledSegment = styled.label<{ $height?: number; $danger?: boolean }>`
  position: relative;
  flex: 1 0 auto;
  & > input {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    margin: 0;
    opacity: 0;
    cursor: pointer;
  }
  & > span {
    display: flex;
    align-items: center;
    justify-content: center;
    min-width: 2.75rem;
    height: 2.5rem;
    padding: 0 0.875rem;
    font-size: 0.875rem;
    font-weight: 700;
    white-space: nowrap;
    color: var(--light-gray);
  }
  /* 纯数字选项使用展示数字，文字选项保留界面字体。 */
  & > span[data-numeric] {
    padding: 0;
    font-weight: 500;
  }
  & > input:hover + span {
    color: var(--ak-blue);
  }
  & > input:checked + span {
    background: var(--ak-blue);
    color: black;
  }
  /* 选中的格子本来就是蓝的，里面再套一圈黑的才看得出焦点 */
  & > input:focus-visible + span {
    box-shadow:
      inset 0 0 0 2px var(--ak-blue),
      inset 0 0 0 4px var(--black-gray);
  }
  /* 手机上加高，好点 */
  ${PHONE} {
    & > span {
      height: 2.75rem;
    }
  }
  ${({ $height }) =>
    $height &&
    css`
      && > span {
        height: ${$height}px;
        min-width: ${$height < 30 ? 50 : 64}px;
        padding: 0 12px;
        font-size: ${$height < 28 ? 12 : 13}px;
      }
    `}
  ${({ $danger }) =>
    $danger &&
    css`
      & > input:checked + span {
        background: var(--ak-red);
        color: white;
      }
    `}
`;

/** 几个互斥的短选项（2～6 个）并排摆开，点一下就选。选项多或者字长的用下拉 */
export function SegmentedControl<V extends string>({
  options,
  value,
  onChange,
  label,
  height,
}: {
  /** `danger` 的选中时是红底白字，给「紧急」 */
  options: { value: V; label: string; danger?: boolean }[];
  value: V;
  onChange: (value: V) => void;
  /** 给读屏的名字。看得见的标签由用的地方自己摆 */
  label: string;
  /** 一格多高（px），两端都是这么高。不写是平常的 2.5rem，手机 2.75rem */
  height?: number;
}) {
  const name = useId();
  return (
    <StyledGroup role="radiogroup" aria-label={label}>
      {options.map((option) => (
        <StyledSegment key={option.value} $height={height} $danger={option.danger}>
          <input
            type="radio"
            name={name}
            value={option.value}
            checked={option.value === value}
            onChange={() => onChange(option.value)}
          />
          <span {...(/^\d+$/.test(option.label) ? numericLabel : {})}>{option.label}</span>
        </StyledSegment>
      ))}
    </StyledGroup>
  );
}
