import { styled } from "styled-components";
import { HelpTip } from "~/components/ui/HelpTip";
import { PHONE } from "~/components/ui/media";
import { SegmentedControl } from "~/components/ui/SegmentedControl";
import { useDamageCalculatorStore } from "~/stores/damageCalculatorStore";
import ToolSelect from "../../components/ToolSelect";
import { resolveScenario, scenarioChoices, scenarioOperatorOf, scenarioOptionsOf, shownOptions } from "../engine-client/scenario";

/** 分段按钮最多摆几档，再多就用下拉（`DESIGN.md` 的 SegmentedControl） */
const MAX_SEGMENTS = 6;

const StyledScenario = styled.div`
  margin-bottom: 1rem;
  padding: 0.75rem 1rem;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.75rem 2.5rem;
  background: var(--black-gray-70);
`;

/** 名字在左，按钮在右，放不下就换行 */
const StyledOption = styled.div`
  max-width: 100%;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.5rem 0.75rem;
  /* 手机上一个选项占一行，两头对齐 */
  ${PHONE} {
    width: 100%;
    justify-content: space-between;
  }
`;

const StyledLabel = styled.div`
  display: flex;
  align-items: center;
  gap: 0.375rem;
  font-size: 0.875rem;
  font-weight: 700;
`;

/**
 * 场景选项：干员阻挡着敌人没有、有几个敌人之类。摆哪些、叫什么、什么时候有用都由引擎的清单按技能给。
 *
 * 只看清单、当前技能和练度，不看引擎这一次有没有算出结果：引擎算不了的原因可能就是某个选项，收起来就改不回去了。
 * 一个能摆的都没有时整条不显示。
 */
export function ScenarioOptions() {
  const picked = useDamageCalculatorStore((state) => state.engineScenario);
  const setEngineScenario = useDamageCalculatorStore((state) => state.setEngineScenario);
  const catalog = useDamageCalculatorStore((state) => state.engineCatalog);
  const charInput = useDamageCalculatorStore((state) => state.charInput);
  const position = useDamageCalculatorStore((state) => state.charData?.position);

  // 清单没取到、技能没接入时是空的
  const options = scenarioOptionsOf(catalog, charInput?.skillKey);
  if (options.length === 0) return null;
  const scenario = resolveScenario(options, picked, position);
  const shown = shownOptions(options, scenarioOperatorOf(charInput), scenario);
  if (shown.length === 0) return null;

  return (
    <StyledScenario role="group" aria-label="场景">
      {shown.map((option) => {
        const { key, label, description } = option;
        const choices = scenarioChoices(option);
        const value = choices.find((choice) => choice.value === scenario[key])?.key ?? "";
        const onChange = (next: string) =>
          setEngineScenario({ ...picked, [key]: choices.find((choice) => choice.key === next)!.value });
        return (
          <StyledOption key={key}>
            <StyledLabel>
              {label}
              {description && <HelpTip text={description} />}
            </StyledLabel>
            {choices.length > MAX_SEGMENTS ? (
              <ToolSelect
                aria-label={label}
                className="w-24"
                classNames={{ trigger: "bg-black-gray h-10 min-h-10 data-[focus-visible=true]:!outline-none" }}
                array={choices}
                getKey={(choice) => choice.key}
                getValue={(choice) => choice.label}
                selectedKeys={[value]}
                onSelectionChange={(keys) => onChange(String([...keys][0]))}
              />
            ) : (
              <SegmentedControl
                label={label}
                options={choices.map((choice) => ({ value: choice.key, label: choice.label }))}
                value={value}
                onChange={onChange}
              />
            )}
          </StyledOption>
        );
      })}
    </StyledScenario>
  );
}
