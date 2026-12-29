import { styled } from "styled-components";
import { useEffect, useMemo, useRef, type ReactNode } from "react";
import { focusRing } from "~/components/ui/focus-ring";
import { Tag } from "~/components/ui/Tag";
import { StyledTitle } from "~/modules/Tool/components/Shared";
import { useDamageCalculatorStore } from "~/stores/damageCalculatorStore";
import Rogue5Selector from "./components/Rogue5Selector";
import Rogue4Selector from "./components/Rogue4Selector";
import Rogue6Selector from "./components/Rogue6Selector";
import GenericTopicSelector from "./components/GenericTopicSelector";
import { COMPACT, useCompact, DOCK_HEIGHT } from "../layout/media";
import { getTopicConfig } from "../topics";
import type { BlackboardData, RelicBuff } from "~/types/gameData";

/** 主题特殊效果，模拟藏品relicWrapper结构 */
export interface ITopicSpecItem {
  id: string;
  name: string;
  description: string;
  userActive: boolean;
  buffs: RelicBuff[];
  layer: number;
  url: string;
  invert: number;
  rows: number;
  disabled?: boolean;
  usage?: string;
  hasLayer?: boolean;
  /** 勾选项：条件成不成立。用户没动过时不带（`relics/conditions.ts`） */
  conditionOn?: boolean;
  /** 说明里有、但没有算进去的几样，悬停提示里接在「未计入」标签后面 */
  uncounted?: string;
}

export interface ITopicSpecConfig {
  id: string;
  name: string;
  functionDesc: (blackboard: BlackboardData[]) => string;
  values: RelicBuff[][];
  disabled?: boolean;
}

const StyledTopicSpecSelector = styled.div<{ $active: boolean }>`
  display: ${(props) => (props.$active ? "block" : "none")};
  position: fixed;
  width: 100vw;
  height: calc(100vh - ${DOCK_HEIGHT}px);
  left: 0;
  top: 0;
  z-index: 101;
  overflow-x: hidden;
  overflow-y: auto;
  background: rgba(68, 68, 68, 0.85);
  backdrop-filter: blur(10px);
  ${COMPACT} {
    height: 100dvh;
    background: #343434;
    overflow-y: auto;
    overscroll-behavior: contain;
  }
`;

const StyledBackButton = styled.button`
  position: fixed;
  top: 2rem;
  right: 0;
  background: var(--black-gray);
  font-size: 1rem;
  padding: 0.5rem 2rem;
  ${COMPACT} {
    position: sticky;
    top: 6px;
    z-index: 10;
    display: block;
    margin: 6px 8px 0 auto;
    padding: 0 12px;
    height: 38px;
    font-size: 13px;
    font-weight: bold;
  }
`;

const StyledTopicSpecSelectorInner = styled.div`
  padding: 5rem 8rem 1rem 8rem;
  ${COMPACT} {
    padding: 0 9px calc(20px + env(safe-area-inset-bottom));
    gap: 10px;
  }
  display: flex;
  flex-direction: column;
  gap: 1rem;
`;

export const StyledGridContainer = styled.div<{ $cols?: number }>`
  display: grid;
  grid-template-columns: repeat(${(props) => props.$cols || 3}, 1fr);
  gap: 0.5rem;
  ${COMPACT} {
    grid-template-columns: repeat(6, minmax(0, 1fr));
    gap: 7px;
  }
`;

interface ItemProps {
  $selected: boolean;
  $text?: string;
  $disabled?: boolean;
}

