import { useState } from "react";
import { styled } from "styled-components";
import { focusRing } from "./focus-ring";

const StyledStepper = styled.div`
  flex: none;
  display: inline-flex;
  align-items: stretch;
  height: 30px;
  background: var(--black-gray);
  & > button {
    width: 30px;
    display: flex;
    align-items: center;
    justify-content: center;
    background: #393939;
    color: white;
    &:hover:not(:disabled) {
      color: var(--ak-blue);
    }
    &:disabled {
      opacity: 0.45;
      cursor: not-allowed;
    }
    ${focusRing()}
  }
  & > input {
    width: 41px;
    min-width: 0;
    background: transparent;
    text-align: center;
    font-size: 15px;
    font-weight: 700;
    color: white;
    &:focus {
      outline: 1px solid var(--ak-blue);
      outline-offset: -1px;
    }
  }
  /* 没有上限的，数字占着上限的位置，按钮才对得齐 */
  & > input[data-open] {
    width: 76px;
  }
  & > small {
    width: 35px;
    align-self: center;
    font-size: 11px;
    font-weight: 700;
    white-space: nowrap;
    color: var(--light-mid-gray);
  }
`;

const Sign = ({ plus }: { plus?: boolean }) => (
  <svg aria-hidden width="12" height="12" viewBox="0 0 12 12" stroke="currentColor" strokeWidth="2">
    <path d={plus ? "M6 1v10M1 6h10" : "M1 6h10"} />
  </svg>
);

/**
 * 「− 数 +」。点一下差一档，中间的数能直接填。
 * 填的是整数就马上生效，超出范围的夹住；空着的时候还按原来的算，离开时换回来
 */
export function Stepper({
  value,
  min,
  max,
  onChange,
  label,
  showMax = true,
  increment = 1,
}: {
  value: number;
  min: number;
  max: number;
  onChange: (value: number) => void;
  /** 给读屏的名字 */
  label: string;
  /** 后面写不写「/ 上限」 */
  showMax?: boolean;
  /** 相邻两档相差的数值 */
  increment?: number;
}) {
  const [draft, setDraft] = useState<string | null>(null);
  const clamp = (next: number) => Math.min(max, Math.max(min, next));
  const step = (by: number) => {
    setDraft(null);
    onChange(clamp(value + by * increment));
  };
  const type = (text: string) => {
    const digits = text.normalize("NFKC").trim();
    if (!/^\d+$/.test(digits)) {
      // 清空了等着重填；混进别的字的当没按
      if (digits === "") setDraft("");
      return;
    }
    const typed = clamp(Number(digits));
    const next = min + Math.floor((typed - min) / increment) * increment;
    // 还没填到下限的先留着填的字，填到了再生效
    setDraft(Number(digits) < min ? digits : String(typed));
    if (Number(digits) >= min && next !== value) onChange(next);
  };
  return (
    <StyledStepper role="group" aria-label={label} onClick={(evt) => evt.stopPropagation()}>
      <button type="button" aria-label={`${label}减 ${increment}`} disabled={value <= min} onClick={() => step(-1)}>
        <Sign />
      </button>
      <input
        type="text"
        inputMode="numeric"
        autoComplete="off"
        aria-label={label}
        title={`${min}～${max}`}
        data-open={!showMax || undefined}
        value={draft ?? String(value)}
        onChange={(evt) => type(evt.target.value)}
        onFocus={(evt) => evt.target.select()}
        onBlur={() => setDraft(null)}
        onKeyDown={(evt) => {
          if (evt.key === "Enter") evt.currentTarget.blur();
          if (evt.key === "ArrowUp" || evt.key === "ArrowDown") {
            evt.preventDefault();
            step(evt.key === "ArrowUp" ? 1 : -1);
          }
        }}
      />
      {showMax && <small>/ {max}</small>}
      <button type="button" aria-label={`${label}加 ${increment}`} disabled={value >= max} onClick={() => step(1)}>
        <Sign plus />
      </button>
    </StyledStepper>
  );
}
