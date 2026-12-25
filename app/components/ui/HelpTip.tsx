import { Tooltip } from "@heroui/react";
import { useRef, useState } from "react";
import { styled } from "styled-components";
import { focusRing } from "./focus-ring";

const StyledButton = styled.button`
  position: relative;
  flex: none;
  display: inline-flex;
  border-radius: 50%;
  color: var(--light-mid-gray);
  cursor: help;
  &:hover {
    color: var(--ak-blue);
  }
  /* 图标小，手指点不准，往外扩一圈 */
  &::after {
    content: "";
    position: absolute;
    inset: -0.75rem;
  }
  ${focusRing("2px")}
`;

/** 标签旁的问号，悬停、键盘聚焦、点按都能看到一句话 */
export function HelpTip({ text }: { text: string }) {
  // Tooltip 自己不管点按：按下去反而会关，触屏上就一直打不开。所以打开、关上由这里管
  const [open, setOpen] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  return (
    <Tooltip
      content={text}
      isOpen={open}
      onOpenChange={setOpen}
      closeDelay={100}
      isDismissable
      // 问号自己不算「外面」，不然悬停着再点一下就关了
      shouldCloseOnInteractOutside={(element) => !button.current?.contains(element)}
      radius="none"
      shadow="none"
      classNames={{ content: "max-w-72 border border-mid-gray bg-black-gray px-3 py-2 text-xs text-white" }}
    >
      <StyledButton ref={button} type="button" aria-label={text} onClick={() => setOpen(true)}>
        <svg aria-hidden width="1rem" height="1rem" viewBox="0 0 24 24" fill="none">
          <path
            d="M12 17V16.9929M12 14.8571C12 11.6429 15 12.3571 15 9.85714C15 8.27919 13.6568 7 12 7C10.6567 7 9.51961 7.84083 9.13733 9M21 12C21 16.9706 16.9706 21 12 21C7.02944 21 3 16.9706 3 12C3 7.02944 7.02944 3 12 3C16.9706 3 21 7.02944 21 12Z"
            stroke="currentColor"
            strokeWidth="1.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </StyledButton>
    </Tooltip>
  );
}
