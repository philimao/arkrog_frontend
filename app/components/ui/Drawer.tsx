import { DrawerBody, DrawerContent, DrawerFooter, DrawerHeader, Drawer as HeroDrawer } from "@heroui/react";
import { useReducedMotion } from "framer-motion";
import { useEffect, useRef, type ReactNode, type RefObject } from "react";
import { styled } from "styled-components";
import { focusRing } from "./focus-ring";

const StyledBackButton = styled.button`
  flex: none;
  padding: 0.5rem 2rem;
  background: var(--black-gray);
  font-size: 1rem;
  cursor: pointer;
  &:hover {
    color: var(--ak-blue);
  }
  ${focusRing()}
`;

/** Tab 停得到的。HeroUI 在头尾各放了一个给读屏用的「取消」，`tabindex` 是 -1，不算 */
const FOCUSABLE = ':is(a[href], button:not(:disabled), input:not(:disabled), [tabindex]):not([tabindex="-1"])';

/**
 * Tab 走到头就绕回来，不跑到后面的页面上：跑出去以后按 Esc 就关不掉了。
 *
 * HeroUI 本来管这件事，但是 `@react-aria/overlays` 装了两个版本，互相认不得，它那一份没有生效，
 * 反而会在 `document` 的捕获阶段把焦点送出去。所以要在 `window` 上抢在它前面。
 */
function useKeepFocusInside(open: boolean, drawer: RefObject<HTMLElement | null>) {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (evt: KeyboardEvent) => {
      const { current } = drawer;
      // 算式的气泡开在抽屉外面，它自己管
      if (evt.key !== "Tab" || !current?.contains(evt.target as Node)) return;
      const stops = [...current.querySelectorAll<HTMLElement>(FOCUSABLE)];
      const [first, last] = [stops[0], stops[stops.length - 1]];
      const atEdge = evt.shiftKey ? evt.target === first || evt.target === current : evt.target === last;
      if (!atEdge) return;
      evt.preventDefault();
      evt.stopPropagation();
      (evt.shiftKey ? last : first).focus();
    };
    window.addEventListener("keydown", onKeyDown, true);
    return () => window.removeEventListener("keydown", onKeyDown, true);
  }, [open, drawer]);
}

/**
 * 从右边拉出来的抽屉，左边的页面还看得见、滚得动；手机上占满宽度。页面有贴底的条时停在它上面。
 * 按「返回」、按 Esc、点外面都能关，关掉以后焦点回到打开它的按钮。
 *
 * `children` 放不下时自己滚；`footer` 固定在最下面，不跟着滚，上面的内容变长变短它都不动。
 */
export function Drawer({
  open,
  onClose,
  title,
  children,
  footer,
}: {
  open: boolean;
  onClose: () => void;
  title: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
}) {
  const drawer = useRef<HTMLElement>(null);
  useKeepFocusInside(open, drawer);
  const reducedMotion = useReducedMotion();

  return (
    <HeroDrawer
      ref={drawer}
      isOpen={open}
      onClose={onClose}
      placement="right"
      radius="none"
      shadow="none"
      // 不盖住左边的页面，也不锁住它的滚动：要边选边看那边的变化
      backdrop="transparent"
      shouldBlockScroll={false}
      hideCloseButton
      disableAnimation={!!reducedMotion}
      classNames={{
        // 101：在顶栏上面、贴底的条下面，和 DESIGN.md 里排的一样。宽度不算页面的滚动条，不然右边会被它压住
        wrapper: "z-[101] w-full h-[calc(100dvh-var(--footer-height,0px))]",
        base: "w-full max-w-none md:w-[32rem] bg-[rgba(68,68,68,0.85)] backdrop-blur-[10px] text-white",
        header: "min-w-0 flex-1 items-center gap-2 px-4 py-0 text-2xl font-bold",
        body: "gap-4 px-4 pt-0 pb-4 overscroll-contain",
        footer: "block max-h-[45%] flex-none overflow-y-auto overscroll-contain p-0",
      }}
    >
      <DrawerContent>
        {/* 「返回」不放进标题：读屏把标题当抽屉的名字念 */}
        <div className="flex flex-none items-center py-4">
          <DrawerHeader>{title}</DrawerHeader>
          <StyledBackButton type="button" onClick={onClose}>
            返回
          </StyledBackButton>
        </div>
        <DrawerBody>{children}</DrawerBody>
        {footer && <DrawerFooter>{footer}</DrawerFooter>}
      </DrawerContent>
    </HeroDrawer>
  );
}
