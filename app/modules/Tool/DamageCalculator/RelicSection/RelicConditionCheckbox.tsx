import { styled } from "styled-components";
import { useDamageCalculatorStore } from "~/stores/damageCalculatorStore";
import type { RelicDataExt, RelicWrapper } from "~/types/gameData";
import { getRelicCondition } from "../relics/conditions";

const StyledConditionWrapper = styled.label<{ $aboveLayer: boolean }>`
  position: absolute;
  right: 0;
  bottom: ${(props) => (props.$aboveLayer ? "1rem" : "0")};
  height: 1.25rem;
  width: 1.25rem;
  background: var(--black-gray);
  display: flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  & > input {
    width: 0.875rem;
    height: 0.875rem;
    accent-color: var(--ak-blue);
    cursor: pointer;
  }
`;

/**
 * 藏品图标右下角的勾选项：这件藏品的条件现在成不成立（relics/conditions.ts）。没有登记条件的藏品不显示。
 * 已选栏、选择列表、页面底部用的是同一个组件，状态直接读写 store，不在组件里另存一份，所以几处不会不一致。
 */
export default function RelicConditionCheckbox({ relic }: { relic: RelicDataExt & RelicWrapper }) {
  const updateRelic = useDamageCalculatorStore((state) => state.updateRelic);
  const condition = getRelicCondition(relic);
  if (!condition || relic.disabled) return null;
  return (
    // 图标本身点了会停用或取消选择，勾选不能冒泡上去
    <StyledConditionWrapper $aboveLayer={relic.hasLayer} title={condition.label} onClick={(evt) => evt.stopPropagation()}>
      <input
        type="checkbox"
        aria-label={`${relic.name}：${condition.label}`}
        checked={relic.conditionOn ?? condition.defaultOn}
        onChange={(evt) => updateRelic(relic.id, "conditionOn", evt.target.checked)}
      />
    </StyledConditionWrapper>
  );
}
