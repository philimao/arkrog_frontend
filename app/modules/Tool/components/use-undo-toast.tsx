import { useCallback, useEffect, useRef } from "react";
import { toast, type Id } from "react-toastify";
import { styled } from "styled-components";
import { focusRing } from "~/components/ui/focus-ring";

const StyledNotice = styled.div`
  display: flex;
  align-items: center;
  gap: 1rem;
  color: white;
`;
const StyledUndoButton = styled.button`
  padding: 0.25rem 0.5rem;
  color: var(--ak-blue);
  font-weight: bold;
  ${focusRing()}
`;

/** 够看清、来得及点 */
const UNDO_MS = 8000;

/**
 * 做完一件事以后给一条能撤销的提示。返回的函数每调用一次就换成新的一条；离开页面以后不能再撤销。
 * 不传 `undo` 的只收起上一条
 */
export function useUndoToast(): (text?: string, undo?: () => void) => void {
  const notice = useRef<Id>(undefined);
  /** 最近一次的撤销。连着做时旧的提示条还没退完，点它的也算最近这一次的 */
  const latest = useRef<() => void>(undefined);
  const show = useCallback((text?: string, undo?: () => void) => {
    latest.current = undefined;
    if (notice.current !== undefined) toast.dismiss(notice.current);
    if (!text || !undo) return;
    latest.current = undo;
    const undoOnce = () => {
      latest.current?.();
      latest.current = undefined;
    };
    // 传函数：直接传元素的话，提示条会把自己的几个属性塞给它，一路落到 div 上
    notice.current = toast(
      () => (
        <StyledNotice>
          {text}
          <StyledUndoButton type="button" onClick={undoOnce}>
            撤销
          </StyledUndoButton>
        </StyledNotice>
      ),
      { autoClose: UNDO_MS },
    );
  }, []);
  useEffect(() => () => show(), [show]);
  return show;
}
