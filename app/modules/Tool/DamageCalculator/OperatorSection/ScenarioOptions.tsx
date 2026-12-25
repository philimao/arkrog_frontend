import { styled } from "styled-components";
import { useDamageCalculatorStore } from "~/stores/damageCalculatorStore";
import ToolSelect from "../../components/ToolSelect";
import { resolveScenario, scenarioChoices, scenarioOptionsOf } from "../engine-client/scenario";

const StyledScenario = styled.div`
  background: var(--black-gray);
  padding: 1rem;
  margin-bottom: 0.5rem;
`;

const StyledTitle = styled.div`
  font-weight: bold;
  font-size: 1.1rem;
  & > span {
    margin-left: 0.5rem;
    font-size: 0.8rem;
    font-weight: normal;
    color: var(--light-gray);
  }
`;

const StyledOptions = styled.div`
  margin-top: 0.5rem;
  display: flex;
  flex-wrap: wrap;
  /* 说明文字长短不一，几个选项按顶端对齐，下拉才在同一条线上 */
  align-items: flex-start;
  gap: 0.5rem 1rem;
  & > * {
    width: 12rem;
    max-width: 100%;
  }
  /* 手机上一行一个 */
  @media (max-width: 480px) {
    flex-direction: column;
    & > * {
      width: 100%;
    }
  }
`;

/**
 * 场景选项：干员阻挡着敌人没有、有几个敌人之类。摆哪些、叫什么由引擎的清单按技能给（docs/13-engine-client.md 第 5.1 节）。
 *
 * 只看清单和当前技能，不看引擎这一次有没有算出结果：引擎算不了的原因可能就是某个选项，收起来就改不回去了。
 * 清单没取到、技能没接入、技能没有选项的，整块不显示。
 */
export function ScenarioOptions() {
  const picked = useDamageCalculatorStore((state) => state.engineScenario);
  const setEngineScenario = useDamageCalculatorStore((state) => state.setEngineScenario);
  const catalog = useDamageCalculatorStore((state) => state.engineCatalog);
  const skillKey = useDamageCalculatorStore((state) => state.charInput?.skillKey);
  const position = useDamageCalculatorStore((state) => state.charData?.position);

  // 页面不认识的类型（后端比页面新）没有可选的值，不显示
  const options = scenarioOptionsOf(catalog, skillKey).filter((option) => scenarioChoices(option).length > 0);
  if (options.length === 0) return null;
  const scenario = resolveScenario(options, picked, position);

  return (
    <StyledScenario>
      <StyledTitle>
        场景
        <span>只影响下面的伤害结果，不改面板</span>
      </StyledTitle>
      <StyledOptions>
        {options.map((option) => {
          const choices = scenarioChoices(option);
          const { key, label, description } = option;
          return (
            <div key={key}>
              <ToolSelect
                array={choices}
                getKey={(item) => item.key}
                getValue={(item) => item.label}
                getDescription={(item) => item.description}
                label={label}
                aria-label={label}
                selectedKeys={choices.filter(({ value }) => value === scenario[key]).map((item) => item.key)}
                onChange={(evt) => {
                  const choice = choices.find((item) => item.key === evt.target.value);
                  if (choice) setEngineScenario({ ...picked, [key]: choice.value });
                }}
              />
              {/* 说明放在下拉外面：交给下拉自己显示的话，标签会压在选中的值上 */}
              {description && <div className="text-light-gray text-[0.75rem] leading-snug mt-1">{description}</div>}
            </div>
          );
        })}
      </StyledOptions>
    </StyledScenario>
  );
}
