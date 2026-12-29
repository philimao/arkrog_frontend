import { COMPACT } from "../layout/media";
import RelicItem from "./RelicItem";
import { noteRelicUse } from "./relic-use";
import { memo } from "react";
import { styled } from "styled-components";
import { focusRing } from "~/components/ui/focus-ring";
import { Stepper } from "~/components/ui/Stepper";
import { useDamageCalculatorStore } from "~/stores/damageCalculatorStore";
import type { RelicDataExt, RelicWrapper } from "~/types/gameData";
import { assetsHost } from "~/utils/tools";
import { getRelicCondition } from "../relics/conditions";
import { layerLabel, relicLayerLimit, shownLayerCap } from "../relics/layer-limit";
import { RELIC_STATE_LABEL, type RelicStatus } from "../relics/status";
import { relicAlterToBasic } from "../utils";
import RelicConditionCheckbox from "./RelicConditionCheckbox";
import { INACTIVE_LOOK } from "./Shared";

const StyledCard = styled.div<{ $selected: boolean; $disabled: boolean }>`
  min-width: 0;
  display: flex;
  flex-direction: column;
  background: ${({ $selected }) => ($selected ? "#111e22" : "var(--dark-gray)")};
  box-shadow: ${({ $selected }) => ($selected ? "inset 0 0 0 1px var(--ak-blue)" : "none")};
  opacity: ${({ $disabled }) => ($disabled ? 0.45 : 1)};
  &:hover {
    ${({ $selected, $disabled }) => !$selected && !$disabled && "box-shadow: inset 0 0 0 1px var(--mid-gray);"}
  }
  /* 一次有两百多张，画面外的先不排版 */
  content-visibility: auto;
  contain-intrinsic-size: auto 90px;
`;
const StyledPick = styled.button<{ $inactive: boolean }>`
  flex: 1;
  padding: 9px 11px;
  display: grid;
  grid-template-columns: 46px minmax(0, 1fr) auto;
  grid-template-rows: auto 1fr;
  gap: 2px 10px;
  align-items: start;
  text-align: left;
  &:disabled {
    cursor: not-allowed;
  }
  ${focusRing()}
  & > div:first-child, & > img {
    grid-row: 1 / 3;
    width: 46px;
    height: 46px;
    object-fit: contain;
  }
  & > img,
  & > span {
    ${({ $inactive }) => $inactive && INACTIVE_LOOK}
  }
  & > b {
    font-size: 14px;
    line-height: 20px;
  }
  & > span {
    grid-column: 2 / -1;
    font-size: 12px;
    line-height: 18px;
    color: var(--light-gray);
  }
`;
const StyledState = styled.em<{ $state: RelicStatus["state"] }>`
  font-size: 12px;
  font-style: normal;
  line-height: 20px;
  white-space: nowrap;
  color: ${({ $state }) => ($state === "partial" ? "#ffb855" : "#a4aaae")};
`;
const StyledControls = styled.div`
  padding: 0 11px 9px 67px;
  ${COMPACT} {
    padding-left: 12px;
    & label {
      align-items: center;
      min-height: 34px;
      gap: 8px;
    }
    & label input {
      width: 20px;
      height: 20px;
    }
    & button {
      min-width: 34px;
      min-height: 34px;
    }
  }
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 4px 6px;
  font-size: 12px;
  color: var(--light-gray);
`;

const DensePick = styled.button`
  position: relative;
  width: 100%;
  height: 100%;
  padding: 5px 3px;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 3px;
  font-size: 11px;
  line-height: 16px;
  overflow-wrap: anywhere;
  img {
    width: 42px;
    height: 42px;
    object-fit: contain;
  }
  em {
    position: absolute;
    top: 1px;
    right: 1px;
    padding: 0 3px;
    background: var(--black-gray);
    font-size: 10px;
    line-height: 16px;
  }
  small {
    position: absolute;
    left: 2px;
    top: 30px;
    padding: 0 4px;
    background: var(--black-gray);
    font-size: 11px;
  }
  &:disabled {
    cursor: not-allowed;
  }
  ${focusRing("0px")}
`;

interface Props {
  relic: RelicDataExt & RelicWrapper;
  selected: boolean;
  status?: RelicStatus;
  /** 按「干员当前生命」现在没有加成 */
  inactive: boolean;
  mode?: "direct" | "selected" | "dense" | "preview";
  onInspect?: (id: string) => void;
}

/** 藏品库里的一张卡片：点图和字是选上、取消；层数、触发条件在下面单独改 */
export const RelicCard = memo(function RelicCard({ relic, selected, status, inactive, mode, onInspect }: Props) {
  const toggle = useDamageCalculatorStore((state) => state.toggleRelicSelection);
  const setRelicLayer = useDamageCalculatorStore((state) => state.setRelicLayer);
  const { id, name, usage, disabled, hasLayer, layer } = relic;
  const label = layerLabel(relic);
  const inList = mode === "selected";
  const pick = () => {
    toggle(id);
    if (mode === "direct" && !selected) noteRelicUse([], [id]);
  };
  const icon = (
    <img
      src={`${assetsHost}roguelike_topic_itempic/${relicAlterToBasic(id)}.png`}
      alt=""
      loading="lazy"
      decoding="async"
      referrerPolicy="no-referrer"
      crossOrigin="anonymous"
    />
  );
  if (mode === "dense") {
    const inspect = () => onInspect?.(id);
    return (
      <StyledCard $selected={selected} $disabled={disabled} onPointerEnter={(event) => event.pointerType === "mouse" && inspect()}>
        <DensePick
          type="button"
          title={usage}
          disabled={disabled}
          aria-pressed={selected}
          onFocus={inspect}
          onClick={() => {
            inspect();
            pick();
          }}
        >
          {icon}
          <b>{name}</b>
          {hasLayer && <small>{layer}</small>}
          {status && <StyledState $state={status.state}>{RELIC_STATE_LABEL[status.state]}</StyledState>}
        </DensePick>
      </StyledCard>
    );
  }
  const preview = mode === "preview";
  return (
    <StyledCard $selected={selected && !preview} $disabled={disabled}>
      <StyledPick
        as={inList || preview ? "div" : "button"}
        {...(inList || preview ? {} : { type: "button" as const, "aria-pressed": selected, disabled, onClick: pick })}
        title={disabled ? "和伤害无关，或者还没有计算" : undefined}
        $inactive={inactive}
      >
        {inList ? <RelicItem relicWrapper={relic} simple /> : icon}
        <b>{name}</b>
        {status && (
          <StyledState $state={status.state} title={status.reasons.join("；") || undefined}>
            {RELIC_STATE_LABEL[status.state]}
          </StyledState>
        )}
        <span>
          {usage}
          {status?.state === "partial" && status.reasons.length > 0 && (
            <>
              <br />
              <StyledState $state="partial">没有算：{status.reasons.join("；")}</StyledState>
            </>
          )}
        </span>
      </StyledPick>
      {(inList || (!disabled && (hasLayer || getRelicCondition(relic)))) && (
        <StyledControls>
          <RelicConditionCheckbox relic={relic} />
          {hasLayer && (
            <>
              {label}
              <Stepper
                label={`${name}：${label}`}
                value={layer}
                {...relicLayerLimit(relic)}
                showMax={shownLayerCap(relic) !== undefined}
                onChange={(next) => setRelicLayer(id, String(next))}
              />
            </>
          )}
          {inList && (
            <button type="button" className="ml-auto px-2 text-white" aria-label={`移除${name}`} onClick={pick}>
              移除
            </button>
          )}
        </StyledControls>
      )}
    </StyledCard>
  );
});
