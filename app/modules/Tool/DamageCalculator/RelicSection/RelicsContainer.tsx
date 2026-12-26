import { styled } from "styled-components";
import { relicAlterToBasic } from "~/modules/Tool/DamageCalculator/utils";
import React, { type FormEvent, useMemo, useState } from "react";
import { LazyImage } from "~/components/LazyImage";
import { assetsHost } from "~/utils/tools";
import { StyledModeOption, StyledModeSelector, StyledTitle } from "~/modules/Tool/components/Shared";
import ToolInput from "~/modules/Tool/components/ToolInput";
import { useDamageCalculatorStore } from "~/stores/damageCalculatorStore";
import type { RelicDataExt, RelicWrapper } from "~/types/gameData";
import { CalculatorHelper } from "../calculator";
import { useShallow } from "zustand/react/shallow";
import { manualRangeText } from "../manual-input";
import { layerLabel, relicLayerLimit, shownLayerCap } from "../relics/layer-limit";
import { useDraftText } from "../use-draft-text";
import { getRelicNotes } from "../relics/notes";
import { isInactiveAtOperatorHp } from "../relics/operator-hp";
import RelicConditionCheckbox from "./RelicConditionCheckbox";
import { INACTIVE_LOOK, Uncounted } from "./Shared";
import { useSelectedRelics } from "./use-selected-relics";

const StyledRelicsContainer = styled.div`
  margin-top: 1rem;
  max-height: calc(100vh - 20.5rem);
  overflow-y: auto;
`;

const StyledRelicsInner = styled.div`
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 1rem;
`;

export default function RelicsContainer({
  relicsWrappers,
  showIds,
}: {
  relicsWrappers: Record<string, RelicWrapper>;
  showIds: string[];
}) {
  const [showAll, setShowAll] = useState(true);
  const [mode, setMode] = useState("列表模式");
  const selectedRelics = useSelectedRelics();

  return (
    <StyledRelicsContainer>
      <StyledTitle modes={["列表模式", "集中模式"]} activeMode={mode} setActiveMode={setMode}>
        <StyledModeSelector>
          <StyledModeOption $active={showAll} onClick={() => setShowAll(true)}>
            显示全部
          </StyledModeOption>
          <StyledModeOption $active={!showAll} onClick={() => setShowAll(false)}>
            隐藏无关
          </StyledModeOption>
        </StyledModeSelector>
      </StyledTitle>
      <StyledRelicsInner>
        {Object.values(relicsWrappers)
          .filter((relicWrapper) => showIds.includes(relicWrapper.id) && (showAll || !relicWrapper.disabled))
          .sort((a, b) => {
            const aDisabled = a.disabled;
            const bDisabled = b.disabled;
            if (aDisabled === bDisabled) return 0;
            return aDisabled ? 1 : -1;
          })
          .map((relicWrapper) => (
            <RelicBlock key={relicWrapper.id} relicWrapper={relicWrapper} selectedRelics={selectedRelics} />
          ))}
      </StyledRelicsInner>
    </StyledRelicsContainer>
  );
}

const StyledRelicBlock = styled.div<{ $selected: boolean; $disabled: boolean; $inactive: boolean }>`
  display: flex;
  gap: 1rem;
  position: relative;
  padding: 1rem 0.75rem;
  background: ${(props) => (props.$selected ? "black" : "rgba(24, 24, 24, 0.70)")};
  border: 1px solid ${(props) => (props.$selected ? "var(--ak-blue)" : "transparent")};
  box-shadow: ${(props) => (props.$selected ? "0 0 4px 0 var(--ak-blue)" : "none")};
  user-select: none;
  cursor: ${(props) => (props.$disabled ? "not-allowed" : "pointer")};
  opacity: ${(props) => (props.$disabled ? "0.5" : "1")};
  position: relative;
  & > * {
    ${(props) => props.$inactive && INACTIVE_LOOK}
  }

  &:hover::after {
    content: ${(props) => (props.$disabled ? "'该藏品暂未生效'" : "''")};
    position: absolute;
    top: -25px;
    left: 50%;
    transform: translateX(-50%);
    background: rgba(0, 0, 0, 0.8);
    color: white;
    padding: 4px 8px;
    border-radius: 4px;
    font-size: 12px;
    white-space: nowrap;
    z-index: 1000;
    display: ${(props) => (props.$disabled ? "block" : "none")};
  }
`;

