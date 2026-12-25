import { css, styled } from "styled-components";
import type {
  Dispatch,
  HTMLAttributes,
  ReactNode,
  SetStateAction,
} from "react";
import { focusRing } from "~/components/ui/focus-ring";

const StyledTitleWrapper = styled.div`
  height: 3rem;
  font-weight: bold;
  font-size: 1.5rem;
  padding-bottom: 0.25rem;
  margin-bottom: 1rem;
  border-bottom: var(--ak-blue) 1px solid;
  display: flex;
`;

/** 标题文字后面可以跟 `Tag` */
const StyledTitleText = styled.span`
  display: flex;
  align-items: center;
  align-self: end;
  gap: 0.625rem;
`;

export const StyledModeSelector = styled.div`
  margin-left: auto;
  display: flex;
  gap: 1rem;
  font-size: 0.9rem;
  cursor: pointer;
`;

const modeOption = css<{ $active: boolean }>`
  color: ${(props) => (props.$active ? "var(--ak-blue)" : "white")};
  display: flex;
  align-self: end;
`;

/** 只有样子。有的地方外面已经包了按钮，所以它自己不是按钮 */
export const StyledModeOption = styled.span<{ $active: boolean }>`
  ${modeOption}
`;

const StyledModeButton = styled.button<{ $active: boolean }>`
  ${modeOption}
  position: relative;
  cursor: pointer;
  /* 字矮，上下各扩一截好点。左右不扩：最右边的会顶出标题，在能滚的框里多出一条滚动条 */
  &::after {
    content: "";
    position: absolute;
    inset: -0.75rem 0;
  }
  ${focusRing("2px")}
`;

export function StyledTitle({
  children,
  modes,
  activeMode,
  setActiveMode,
}: {
  children: ReactNode;
  modes?: string[];
  activeMode?: string;
  setActiveMode?: Dispatch<SetStateAction<string>>;
}) {
  return (
    <StyledTitleWrapper>
      <StyledTitleText>{children}</StyledTitleText>
      {modes && activeMode && setActiveMode && (
        <StyledModeSelector>
          {modes.map((mode) => (
            <StyledModeButton
              key={mode}
              type="button"
              aria-pressed={activeMode === mode}
              $active={activeMode === mode}
              onClick={() => setActiveMode(mode)}
            >
              {mode}
            </StyledModeButton>
          ))}
        </StyledModeSelector>
      )}
    </StyledTitleWrapper>
  );
}

const StyledGridContainer = styled.div<{ $width: string }>`
  display: grid;
  gap: 0.25rem 1rem;
  grid-template-columns: repeat(auto-fit, ${(props) => props.$width});
  margin-bottom: 1rem;
`;

export function GridContainer({
  width = "15rem",
  ...props
}: { width?: string } & HTMLAttributes<HTMLDivElement>) {
  return (
    <StyledGridContainer $width={width} {...props}>
      {props.children}
    </StyledGridContainer>
  );
}
