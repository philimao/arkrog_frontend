import { Button } from "@heroui/react";
import type { ReactNode } from "react";
import { styled } from "styled-components";
import { focusRing } from "./focus-ring";
import { PHONE } from "./media";

// 用 HeroUI 的，不用原生的 button：原生的按回车，react-aria 会当成读屏在点，用它打开的浮层要等页面上的动画全停了才接过焦点
const StyledIconButton = styled(Button)`
  flex: none;
  width: 2rem;
  min-width: 0;
  height: 2rem;
  background: var(--black-gray);
  color: white;
  &:hover {
    color: var(--ak-blue);
  }
  ${focusRing()}
  /* 手指点不准，和手机上别的控件一样大 */
  ${PHONE} {
    width: 2.75rem;
    height: 2.75rem;
  }
`;

/** 只有图标的按钮。`label` 是它的名字：读屏念出来，鼠标停上去也能看到 */
export function IconButton({ icon, label, onPress }: { icon: ReactNode; label: string; onPress: () => void }) {
  return (
    <StyledIconButton isIconOnly radius="none" disableRipple aria-label={label} title={label} onPress={onPress}>
      {icon}
    </StyledIconButton>
  );
}
