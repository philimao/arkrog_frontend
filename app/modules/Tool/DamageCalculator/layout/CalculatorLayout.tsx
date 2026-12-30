import { useEffect, useRef, type ReactNode } from "react";
import { useDamageCalculatorStore } from "~/stores/damageCalculatorStore";
import { PHONE } from "~/components/ui/media";
import { createGlobalStyle, styled } from "styled-components";
import { COMPACT, TABLET, DOCK_HEIGHT, TIGHT_COLUMNS, TWO_COLUMNS } from "./media";

/** 结果栏吸顶时离窗口上沿、离底栏各留多少（px） */
const GAP = 14;

/**
 * 全站的背景层写着 `overflow: hidden`，它里面的 `position: sticky` 不起作用。`clip` 一样不让内容溢出，又不挡吸顶。
 * 只在计算器页面换。站点的导航也写着 `sticky`，在别的页面上一样没有起作用，这里照旧让它跟着页面滚走
 */
const StickyInsideBackground = createGlobalStyle`
  /* 下拉挂在 body 下。组件默认把弹层的行内宽度锁在触发框宽度。 */
  [data-slot="popover"]:has(.calc-skill-options) {
    width: max-content !important;
    min-width: min(196px, 100vw - 32px);
    max-width: calc(100vw - 32px);
  }
  .calc-skill-options [role="option"] {
    height: auto;
    min-height: 36px;
  }
  .calc-skill-options [role="option"] [data-label] {
    white-space: normal;
    overflow-wrap: anywhere;
    overflow: visible;
    text-overflow: clip;
  }
  ${PHONE} {
    .calculator-layout input { scroll-margin-block: 180px; }
    body:has(.calculator-layout) .Toastify__toast-container--top-right {
      top: var(--calc-toast-top, 56px);
    }
    body:has(.calculator-layout) .Toastify__toast--stacked::before { pointer-events:none; }
    body:has(.calculator-layout):has([aria-label="藏品库"][role=dialog]) .Toastify__toast-container--top-right {top:84px;}
    body:has(.calculator-detail) { overflow: hidden; }
    body:has(.calculator-detail) .Toastify__toast-container--top-right { top: 96px; }
    div:has(> .container > .calculator-layout[inert]) > nav { visibility: hidden; }
    div:has(> .container .calculator-detail) > nav {
      position: fixed;
      inset: 0 0 auto;
      z-index: 40;
    }
    div:has(> .container .calculator-detail) > .container {
      margin-top: 54px;
    }
    .calculator-layout:has(.calculator-detail) > div:first-of-type {
      visibility: hidden;
    }
    div:has(> .container > .calculator-layout) > footer { display:none; }
  }
  ${COMPACT} {
    body:has(.calculator-layout):has([role=dialog][aria-label="藏品库"],[role=dialog][aria-label="主题机制"][aria-hidden=false]) {overflow:hidden;}
  }
  div:has(> .container > .calculator-layout) {
    overflow: clip;
    &:not(:has(.calculator-detail)) > nav {
      position: relative;
    }
    /* 站点的页脚正好垫在底栏下面，和以前一样看不见。它上面那一大截空去掉，不然滚到底时右栏会被顶上去，标题就看不见了 */
    & > footer > div {
      margin-top: 0;
      box-shadow: none;
    }
  }
`;