const StyledImageWrapper = styled.div`
  position: relative;
  width: 4rem;
  height: 4rem;
  flex-shrink: 0;
  & > img {
    width: 100%;
    height: 100%;
    object-fit: contain;
  }
`;

/** 层数单独一行，放在游戏说明下面：放在名字那一行会把名字和说明压住 */
const StyledLayerRow = styled.div`
  margin-top: 0.25rem;
  width: fit-content;
  display: flex;
  align-items: center;
  gap: 0.25rem;
  color: var(--ak-blue);
  font-size: 0.8rem;
  font-weight: bold;
  white-space: nowrap;
`;

/** 在藏品下方显示对当前干员、关卡、敌人的生效情况，此时不要打开藏品生效过程的debugRelic */
const debugRelic = false;

function RelicBlock({
  relicWrapper,
  selectedRelics,
}: {
  relicWrapper: RelicWrapper;
  selectedRelics: (RelicDataExt & RelicWrapper)[];
}) {
  const { charData, charInput, enemyData, stageData, setRelicLayer, toggleRelicSelection } = useDamageCalculatorStore();
  const relicMap = useDamageCalculatorStore((state) => state.relicDataMap[state.rogueInput.topic]);
  const selectedIds = useDamageCalculatorStore(useShallow((state) => state.rogueInput[state.rogueInput.topic].relics));
  const layer = useDraftText(relicWrapper.layer, (text) => setRelicLayer(relicWrapper.id, text));

  function updateRelicLayer(evt: FormEvent) {
    evt.preventDefault();
    layer.commit();
  }

  const selected = selectedIds.includes(relicWrapper.id);
  const relic = { ...relicMap[relicWrapper.id], ...relicWrapper };
  const layerCap = shownLayerCap(relic);

  const buffStrs = useMemo(() => {
    if (!debugRelic) return [];
    const context = CalculatorHelper.createAdditionContext();
    const relicData = relicMap[relicWrapper.id];
    const relic = { ...relicData, ...relicWrapper };
    CalculatorHelper.applyRelic(
      {
        relic,
        relics: [relic],
        charData,
        charInput,
        enemyData,
        stageData,
      },
      context,
    );
    return CalculatorHelper.printRelic(relic.name, context);
  }, [charData, charInput, enemyData, relicMap, relicWrapper, stageData]);

  return (
    <StyledRelicBlock
      $selected={selected}
      $disabled={relicWrapper.disabled}
      $inactive={isInactiveAtOperatorHp(relic, selectedRelics)}
      key={relicWrapper.id}
      onClick={() => !relicWrapper.disabled && toggleRelicSelection(relicWrapper.id)}
    >
      <StyledImageWrapper>
        <LazyImage src={assetsHost + `roguelike_topic_itempic/${relicAlterToBasic(relicWrapper.id)}.png`} />
      </StyledImageWrapper>
      <div className="min-w-0">
        <div className="font-bold mb-1">{relicWrapper.name}</div>
        <div className="text-xs font-light">{relicWrapper.usage}</div>
        {getRelicNotes(relic).map((note) => (
          <Uncounted key={note}>{note}</Uncounted>
        ))}
        <RelicConditionCheckbox relic={relic} />
        {relicWrapper.hasLayer && !relicWrapper.disabled && (
          <StyledLayerRow onClick={(evt) => evt.stopPropagation()}>
            <span>{layerLabel(relic)}</span>
            <ToolInput
              // 输入框自带的样式是 3rem 高的大框，这里压成一行字高；宽度放得下三位数，再宽的话窗口 1024px 时会伸出卡片
              style={{ width: "2rem", height: "1.25rem", padding: 0, background: "#333333", textAlign: "center", fontSize: "inherit" }}
              aria-label={layerLabel(relic)}
              title={manualRangeText(relicLayerLimit(relic))}
              value={layer.text}
              setValue={layer.setText}
              onEnter={updateRelicLayer}
              onBlur={updateRelicLayer}
              changeOnWheel
            />
            {layerCap !== undefined && <span>/ {layerCap}</span>}
          </StyledLayerRow>
        )}
        {buffStrs.length > 0 && (
          <div className="text-tiny mt-2 pt-2 whitespace-pre-wrap" style={{ borderTop: "1px solid var(--ak-blue)" }}>
            {buffStrs.join("\n")}
          </div>
        )}
      </div>
    </StyledRelicBlock>
  );
}
