import { createGlobalStyle, styled } from "styled-components";
import { useDamageCalculatorStore } from "~/stores/damageCalculatorStore";
import { Badge } from "@heroui/react";
import BuffPanel from "~/modules/Tool/DamageCalculator/RelicSection/BuffPanel";
import React, { useEffect, useRef, useState, useCallback } from "react";
import {
  StyledClearRelicsButton,
  StyledRelicCount,
  StyledRelicCountInner,
} from "~/modules/Tool/DamageCalculator/RelicSection/Shared";
import { useShallow } from "zustand/react/shallow";
import OperatorHpOption from "~/modules/Tool/DamageCalculator/RelicSection/OperatorHpOption";
import RelicItem from "~/modules/Tool/DamageCalculator/RelicSection/RelicItem";
import ResetButton from "~/modules/Tool/DamageCalculator/RelicSection/ResetButton";
import { DOCK_HEIGHT } from "../layout/media";
import TopicSpecTrigger from "../TopicSpecSection/TopicSpecTrigger";

const StyledFooterPanel = styled.footer`
  width: 100vw;
  height: ${DOCK_HEIGHT}px;
  position: fixed;
  left: 0;
  bottom: 0;
  background: var(--black-gray);
  border-top: 1px solid var(--ak-blue);
  padding: 0.5rem 2rem 0.5rem 1rem;
  display: flex;
  align-items: center;
  gap: 0.5rem;
  z-index: 105;
`;

const StyledCollapseButton = styled.div`
  //width: 10rem;
  //border-top: 2px solid rgba(255, 255, 255, 0);
  //border-bottom: 2px solid rgba(255, 255, 255, 0);
  //border-left: 2px solid rgba(255, 255, 255);
`;

/** 提示条默认贴着窗口底边，会盖住底栏。它下面还有一块看不见的，用来接住悬停，不关掉的话底栏的按钮点不到 */
const ToastAboveFooter = createGlobalStyle`
  body {
    --toastify-toast-bottom: 6rem;
  }
  .Toastify__toast--stacked::before {
    pointer-events: none;
  }
`;

export default function FooterPanel() {
  const relicsContainerRef = useRef<HTMLDivElement>(null);
  /** 收起藏品库以后，焦点回到打开它的那一格 */
  const openButton = useRef<HTMLButtonElement>(null);
  const wasOpen = useRef(false);
  const { showRelics, toggleShowRelics, setSelectedIds, setTopicSpecItems } = useDamageCalculatorStore();
  const relicsState = useDamageCalculatorStore(useShallow((state) => state.relicWrapperMap[state.rogueInput.topic]));
  const selectedIds = useDamageCalculatorStore(useShallow((state) => state.rogueInput[state.rogueInput.topic].relics));

  const [showBuff, setShowBuff] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [startX, setStartX] = useState(0);
  const [scrollLeft, setScrollLeft] = useState(0);

  useEffect(() => {
    if (wasOpen.current && !showRelics) openButton.current?.focus({ preventScroll: true });
    wasOpen.current = showRelics;
  }, [showRelics]);

  const handleMouseDown = (e: React.MouseEvent<HTMLDivElement>) => {
    setIsDragging(true);
    setStartX(e.pageX - relicsContainerRef.current!.offsetLeft);
    setScrollLeft(relicsContainerRef.current!.scrollLeft);
  };

  const handleMouseMove = useCallback(
    (e: MouseEvent) => {
      if (!isDragging) return;
      e.preventDefault();
      const x = e.pageX - relicsContainerRef.current!.offsetLeft;
      const walk = (x - startX) * 2;
      relicsContainerRef.current!.scrollLeft = scrollLeft - walk;
    },
    [isDragging, startX, scrollLeft],
  );

  const handleMouseUp = useCallback(() => {
    setIsDragging(false);
  }, []);

  // 注册水平拖动事件
  useEffect(() => {
    window.addEventListener("mousemove", handleMouseMove);
    window.addEventListener("mouseup", handleMouseUp);
    return () => {
      window.removeEventListener("mousemove", handleMouseMove);
      window.removeEventListener("mouseup", handleMouseUp);
    };
  }, [handleMouseMove, handleMouseUp, showRelics]);

  return (
    <StyledFooterPanel>
      <ToastAboveFooter />
      {showRelics ? (
        <>
          <StyledCollapseButton>
            <StyledRelicCount onClick={toggleShowRelics}>
              <StyledRelicCountInner>
                <div className="text-lg">↓</div>
                <div>收起</div>
              </StyledRelicCountInner>
            </StyledRelicCount>
          </StyledCollapseButton>
          <div className="flex-auto" />
        </>
      ) : (
        <>
          {/* 「干员当前生命」：贴在底栏上沿，不挤占藏品图标的位置；没带相关藏品时它自己不显示 */}
          <div className="absolute left-0 bottom-full max-w-full bg-black-gray">
            <OperatorHpOption />
          </div>
          <StyledRelicCount ref={openButton} aria-haspopup="dialog" onClick={toggleShowRelics}>
            <Badge
              content="未选择"
              isInvisible={selectedIds.length > 0}
              classNames={{
                badge: "border-none bg-ak-dark-red text-[0.75rem] px-3 font-bold top-[-5%] right-[-50%]",
              }}
            >
              <StyledRelicCountInner>
                <div className="yyj-gsf text-lg">{selectedIds.length}</div>
                <div>藏品</div>
              </StyledRelicCountInner>
            </Badge>
          </StyledRelicCount>
          {/* 底部藏品列表 */}
          <div className="flex min-w-0 flex-1 h-full overflow-hidden">
            {/* 底部藏品列表 - 滚动区域 */}
            <div
              ref={relicsContainerRef}
              className="flex items-center gap-2 w-full h-full px-2 overflow-auto flex-nowrap scrollbar-hide cursor-grab active:cursor-grabbing select-none"
              onMouseDown={handleMouseDown}
            >
              {selectedIds
                .map((id) => relicsState[id])
                .filter((i) => i)
                .map((relicWrapper) => (
                  <RelicItem key={relicWrapper.id} relicWrapper={relicWrapper} />
                ))}
            </div>
          </div>
        </>
      )}
      <TopicSpecTrigger />
      <BuffPanel show={showBuff} setShow={setShowBuff} />
      {/* 上下叠着放，手机上不用再占宽度 */}
      <div className="flex flex-col gap-1">
        <StyledClearRelicsButton
          className="!h-[1.875rem]"
          onClick={() => {
            setSelectedIds([]);
            setTopicSpecItems(() => []);
          }}
        >
          清空
        </StyledClearRelicsButton>
        <ResetButton />
      </div>
    </StyledFooterPanel>
  );
}
