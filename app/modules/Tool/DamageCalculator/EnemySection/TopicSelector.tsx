import type { RogueTopic } from "~/types/gameData";
import { useGameDataStore } from "~/stores/gameDataStore";
import { useDamageCalculatorStore } from "~/stores/damageCalculatorStore";
import ToolSelect from "~/modules/Tool/components/ToolSelect";
import { ALL_TOPIC_TECHTREE_BUFF } from "~/modules/Tool/DamageCalculator/utils";
import { getDifficultyOptions, getTopicConfig } from "~/modules/Tool/DamageCalculator/topics";
import { styled } from "styled-components";
import { StyledTitle } from "~/modules/Tool/components/Shared";

const StyledTopicSelector = styled.div`
  margin-bottom: 1rem;
`;

export default function TopicSelector() {
  const { topics } = useGameDataStore();
  const { setRogueKey, setRogueDifficulty, setRogueTech: setRougeTech, rogueInput } = useDamageCalculatorStore();

  const rogueKey = rogueInput.topic;

  // 难度选择：档数来自主题配置（topics/<主题>.ts 的 difficulty.max）
  const difficulties = getDifficultyOptions(rogueKey);

  return (
    <StyledTopicSelector>
      <StyledTitle>选择主题</StyledTitle>
      <div className="grid gap-x-4 gap-y-1" style={{ gridTemplateColumns: "repeat(auto-fill, 15rem)" }}>
        <ToolSelect<{ id: string; name: string }>
          disallowEmptySelection={true}
          label="肉鸽主题"
          // 只列登记了主题配置（topics/<主题>.ts）的主题，新主题没接入前不会出现在这里
          array={Object.values(topics!).filter((item) => !!getTopicConfig(item.id))}
          getKey={(item) => item.id}
          getValue={(item) => item.name}
          selectedKeys={[rogueKey]}
          onChange={(evt) => setRogueKey(evt.target.value as RogueTopic)}
        />
        <ToolSelect
          disallowEmptySelection={true}
          label="难度选择"
          array={difficulties}
          getKey={(levelItem) => levelItem.value.toString()}
          getValue={(levelItem) => levelItem.label}
          selectedKeys={[rogueInput[rogueKey].difficulty.toString()]}
          onChange={(evt) => setRogueDifficulty(parseInt(evt.target.value))}
        />
        <ToolSelect
          disallowEmptySelection={true}
          label="科技树加成"
          array={ALL_TOPIC_TECHTREE_BUFF[rogueKey]}
          getValue={(item) => item.name ?? item.label}
          getKey={(item) => item.label}
          selectedKeys={[rogueInput[rogueKey].tech]}
          onChange={(evt) => setRougeTech(evt.target.value)}
        />
      </div>
    </StyledTopicSelector>
  );
}
