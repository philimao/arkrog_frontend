import { styled } from "styled-components";
import { focusRing } from "~/components/ui/focus-ring";
import { Tag } from "~/components/ui/Tag";

export const StyledRelicCount = styled.button.attrs({ type: "button" })`
  ${focusRing("0px")}
  width: 4.5rem;
  min-width: 4.5rem;
  height: 4rem;
  background: #333333 url(/images/tool/calculator/footer_panel_relic.png) no-repeat center top / contain;
  display: flex;
  align-items: center;
  justify-content: center;
  user-select: none;
  cursor: pointer;
`;

export const StyledRelicCountInner = styled.div`
  text-align: center;
  font-family: var(--yyj-digits), sans-serif;
`;

export const StyledClearRelicsButton = styled.button`
  color: white;
  background: var(--ak-dark-red);
  font-weight: bold;
  width: 4rem;
  height: 2rem;
`;

/**
 * 选中了、但按「干员当前生命」没有加成的藏品：小图标的图、卡片里的内容用这个样子。
 * 透明度和置灰的卡片一样，另外去掉颜色。用户手动停用的是整格都很淡、颜色还在，两种分得开；格子、选中的边框不变，看得出它还选着
 */
export const INACTIVE_LOOK = "opacity: 0.5; filter: grayscale(1);";

/** 没有算进结果的：黄色的「未计入」，后面跟是哪几样；整件都没有算的只有标签。藏品和主题机制共用 */
export function Uncounted({ children }: { children?: string }) {
  return (
    <div className="mt-1 flex items-start gap-1 text-xs/5">
      <Tag tone="warning">未计入</Tag>
      {children && <span>{children}</span>}
    </div>
  );
}
