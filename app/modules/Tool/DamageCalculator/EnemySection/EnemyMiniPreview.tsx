import { useState } from "react";
import { styled } from "styled-components";
import { EditIcon } from "~/components/Icons";
import { IconButton } from "~/components/ui/IconButton";
import { useDamageCalculatorStore } from "~/stores/damageCalculatorStore";
import EnemyDrawer from "./EnemyDrawer";
import EnemyPanel, { EnemyTags } from "./EnemyPanel";

const StyledEnemyHeader = styled.div`
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 0.5rem;
  background: rgba(24, 24, 24, 0.7);
  padding: 1rem 1rem 0 1rem;
`;

const StyledName = styled.div`
  font-size: 1.2rem;
  font-weight: bold;
`;

/** 伤害结果旁边的敌人小卡。「编辑」打开抽屉，不用回到「敌人」区块就能换 */
export default function EnemyMiniPreview() {
  const enemyBase = useDamageCalculatorStore((state) => state.enemyBase);
  const [open, setOpen] = useState(false);

  return (
    <div className="flex flex-col">
      <StyledEnemyHeader>
        <StyledName>{enemyBase.name}</StyledName>
        <div className="flex items-center gap-2">
          <EnemyTags />
          <IconButton icon={<EditIcon aria-hidden width="1rem" height="1rem" />} label="编辑敌人" onPress={() => setOpen(true)} />
        </div>
      </StyledEnemyHeader>
      <EnemyPanel />
      <EnemyDrawer open={open} onClose={() => setOpen(false)} />
    </div>
  );
}
