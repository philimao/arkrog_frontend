import { useId } from "react";
import { styled } from "styled-components";
import { PHONE } from "./media";

const StyledGroup = styled.div`
  display: inline-flex;
  flex-wrap: wrap;
  max-width: 100%;
  background: var(--black-gray);
`;

/** 每格里铺满一个透明的原生单选框：点哪里都行，方向键、读屏都用浏览器自带的 */
const StyledSegment = styled.label`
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
  /* 数字字体只有一个字重，不加粗 */
  & > span[data-numeric] {
    padding: 0;
    font-family: "NovecentoWide", sans-serif;
    font-weight: 400;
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
`;

/** 几个互斥的短选项（2～6 个）并排摆开，点一下就选。选项多或者字长的用下拉 */
export function SegmentedControl<V extends string>({
  options,
  value,
  onChange,
  label,
}: {
  options: { value: V; label: string }[];
  value: V;
  onChange: (value: V) => void;
  /** 给读屏的名字。看得见的标签由用的地方自己摆 */
  label: string;
}) {
  const name = useId();
  return (
    <StyledGroup role="radiogroup" aria-label={label}>
      {options.map((option) => (
        <StyledSegment key={option.value}>
          <input
            type="radio"
            name={name}
            value={option.value}
            checked={option.value === value}
            onChange={() => onChange(option.value)}
          />
          <span data-numeric={/^\d+$/.test(option.label) || undefined}>{option.label}</span>
        </StyledSegment>
      ))}
    </StyledGroup>
  );
}