export const StyledGridItem = styled.div.attrs<ItemProps>((props) => ({
  role: "button",
  "aria-pressed": props.$selected,
  "aria-disabled": !!props.$disabled,
  tabIndex: props.$disabled ? -1 : 0,
  onKeyDown: (event) => {
    if (props.$disabled || event.target !== event.currentTarget || !["Enter", " "].includes(event.key)) return;
    event.preventDefault();
    if (!event.repeat) event.currentTarget.click();
  },
}))`
  ${focusRing("0px")}
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
  padding: 3%;
  ${COMPACT} {
    grid-column: span ${(p) => (!p.$text ? 2 : p.$text.length > 42 ? 6 : 3)};
    min-height: 48px;
    padding: 9px;
    font-size: 14px;
    overflow-wrap: anywhere;
    & label {
      min-height: 34px;
      align-items: center;
    }
    & input[type="checkbox"] {
      width: 20px;
      height: 20px;
    }
  }
  cursor: pointer;
  background: ${(props) => (props.$selected ? "black" : "rgba(24, 24, 24, 0.70)")};
  border: 1px solid ${(props) => (props.$selected ? "var(--ak-blue)" : "transparent")};
  box-shadow: ${(props) => (props.$selected ? "0 0 4px 0 var(--ak-blue)" : "none")};
  pointer-events: ${(props) => (props.$disabled ? "none" : "auto")};
  opacity: ${(props) => (props.$disabled ? 0.5 : 1)};
`;

export const StyledGridItemInner = styled.div`
  height: 100%;
  display: flex;
  gap: 0.5rem;
  position: relative;
  ${COMPACT} {
    flex-direction: column;
    justify-content: center;
    & .text-tiny {
      font-size: 12px;
      line-height: 18px;
    }
  }
`;

export const StyledGridItemTitle = styled.div`
  display: flex;
  align-items: flex-end;
  ${COMPACT} {
    flex-wrap: wrap;
    align-items: center;
    font-weight: bold;
  }
  & > span:first-child {
    margin-right: 0.5rem;
  }
`;

export const StyledGridItemIcon = styled.div<{ $invert?: number }>`
  width: 4rem;
  ${COMPACT} {
    width: 40px;
    height: 40px;
    align-self: center;
  }
  flex-shrink: 0;
  filter: invert(${(props) => props.$invert || 0});
  & > img {
    width: 100%;
    height: 100%;
    object-fit: contain;
  }
`;

/** 分组标题，后面可以跟一个小标签：从哪个难度起才有、选了几个 */
export function GroupTitle({ children, tag }: { children: ReactNode; tag?: string }) {
  return (
    <StyledTitle>
      {children}
      {tag && <Tag>{tag}</Tag>}
    </StyledTitle>
  );
}

export default function TopicSpecSelector() {
  const compact = useCompact();
  const { rogueInput, showTopicSpec, toggleShowTopicSpec } = useDamageCalculatorStore();

  const back = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!showTopicSpec) return;
    const trigger = document.activeElement;
    back.current?.focus({ preventScroll: true });
    return () => {
      if (trigger instanceof HTMLElement && trigger.isConnected) trigger.focus({ preventScroll: true });
    };
  }, [showTopicSpec]);

  const Selector = useMemo(() => {
    switch (rogueInput.topic) {
      case "rogue_4":
        return <Rogue4Selector />;
      case "rogue_5":
        return <Rogue5Selector />;
      case "rogue_6":
        return <Rogue6Selector />;
      default:
        // 其余主题：配置里写了 mechanics 的用通用面板
        return getTopicConfig(rogueInput.topic)?.mechanics ? <GenericTopicSelector /> : null;
    }
  }, [rogueInput.topic]);

  return (
    <StyledTopicSpecSelector
      key={rogueInput.topic}
      $active={showTopicSpec}
      role="dialog"
      aria-hidden={!showTopicSpec}
      aria-label="主题机制"
      onKeyDown={(event) => {
        if (event.key === "Escape" && !event.defaultPrevented) toggleShowTopicSpec();
      }}
    >
      <StyledBackButton type="button" ref={back} onClick={toggleShowTopicSpec}>
        {compact ? "返回配置" : "返回"}
      </StyledBackButton>
      <StyledTopicSpecSelectorInner>{Selector}</StyledTopicSpecSelectorInner>
    </StyledTopicSpecSelector>
  );
}
