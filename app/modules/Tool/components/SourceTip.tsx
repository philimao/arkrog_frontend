import { Tooltip } from "@heroui/react";
import { useRef, useState, type ReactNode } from "react";
import { styled } from "styled-components";
import { focusRing } from "~/components/ui/focus-ring";

const StyledTrigger = styled.button`
  position: relative;
  font: inherit;
  color: inherit;
  text-decoration: underline dashed 1px;
  text-decoration-color: color-mix(in srgb, currentColor 50%, transparent);
  text-underline-offset: 4px;
  cursor: help;
  ${focusRing("2px")}
`;

/**
 * 数字是怎么加出来的。鼠标停上去、键盘走到都能看；手机上点一下打开，再点一下或者点空白处收起。
 * `content` 打开时才算，表里有十几个数，平时用不着
 */
export default function SourceTip({ content, children }: { content: () => ReactNode; children: ReactNode }) {
  // Tooltip 按下去就关，触屏上一直打不开，所以打开、关上由这里管（同 `HelpTip`）
  const [open, setOpen] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  /** 按下去的时候：是不是手指，那时开着没有 */
  const press = useRef({ touch: false, open: false });
  return (
    <Tooltip
      content={open ? content() : null}
      isOpen={open}
      onOpenChange={setOpen}
      delay={150}
      closeDelay={150}
      isDismissable
      shouldCloseOnInteractOutside={(element) => !trigger.current?.contains(element)}
      radius="none"
      classNames={{ content: "max-w-[92vw] border border-mid-gray bg-black-gray px-3 py-2" }}
    >
      <StyledTrigger
        ref={trigger}
        type="button"
        onPointerDownCapture={(evt) => (press.current = { touch: evt.pointerType !== "mouse", open })}
        onClick={() => setOpen(!(press.current.touch && press.current.open))}
      >
        {children}
      </StyledTrigger>
    </Tooltip>
  );
}
