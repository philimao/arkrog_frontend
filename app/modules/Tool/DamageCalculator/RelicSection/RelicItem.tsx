import { COMPACT } from "../layout/media";
import { Tooltip } from "@heroui/react";
import { styled } from "styled-components";
import { focusRing } from "~/components/ui/focus-ring";
import { useDamageCalculatorStore } from "~/stores/damageCalculatorStore";
import type { RelicWrapper } from "~/types/gameData";
import { assetsHost } from "~/utils/tools";
import { manualRangeText } from "../manual-input";
import { layerLabel, relicLayerLimit } from "../relics/layer-limit";
import { isInactiveAtOperatorHp } from "../relics/operator-hp";
import { RELIC_STATE_LABEL, relicStatus } from "../relics/status";
import { useDraftText } from "../use-draft-text";
import { relicAlterToBasic } from "../utils";
import RelicConditionCheckbox from "./RelicConditionCheckbox";
import { INACTIVE_LOOK } from "./Shared";
import { useSelectedRelics } from "./use-selected-relics";

const StyledItem = styled.div<{ $editable: boolean }>`
  position: relative;
  flex: none;
  width: ${({ $editable }) => ($editable ? 40 : 48)}px;
  height: ${({ $editable }) => ($editable ? 40 : 48)}px;
  user-select: none;
  ${COMPACT} {
    margin-right: ${(p) => (p.$editable ? 38 : 0)}px;
  }
`;
/** 整格都能点：停用、恢复 */
const StyledIcon = styled.button<{ $paused: boolean; $inactive: boolean }>`
  width: 100%;
  height: 100%;
  opacity: ${({ $paused }) => ($paused ? 0.3 : 1)};
  ${focusRing("2px")}
  & > img {
    width: 100%;
    height: 100%;
    object-fit: contain;
    ${({ $inactive }) => $inactive && INACTIVE_LOOK}
  }
`;
const StyledRemove = styled.button`
  position: absolute;
  ${COMPACT} {
    && {
      left: calc(100% + 4px);
      top: 3px;
      width: 34px;
      height: 34px;
      font-size: 18px;
    }
  }
  right: -7px;
  top: -7px;
  width: 18px;
  height: 18px;
  display: flex;
  align-items: center;
  justify-content: center;
  background: #101010;
  color: #dddddd;
  font-size: 14px;
  line-height: 1;
  &:hover {
    background: var(--ak-red);
    color: white;
  }
  ${focusRing("0px")}
`;
const StyledLayer = styled.input`
  position: absolute;
  right: 0;
  bottom: 0;
  width: 26px;
  height: 16px;
  font-size: 12px;
  line-height: 16px;
  text-align: center;
  background: var(--black-gray);
  &:focus {
    outline: 1px solid var(--ak-blue);
  }
`;

/** 已选藏品的小图标，底栏和藏品库共用。`editable` 是藏品库里的，多一个移除按钮 */
export default function RelicItem({ relicWrapper, editable = false, simple = false }: { relicWrapper: RelicWrapper; editable?: boolean; simple?: boolean }) {
  const updateRelic = useDamageCalculatorStore((state) => state.updateRelic);
  const setRelicLayer = useDamageCalculatorStore((state) => state.setRelicLayer);
  const toggleRelicSelection = useDamageCalculatorStore((state) => state.toggleRelicSelection);
  const relicData = useDamageCalculatorStore((state) => state.relicDataMap[state.rogueInput.topic][relicWrapper.id]);
  const { id, name, usage, userActive, hasLayer } = relicWrapper;
  const layer = useDraftText(relicWrapper.layer, (text) => setRelicLayer(id, text));
  const relic = { ...relicData, ...relicWrapper };
  const status = relicStatus(relic);
  const inactive = isInactiveAtOperatorHp(relic, useSelectedRelics());

  return (
    <StyledItem $editable={editable}>
      <Tooltip
        delay={500}
        closeDelay={150}
        content={
          <div className="max-w-72">
            <b>{name}</b>
            <div>{usage || "无"}</div>
            {!userActive && <div>{RELIC_STATE_LABEL.paused}</div>}
            {userActive && status && <div className="text-warning-yellow">{[RELIC_STATE_LABEL[status.state], ...status.reasons].join("：")}</div>}
            <RelicConditionCheckbox relic={relic} />
          </div>
        }
      >
        <StyledIcon
          type="button"
          aria-pressed={userActive}
          aria-label={`${name}：${userActive ? "停用" : "恢复"}`}
          $paused={!userActive}
          $inactive={inactive}
          onClick={() => updateRelic(id, "userActive", !userActive)}
        >
          <img draggable={false} src={`${assetsHost}roguelike_topic_itempic/${relicAlterToBasic(id)}.png`} alt="" />
        </StyledIcon>
      </Tooltip>
      {!simple && hasLayer && (
        <StyledLayer
          type="text"
          inputMode="numeric"
          aria-label={`${name}：${layerLabel(relic)}`}
          title={manualRangeText(relicLayerLimit(relic))}
          value={layer.text}
          onChange={(evt) => layer.setText(evt.target.value)}
          onKeyDown={(evt) => evt.key === "Enter" && evt.currentTarget.blur()}
          onBlur={layer.commit}
        />
      )}
      {!simple && <RelicConditionCheckbox relic={relic} corner />}
      {editable && (
        <StyledRemove type="button" aria-label={`移除${name}`} onClick={() => toggleRelicSelection(id)}>
          ×
        </StyledRemove>
      )}
    </StyledItem>
  );
}
