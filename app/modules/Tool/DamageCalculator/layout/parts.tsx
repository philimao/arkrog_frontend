import { COMPACT } from "./media";
import type { CSSProperties, ReactNode } from "react";
import { css, styled } from "styled-components";
import { focusRing } from "~/components/ui/focus-ring";
import ToolSelect from "~/modules/Tool/components/ToolSelect";

/**
 * 计算器几个区块共用的小件。尺寸照界面稿写 px，不跟着根字号变，只给计算器用（`DESIGN.md` 的「伤害计算器」）
 */

/** 计算器的展示数值沿用 yyj-gsf，并保留数值区的字距。 */
export const numeral = css`
  font-family: var(--yyj-gsf);
  font-weight: 500;
  font-style: normal;
  font-optical-sizing: none;
  font-variation-settings: normal;
  font-synthesis: none;
  letter-spacing: 0.022em;
`;

/** Google Sans Flex 500 的前进宽度上界（em）。合计后向上取到 0.25em，给像素取整留余量。 */
const DIGIT_WIDTHS: Record<string, number> = {
  "0": 0.71, "1": 0.42, "2": 0.58, "3": 0.59, "4": 0.64,
  "5": 0.61, "6": 0.62, "7": 0.55, "8": 0.61, "9": 0.62,
  ",": 0.28, ".": 0.28,
};
export function fitNumeral(text: string, spacing = 0.022): CSSProperties {
  const width = [...text].reduce((sum, char) => sum + (DIGIT_WIDTHS[char] ?? 1) + spacing, 0);
  const em = Math.max(1, Math.ceil(width * 4) / 4);
  return { "--fit": `${100 / em}cqi` } as CSSProperties;
}

/** 区块标题那一行，右边可以放一个操作 */
export const StyledHeading = styled.div`
  min-height: 50px;
  display: flex;
  align-items: center;
  gap: 10px;
  & > h2 {
    min-width: 0;
    display: flex;
    align-items: baseline;
    gap: 9px;
    font-size: 22px;
    font-weight: 700;
    line-height: 33px;
    white-space: nowrap;
  }
  & > h2 > small {
    overflow: hidden;
    text-overflow: ellipsis;
    font-size: 16px;
    font-weight: 400;
    color: var(--light-gray);
  }
  ${COMPACT} {
    min-height: 44px;
    & > h2 {
      font-size: 17px;
    }
    & > h2 > small {
      font-size: 13px;
    }
  }
  & > :not(h2) {
    margin-left: auto;
  }
`;

/** 没有底色的文字按钮 */
export const StyledLink = styled.button`
  flex: none;
  min-height: 30px;
  display: inline-flex;
  align-items: center;
  gap: 5px;
  font-size: 13px;
  font-weight: 700;
  white-space: nowrap;
  color: var(--light-gray);
  &:hover:not(:disabled) {
    color: var(--ak-blue);
  }
  &:disabled {
    opacity: 0.4;
    cursor: not-allowed;
  }
  ${focusRing("0px")}
`;

const StyledChevron = styled.svg<{ $open: boolean }>`
  flex: none;
  transform: rotate(${({ $open }) => ($open ? 180 : 0)}deg);
  transition: transform 0.2s ease-in-out;
  @media (prefers-reduced-motion: reduce) {
    transition: none;
  }
`;
export const Chevron = ({ open = false, size = 13 }: { open?: boolean; size?: number }) => (
  <StyledChevron aria-hidden $open={open} width={size} height={size} viewBox="0 0 16 16" fill="none">
    <path d="M3 6l5 5 5-5" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
  </StyledChevron>
);

const StyledField = styled.div`
  ${COMPACT} {
    && [data-slot="trigger"] {
      padding-inline: 5px 2px;
    }
    && [data-slot="innerWrapper"] {
      width: calc(100% - 11px);
      max-width: none;
    }
    && [data-slot="value"] {
      font-size: 12px;
      padding-right: 0;
      white-space: normal;
      line-height: 15px;
    }
    && [aria-label="技能"] [data-slot="value"] {
      display: -webkit-box;
      -webkit-box-orient: vertical;
      -webkit-line-clamp: 2;
      overflow: hidden;
    }
    && [data-slot="selectorIcon"] {
      right: 2px;
      width: 11px;
    }
    && > :first-child {
      font-size: 12px;
    }
  }
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 2px;
  & > :first-child {
    height: 20px;
    display: flex;
    align-items: center;
    gap: 5px;
    font-size: 13px;
    line-height: 20px;
    color: var(--light-gray);
    white-space: nowrap;
  }
`;

/** 名字在上、控件在下的一格 */
export const Field = ({ label, children }: { label: ReactNode; children: ReactNode }) => (
  <StyledField>
    <div>{label}</div>
    {children}
  </StyledField>
);

const SELECT_CLASSES = {
  trigger:
    "h-[37px] min-h-[37px] pl-[11px] pr-1 rounded-none bg-black-gray data-[hover=true]:bg-black-gray data-[focus-visible=true]:!outline-2 data-[focus-visible=true]:!outline-ak-blue data-[focus-visible=true]:!outline-offset-[-2px]",
  value: "text-[14px] font-bold text-white",
  selectorIcon: "w-[14px] h-[14px] end-[8px]",
  popoverContent: "rounded-none",
  listbox: "rounded-none",
};

/** 一格下拉。`ToolSelect` 的矮一号的样子，名字由 `Field` 摆 */
export function FieldSelect<T>({ label, icon, ...props }: { label: string; icon?: ReactNode } & Omit<Parameters<typeof ToolSelect<T>>[0], "label">) {
  return (
    <Field
      label={
        icon ? (
          <>
            {icon}
            {label}
          </>
        ) : (
          label
        )
      }
    >
      <ToolSelect<T> {...(props as Parameters<typeof ToolSelect<T>>[0])} aria-label={label} classNames={SELECT_CLASSES} />
    </Field>
  );
}

const StyledText = styled.input`
  width: 100%;
  min-width: 0;
  height: 37px;
  padding: 0 11px;
  background: var(--black-gray);
  color: white;
  font-size: 15px;
  font-weight: 700;
  &:focus {
    outline: 1px solid var(--ak-blue);
    outline-offset: -1px;
  }
`;
/** 填数字的框。字怎么变成数由用的地方管（`use-live-text.ts`） */
export const TextInput = StyledText;
