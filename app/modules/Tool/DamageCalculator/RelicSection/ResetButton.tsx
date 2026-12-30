import { toast } from "react-toastify";
import { styled } from "styled-components";
import { focusRing } from "~/components/ui/focus-ring";
import { useUndoToast } from "~/modules/Tool/components/use-undo-toast";
import { useDamageCalculatorStore } from "~/stores/damageCalculatorStore";

const StyledResetButton = styled.button`
  width: 64px;
  height: 30px;
  color: white;
  font-weight: bold;
  background: var(--black-gray);
  border: 1px solid var(--mid-gray);
  ${focusRing()}
`;

/** 回到默认。不先弹窗确认，点错了用提示条里的「撤销」放回去 */
export default function ResetButton({ mobile = false }: { mobile?: boolean }) {
  const resetInputs = useDamageCalculatorStore((state) => state.resetInputs);
  const undoToast = useUndoToast();

  const reset = async () => {
    undoToast();
    try {
      const undo = await resetInputs();
      if (undo) undoToast("已重置", undo);
    } catch (error) {
      console.error(error);
      toast.error("关卡数据加载失败");
    }
  };

  return (
    <StyledResetButton type="button" onClick={reset}>
      {mobile ? <span className="yyj-mobile-reset">重置</span> : "重置"}
    </StyledResetButton>
  );
}
