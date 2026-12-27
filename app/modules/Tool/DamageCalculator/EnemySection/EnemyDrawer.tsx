import { useEffect, useRef } from "react";
import { styled } from "styled-components";
import { Drawer } from "~/components/ui/Drawer";
import { useDamageCalculatorStore } from "~/stores/damageCalculatorStore";
import EnemyAbilities from "./EnemyAbilities";
import EnemyGrid, { ParasiticHint } from "./EnemyGrid";
import EnemyPanel, { EnemyTags } from "./EnemyPanel";

const StyledHint = styled.div`
  padding: 0.5rem 1rem 0;
  background: var(--black-gray-70);
  font-size: 0.75rem;
  font-weight: bold;
  &:empty {
    display: none;
  }
`;

/** 从上到下：名称、面板、机制、当前关卡的敌人。换敌人和在「敌人」区块里换是同一个动作 */
export default function EnemyDrawer({ open, onClose }: { open: boolean; onClose: () => void }) {
  const enemyBase = useDamageCalculatorStore((state) => state.enemyBase);
  const enemyData = useDamageCalculatorStore((state) => state.enemyData);

  // 换了敌人从头看起：上一个敌人的机制长，可能已经滚下去了
  const top = useRef<HTMLDivElement>(null);
  useEffect(() => {
    // 不能写成一行直接返回：新版浏览器的 scrollIntoView 返回 Promise，React 会把它当清理函数去调，页面就崩了
    top.current?.scrollIntoView({ block: "nearest" });
  }, [enemyBase.id]);

  return (
    <Drawer
      open={open}
      onClose={onClose}
      title={
        <>
          {enemyBase.name}
          <EnemyTags />
        </>
      }
      footer={
        <>
          <StyledHint>
            <ParasiticHint />
          </StyledHint>
          <EnemyGrid />
        </>
      }
    >
      <div ref={top}>
        <EnemyPanel />
      </div>
      <EnemyAbilities abilities={enemyData?.abilityList} />
    </Drawer>
  );
}
