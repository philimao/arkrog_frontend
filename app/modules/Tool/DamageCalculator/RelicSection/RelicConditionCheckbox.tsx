import { styled } from "styled-components";
import { useDamageCalculatorStore } from "~/stores/damageCalculatorStore";
import type { RelicDataExt, RelicWrapper } from "~/types/gameData";
import { getRelicCondition, isConditionOn, type RelicCondition } from "../relics/conditions";
import { useOperatorSituation, useSelectedRelics } from "./use-selected-relics";

const StyledRow = styled.label`
  margin-top: 0.25rem;
  /* 只有框和字这么宽，点旁边的空白不算勾 */
  width: fit-content;
  display: flex;
  align-items: flex-start;
  gap: 0.25rem;
  font-size: 0.75rem;
  line-height: 1rem;
  cursor: pointer;
  & > input {
    flex: none;
    margin-top: 0.0625rem;
    width: 0.875rem;
    height: 0.875rem;
    accent-color: var(--ak-blue);
    cursor: pointer;
  }
`;

const StyledCorner = styled.label<{ $aboveLayer: boolean }>`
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

interface ConditionCheckboxProps {
  /** 藏品、通宝的名字，读屏用 */
  name: string;
  condition: RelicCondition;
  checked: boolean;
  onChange: (checked: boolean) => void;
  /** 小图标上：只有右下角一个框。写成 `aboveLayer` 的让开下面的层数框 */
  corner?: boolean | "aboveLayer";
}

/** 勾选框加条件的那几个字，点字也能勾。卡片、图标本身点了会选中、取消或者停用，勾选不能冒泡上去 */
export function ConditionCheckbox({ name, condition, checked, onChange, corner = false }: ConditionCheckboxProps) {
  const checkbox = <input type="checkbox" aria-label={`${name}：${condition.label}`} checked={checked} onChange={(evt) => onChange(evt.target.checked)} />;
  if (corner)
    return (
      <StyledCorner $aboveLayer={corner === "aboveLayer"} onClick={(evt) => evt.stopPropagation()}>
        {checkbox}
      </StyledCorner>
    );
  return (
    <StyledRow onClick={(evt) => evt.stopPropagation()}>
      {checkbox}
      <span>{condition.label}</span>
    </StyledRow>
  );
}

type Relic = RelicDataExt & RelicWrapper;

/**
 * 藏品的勾选项：这件藏品的条件现在成不成立（relics/conditions.ts）。没有登记条件的藏品不显示。
 * 默认是一行「☑ 只阻挡着 1 名敌人」，用在选择列表的卡片和图标的悬停提示里；小图标没有地方放字，用 `corner`。
 * 几处用的是同一个组件，状态直接读写 store，不在组件里另存一份，所以不会不一致。
 */
export default function RelicConditionCheckbox({ relic, corner = false }: { relic: Relic; corner?: boolean }) {
  const condition = getRelicCondition(relic);
  if (!condition || relic.disabled) return null;
  return <RelicCheckbox relic={relic} condition={condition} corner={corner} />;
}

/** 单独一个组件：没有勾选项的卡片有两百多张，不用跟着处境重画 */
function RelicCheckbox({ relic, condition, corner }: { relic: Relic; condition: RelicCondition; corner: boolean }) {
  const updateRelic = useDamageCalculatorStore((state) => state.updateRelic);
  const situation = useOperatorSituation();
  const relics = useSelectedRelics();
  return (
    <ConditionCheckbox
      name={relic.name}
      condition={condition}
      checked={isConditionOn(relic, condition, { ...situation, relics })}
      onChange={(checked) => updateRelic(relic.id, "conditionOn", checked)}
      corner={corner && (relic.hasLayer ? "aboveLayer" : true)}
    />
  );
}
