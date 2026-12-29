import { memo, useEffect } from "react";
import { useShallow } from "zustand/react/shallow";
import { HelpTip } from "~/components/ui/HelpTip";
import { Tag } from "~/components/ui/Tag";
import { useDamageCalculatorStore } from "~/stores/damageCalculatorStore";
import { Uncounted } from "../../RelicSection/Shared";
import { GroupTitle, StyledGridContainer, StyledGridItem, StyledGridItemInner, StyledGridItemTitle } from "../TopicSpecSelector";
import { getTopicConfig } from "../../topics";
import { countSelected, isMechanicAvailable, pruneMechanics, toggleMechanic } from "./generic-topic-spec-items";

/**
 * 通用的主题机制选择面板：按 `topics/<主题>.ts` 的 `mechanics` 渲染分组与条目。
 *
 * 选中的条目存在 store 的 `topicSpecItems` 里（底栏「清空」会把它一并清掉），
 * 由 CalcCenter 交给 `analyzeTopicSpec` 当作藏品 buff 计算。
 * rogue_4 / 5 / 6 有各自专门的面板（Rogue4Selector 等），不走这里。
 */
export default memo(function GenericTopicSelector() {
  const { topic, difficulty, topicSpecItems, setTopicSpecItems } = useDamageCalculatorStore(
    useShallow((state) => ({
      topic: state.rogueInput.topic,
      difficulty: state.rogueInput[state.rogueInput.topic].difficulty,
      topicSpecItems: state.topicSpecItems,
      setTopicSpecItems: state.setTopicSpecItems,
    })),
  );
  const groups = getTopicConfig(topic)?.mechanics ?? [];

  // 难度调低后，把当前难度下不会出现的条目从已选里去掉
  useEffect(() => {
    setTopicSpecItems((items) => pruneMechanics(items, topic, difficulty));
  }, [topic, difficulty, setTopicSpecItems]);

  return (
    <>
      {groups.map((group) => (
        <div key={group.id} className="flex flex-col gap-2">
          <GroupTitle tag={group.max && group.max > 1 ? `${countSelected(topicSpecItems, group)} / ${group.max}` : undefined}>{group.title}</GroupTitle>
          {group.uncounted && <Uncounted>{group.uncounted}</Uncounted>}
          <StyledGridContainer $cols={4}>
            {group.items.map((item) => {
              const available = isMechanicAvailable(item, difficulty);
              // 没有可计算效果的条目只作展示
              const computed = item.buffs.length > 0;
              return (
                <StyledGridItem
                  key={item.id}
                  $text={[item.description, item.note, item.uncounted].join("")}
                  $selected={topicSpecItems.some((selected) => selected.id === item.id)}
                  $disabled={!available || !computed}
                  onClick={() => setTopicSpecItems((items) => toggleMechanic(items, group, item))}
                >
                  <StyledGridItemInner>
                    <div className="flex flex-col gap-0.5 justify-center">
                      <StyledGridItemTitle>
                        <span>{item.name}</span>
                        {!available && <Tag>N{item.minDifficulty} 起</Tag>}
                        {available && !computed && <Tag tone="warning">未计入</Tag>}
                        {item.hint && (
                          // 点问号是想看说明，不是要选
                          <span className="flex self-center" onClick={(evt) => evt.stopPropagation()}>
                            <HelpTip text={item.hint} />
                          </span>
                        )}
                      </StyledGridItemTitle>
                      <div className="text-tiny">{item.description}</div>
                      {item.note && <div className="text-tiny text-ak-blue">{item.note}</div>}
                      {item.uncounted && <Uncounted>{item.uncounted}</Uncounted>}
                    </div>
                  </StyledGridItemInner>
                </StyledGridItem>
              );
            })}
          </StyledGridContainer>
        </div>
      ))}
    </>
  );
});
