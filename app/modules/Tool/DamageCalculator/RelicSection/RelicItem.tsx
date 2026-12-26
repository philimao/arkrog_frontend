import { relicAlterToBasic } from "~/modules/Tool/DamageCalculator/utils";
import { styled } from "styled-components";
import { assetsHost } from "~/utils/tools";
import type { RelicWrapper } from "~/types/gameData";
import { useDamageCalculatorStore } from "~/stores/damageCalculatorStore";
import { Tooltip } from "@heroui/react";
import { manualRangeText } from "../manual-input";
import { layerLabel, relicLayerLimit, shownLayerCap } from "../relics/layer-limit";
import { useDraftText } from "../use-draft-text";
import { getRelicNotes } from "../relics/notes";
import { isInactiveAtOperatorHp } from "../relics/operator-hp";
import RelicConditionCheckbox from "./RelicConditionCheckbox";
import { INACTIVE_LOOK, Uncounted } from "./Shared";
import { useSelectedRelics } from "./use-selected-relics";

const StyledRelicItem = styled.div<{
  $editable: boolean;
  $userActive: boolean;
}>`
  position: relative;
  height: 100%;
  aspect-ratio: 1;
  cursor: pointer;
  background: ${(props) => (props.$editable ? "var(--black-gray)" : "transparent")};
  opacity: ${(props) => (props.$userActive ? "1" : "0.3")};
  user-select: none;
  & > div > * {
    pointer-events: ${(props) => (props.$userActive ? "auto" : "none")};
  }
`;

const StyledInner = styled.div`
  position: absolute;
  left: 50%;
  top: 50%;
  transform: translate(-50%, -50%);
  height: 100%;
  width: 200%;
  display: flex;
  justify-content: center;
  pointer-events: none;
`;

const StyledRelicImg = styled.img<{ $inactive: boolean }>`
  height: 100%;
  object-fit: contain;
  ${(props) => props.$inactive && INACTIVE_LOOK}
`;

const StyledCloseButton = styled.button`
  position: absolute;
  right: 0;
  top: 0;
  transform: translate(50%, -50%);
  width: 1rem;
  height: 1rem;
  background: var(--black-gray);
  color: white;
  cursor: pointer;
  display: flex;
  justify-content: center;
  align-items: center;
  border-radius: 50%;
  font-size: 0.6rem;
  &:hover {
    background: var(--ak-red);
  }
`;

const StyledLayerWrapper = styled.div`
  position: absolute;
  right: 0;
  bottom: 0;
  height: 1rem;
  padding: 0 0.125rem;
  display: flex;
  justify-content: flex-end;
  align-items: center;
  font-size: 0.75rem;
  line-height: 1rem;
  background: var(--black-gray);
  & > input {
    width: 1.5rem;
    height: 100%;
    text-align: right;
  }
  & > input:only-child {
    text-align: center;
  }
  & > input:focus-visible {
    outline: none;
  }
`;

export default function RelicItem({
  relicWrapper: relicWrapper,
  editable = false,
}: {
  relicWrapper: RelicWrapper;
  editable?: boolean;
}) {
  const { updateRelic, setRelicLayer, toggleRelicSelection } = useDamageCalculatorStore();

  const layer = useDraftText(relicWrapper.layer, (text) => setRelicLayer(relicWrapper.id, text));

  const relicData = useDamageCalculatorStore((state) => state.relicDataMap[state.rogueInput.topic][relicWrapper.id]);
  const relic = { ...relicData, ...relicWrapper };
  const layerCap = shownLayerCap(relic);
  const inactive = isInactiveAtOperatorHp(relic, useSelectedRelics());

  return (
    <Tooltip
      delay={500}
      closeDelay={150}
      content={
        <div>
          <div>{relicWrapper.usage || "无"}</div>
          {getRelicNotes(relic).map((note) => (
            <Uncounted key={note}>{note}</Uncounted>
          ))}
          <RelicConditionCheckbox relic={relic} />
        </div>
      }
    >
      <StyledRelicItem
        onClick={() => updateRelic(relicWrapper.id, "userActive", !relicWrapper.userActive)}
        $userActive={relicWrapper.userActive}
        $editable={editable}
      >
        <StyledInner>
          <StyledRelicImg
            $inactive={inactive}
            draggable={false}
            src={assetsHost + `roguelike_topic_itempic/${relicAlterToBasic(relicWrapper.id)}.png`}
            alt={relicWrapper.name}
          />
        </StyledInner>

        {editable && (
          <StyledCloseButton
            onClick={(evt) => {
              evt.stopPropagation();
              toggleRelicSelection(relicWrapper.id);
            }}
            tabIndex={-1}
          >
            <span>X</span>
          </StyledCloseButton>
        )}
        {relicWrapper.hasLayer && (
          <StyledLayerWrapper>
            <input
              type="text"
              aria-label={`${relicWrapper.name}：${layerLabel(relic)}`}
              title={manualRangeText(relicLayerLimit(relic))}
              value={layer.text}
              onChange={(evt) => layer.setText(evt.target.value)}
              onClick={(evt) => evt.stopPropagation()}
              onKeyDown={(evt) => evt.key === "Enter" && evt.currentTarget.blur()}
              onBlur={layer.commit}
            />
            {layerCap !== undefined && <span>/{layerCap}</span>}
          </StyledLayerWrapper>
        )}
        <RelicConditionCheckbox relic={relic} corner />
      </StyledRelicItem>
    </Tooltip>
  );
}