const StyledLayout = styled.div`
  /* 真实伤害在计算器里用橙色，别的页面不变 */
  --damage-true: #ffbb3d;
  /* 两栏比站点平常的内容区宽一点，左右各往外伸出一截 */
  --calc-width: min(1248px, 96vw);
  width: var(--calc-width);
  margin-left: calc(50% - var(--calc-width) / 2);
  min-height: 100vh;
  padding-top: 14px;
  display: flex;
  flex-direction: column;
  gap: 20px;
  ${PHONE} {
    --calc-width: calc(100vw - 20px);
    min-height: calc(100dvh - 54px);
    padding-top: 0;
    gap: 0;
  }
  ${TABLET} {
    display: grid;
    grid-template-columns: minmax(0, 1.2fr) minmax(340px, 1fr);
    align-items: start;
    gap: 14px;
  }
  ${COMPACT} {
    & > div:first-of-type {
      background: #2c2c2c;
      gap: 0;
      & > div[hidden] {
        display: none;
      }
      & > div:not(:first-child) {
        padding: 0 12px;
      }
    }
  }
  ${TWO_COLUMNS} {
    display: grid;
    grid-template-columns: minmax(0, 1.54fr) minmax(385px, 1fr);
    align-items: start;
    gap: clamp(22px, 3vw, 48px);
  }
  ${TIGHT_COLUMNS} {
    grid-template-columns: minmax(0, 1fr) 350px;
    gap: 18px;
  }
`;
const StyledSetup = styled.div`
  min-width: 0;
  padding-bottom: 24px;
  display: flex;
  flex-direction: column;
  gap: 20px;
`;
const StyledRail = styled.aside<{ $top: boolean }>`
  ${PHONE} {
    position: sticky;
    z-index: 10;
    order: ${(p) => (p.$top ? -1 : 1)};
    top: ${(p) => (p.$top ? "0" : "auto")};
    bottom: ${(p) => (p.$top ? "auto" : "0")};
    margin: ${(p) => (p.$top ? "0" : "auto")} -10px 0;
    border-block: 1px solid var(--ak-blue);
    background: #191919;
    padding: 4px 10px calc(4px + env(safe-area-inset-bottom));
    .calculator-layout:has(input:focus:not([type="radio"], [type="checkbox"])) & {
      position: static;
    }
  }
  min-width: 0;
  ${TABLET} {
    position: sticky;
    top: ${GAP}px;
    max-height: calc(100dvh - var(--rail-top, ${GAP}px) - ${GAP}px);
    overflow-y: auto;
    scrollbar-width: thin;
  }
  ${TWO_COLUMNS} {
    position: sticky;
    top: ${GAP}px;
    max-height: calc(100dvh - var(--rail-top, ${GAP}px) - ${DOCK_HEIGHT + GAP}px);
    overflow-y: auto;
    scrollbar-width: thin;
    scrollbar-color: #676767 transparent;
  }
`;

/** 左边配置、右边结果。右边和左边顶边对齐，滚下去以后停在窗口上沿，超出的在它自己里面滚 */
export function CalculatorLayout({ setup, result }: { setup: ReactNode; result: ReactNode }) {
  const top = useDamageCalculatorStore((s) => s.summaryTop);
  const covered = useDamageCalculatorStore((s) => s.showRelics || s.showTopicSpec);
  const rail = useRef<HTMLElement>(null);
  /** 能用的高度从它现在的上沿算起：还没吸顶时上面有站点的导航 */
  useEffect(() => {
    let frame = 0;
    const measure = () => {
      frame = 0;
      const top = rail.current?.getBoundingClientRect().top;
      if (top !== undefined) rail.current!.style.setProperty("--rail-top", `${Math.max(GAP, Math.round(top))}px`);
    };
    const schedule = () => (frame ||= requestAnimationFrame(measure));
    const anchor = rail.current!;
    const observer = new ResizeObserver(() => {
      if (anchor.offsetWidth === window.innerWidth) document.body.style.setProperty("--calc-toast-top", `${56 + (top ? anchor.offsetHeight : 0)}px`);
    });
    observer.observe(anchor);
    measure();
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule);
    return () => {
      observer.disconnect();
      document.body.style.removeProperty("--calc-toast-top");
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
    };
  }, [top]);
  return (
    <StyledLayout className="calculator-layout" inert={covered}>
      <StickyInsideBackground />
      <StyledSetup>{setup}</StyledSetup>
      <StyledRail ref={rail} $top={top}>
        {result}
      </StyledRail>
    </StyledLayout>
  );
}
