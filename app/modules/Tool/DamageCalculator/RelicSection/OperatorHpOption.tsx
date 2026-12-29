import { Fragment } from "react";
import { styled } from "styled-components";
import { focusRing } from "~/components/ui/focus-ring";
import { useDamageCalculatorStore } from "~/stores/damageCalculatorStore";
import type { OperatorHp } from "~/types/gameData";
import { bestOperatorHp, resolveOperatorHp } from "../relics/operator-hp";
import { useSelectedRelics } from "./use-selected-relics";

const StyledOption = styled.div`
  padding: 6px 12px;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 4px 10px;
  background: #212121;
  font-size: 13px;
  color: var(--light-gray);
  & > small {
    font-size: 12px;
  }
`;
const StyledChoice = styled.button`
  min-width: 64px;
  height: 30px;
  padding: 0 14px;
  font-weight: 700;
  background: var(--black-gray);
  &[aria-pressed="true"] {
    background: var(--ak-blue);
    color: black;
  }
  ${focusRing()}
`;

/**
 * 「干员当前生命」：带了加成随干员生命变化的藏品时才出现（relics/operator-hp.ts）。选择藏品的浮层和页面底栏用的是同一个组件，状态在 store 里。
 * 选项后面跟着这时吃得到加成的藏品；带着的没有吃这一头的，就只有选项，照样能选
 */
export default function OperatorHpOption() {
  const updateRelics = useDamageCalculatorStore((state) => state.updateRelics);
  const relicData = useDamageCalculatorStore((state) => state.relicDataMap[state.rogueInput.topic]);
  const involved = useSelectedRelics().filter((relic) => bestOperatorHp(relic));
  if (involved.length === 0) return null;

  const current = resolveOperatorHp(involved);
  const names = (hp: OperatorHp) =>
    involved
      .filter((relic) => bestOperatorHp(relic) === hp)
      .map((relic) => relic.name)
      .join("、");
  // 同一主题里这几件存同一个值，之后再带上另一件也照这个算
  const select = (hp: OperatorHp) =>
    updateRelics(
      Object.values(relicData)
        .filter((relic) => bestOperatorHp(relic))
        .map((relic) => relic.id),
      "hpState",
      hp,
    );

  return (
    <StyledOption role="group" aria-label="干员当前生命">
      干员当前生命
      {(["full", "low"] as const).map((hp) => (
        <Fragment key={hp}>
          <StyledChoice type="button" aria-pressed={current === hp} onClick={() => select(hp)}>
            {hp === "full" ? "满血" : "30%"}
          </StyledChoice>
          {names(hp) && <small style={{ opacity: current === hp ? 1 : 0.5 }}>{names(hp)}</small>}
        </Fragment>
      ))}
    </StyledOption>
  );
}
