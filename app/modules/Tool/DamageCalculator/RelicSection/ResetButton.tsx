import { useEffect, useRef } from "react";
import { toast, type Id } from "react-toastify";
import { styled } from "styled-components";
import { focusRing } from "~/components/ui/focus-ring";
import { useDamageCalculatorStore } from "~/stores/damageCalculatorStore";

const StyledResetButton = styled.button`
  width: 4rem;
  height: 1.875rem;
  color: white;
  font-weight: bold;
  background: var(--black-gray);
  border: 1px solid var(--mid-gray);
  ${focusRing()}
`;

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

/** 回到默认。不先弹窗确认，点错了用提示条里的「撤销」放回去 */
export default function ResetButton() {
  const resetInputs = useDamageCalculatorStore((state) => state.resetInputs);
  const notice = useRef<Id>(undefined);
  /** 最近一次重置的撤销。连着重置时旧的提示条还没退完，点它的也算最近这一次的 */
  const undo = useRef<() => void>(undefined);
  const dismiss = () => {
    undo.current = undefined;
    if (notice.current !== undefined) toast.dismiss(notice.current);
  };
  // 离开页面以后不能再撤销
  useEffect(() => dismiss, []);

  const reset = async () => {
    dismiss();
    try {
      undo.current = await resetInputs();
      if (!undo.current) return;
      const undoOnce = () => {
        undo.current?.();
        undo.current = undefined;
      };
      notice.current = toast(
        <StyledNotice>
          已重置
          <StyledUndoButton type="button" onClick={undoOnce}>
            撤销
          </StyledUndoButton>
        </StyledNotice>,
        { autoClose: UNDO_MS },
      );
    } catch (error) {
      console.error(error);
      toast.error("关卡数据加载失败");
    }
  };

  return (
    <StyledResetButton type="button" onClick={reset}>
      重置
    </StyledResetButton>
  );
}
