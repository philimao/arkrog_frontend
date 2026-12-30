import type { ReactNode } from "react";
import { COMPACT } from "../layout/media";
import { styled } from "styled-components";
import { HelpTip } from "~/components/ui/HelpTip";
import { SegmentedControl } from "~/components/ui/SegmentedControl";
import { Stepper } from "~/components/ui/Stepper";
import { useDamageCalculatorStore } from "~/stores/damageCalculatorStore";
import type { ScenarioValue } from "../engine-api/types";
import { pickScenario, resolveScenario, scenarioChoices, scenarioOperatorOf, scenarioOptionsOf, shownOptions } from "../engine-client/scenario";

/** 一排按钮最多摆几档。更多的只会是连续的整数，用「− 数 +」 */
const MAX_SEGMENTS = 6;

const StyledRow = styled.div`
  display: flex;
  align-items: center;
`;
const StyledScenario = styled.div`
  min-width: 0;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px 18px;
`;

/** 名字在左，按钮在右 */
const StyledOption = styled.div`
  max-width: 100%;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 4px 9px;
  ${COMPACT} {
    flex: 1 1 100%;
    & > [role="radiogroup"] {
      flex: 1;
    }
    &&& label > span {
      min-width: 34px;
      height: 34px;
      padding-inline: 6px;
    }
  }
`;

const StyledLabel = styled.div`
  display: flex;
  align-items: center;
  gap: 5px;
  font-size: 13px;
  color: var(--light-gray);
`;

/**
 * 输出条件：干员阻挡着敌人没有、有几个敌人之类。摆哪些、叫什么、什么时候有用都由引擎的清单按技能给。
 *
 * 只看清单、当前技能和练度，不看引擎这一次有没有算出结果：引擎算不了的原因可能就是某个选项，收起来就改不回去了。
 * 一个能摆的都没有时整条不显示。
 */
export function ScenarioOptions({ summary }: { summary?: ReactNode }) {
  const picked = useDamageCalculatorStore((state) => state.engineScenario);
  const setEngineScenario = useDamageCalculatorStore((state) => state.setEngineScenario);
  const catalog = useDamageCalculatorStore((state) => state.engineCatalog);
  const charInput = useDamageCalculatorStore((state) => state.charInput);
  const position = useDamageCalculatorStore((state) => state.charData?.position);

  // 清单没取到、技能没接入时是空的
  const options = scenarioOptionsOf(catalog, charInput);
  if (options.length === 0) return null;
  const scenario = resolveScenario(options, picked, position);
  const shown = shownOptions(options, scenarioOperatorOf(charInput), scenario);
  if (shown.length === 0) return null;

  const controls = (
    <StyledScenario role="group" aria-label="输出条件">
      {shown.map((option) => {
        const { key, label, description } = option;
        const choices = scenarioChoices(option);
        const value = choices.find((choice) => choice.value === scenario[key])?.key ?? "";
        const pick = (next: ScenarioValue) => setEngineScenario(pickScenario(option, picked, next, position));
        const onChange = (next: string) => pick(choices.find((choice) => choice.key === next)!.value);
        return (
          <StyledOption key={key}>
            <StyledLabel>
              {label}
              {description && <HelpTip text={description} />}
            </StyledLabel>
            {option.kind === "count" && choices.length > MAX_SEGMENTS ? (
              <Stepper label={label} min={option.min} max={option.max} value={Number(scenario[key])} onChange={pick} />
            ) : (
              <SegmentedControl label={label} height={26} options={choices.map((choice) => ({ value: choice.key, label: choice.label }))} value={value} onChange={onChange} />
            )}
          </StyledOption>
        );
      })}
    </StyledScenario>
  );
  if (!summary) return controls;
  return (
    <StyledRow>
      {controls}
      {summary}
    </StyledRow>
  );
}
