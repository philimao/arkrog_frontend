import { styled } from "styled-components";
import EnemyAvatar from "~/components/Character/Enemy/EnemyAvatar";
import { focusRing } from "~/components/ui/focus-ring";
import { useDamageCalculatorStore } from "~/stores/damageCalculatorStore";
import type { EnemyData } from "~/types/gameData";

const StyledGrid = styled.div`
  display: grid;
  grid-template-columns: repeat(auto-fill, 4rem);
  gap: 0.5rem;
  align-content: start;
  align-items: start;
  justify-content: center;
  padding: 0.5rem;
  background: var(--black-gray-70);
  user-select: none;
`;

const StyledEnemy = styled.button`
  width: 4rem;
  cursor: pointer;
  &[aria-pressed="true"] {
    box-shadow: 0 0 10px 2px #fff;
  }
  ${focusRing("2px")}
`;

const ignoreEnemyNames = [
  "温迪戈大盾",
  "年代印痕",
  "昔日道标",
  "仅剩的创意",
  "受符",
];
const ignoreEnemyIds = [
  "enemy_1324_wdsdw", //萨卡兹悖谬裂变学徒（虚像）
];

/** 被恐卡兹寄生：头像上有小红点，死后会生成恐卡兹 */
const isParasitized = (enemy: EnemyData) =>
  !!enemy.talentBlackboard?.some(
    ({ key, valueStr }) => key === "parasitic" && valueStr === "true",
  );

/** 小红点是什么意思。这一关没有被寄生的敌人时不显示 */
export function ParasiticHint() {
  const levelData = useDamageCalculatorStore((state) => state.levelData);
  if (!levelData?.enemies.some(isParasitized)) return null;
  return <span className="text-ak-red">● 死后生成恐卡兹</span>;
}

/** 当前关卡的敌人，点一个就换成它。「敌人」区块和敌人抽屉用的是同一个 */
export default function EnemyGrid({ className }: { className?: string }) {
  const levelData = useDamageCalculatorStore((state) => state.levelData);
  const enemyData = useDamageCalculatorStore((state) => state.enemyData);
  const setEnemyData = useDamageCalculatorStore((state) => state.setEnemyData);

  return (
    <StyledGrid className={className}>
      {levelData?.enemies
        .filter(
          (enemy) =>
            !ignoreEnemyNames.includes(enemy.name.m_value!) &&
            !ignoreEnemyIds.includes(enemy.id),
        )
        .map((enemy) => (
          <StyledEnemy
            key={enemy.id}
            type="button"
            aria-pressed={enemy.id === enemyData?.id}
            onClick={() => setEnemyData(enemy)}
          >
            <EnemyAvatar
              name={enemy.name.m_value}
              displayName={(enemy.displayName?.m_value || enemy.name.m_value)!}
              fontSize="0.65rem"
              parasitized={isParasitized(enemy)}
            />
          </StyledEnemy>
        ))}
    </StyledGrid>
  );
}
