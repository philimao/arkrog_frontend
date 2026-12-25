import { StyledModeOption } from "~/modules/Tool/components/Shared";
import { useDamageCalculatorStore } from "~/stores/damageCalculatorStore";
import type { OperatorHp } from "~/types/gameData";
import { OPERATOR_HP_LABEL } from "../relics/notes";
import { bestOperatorHp, resolveOperatorHp } from "../relics/operator-hp";
import { useSelectedRelics } from "./use-selected-relics";

/** 「干员当前生命」：带了加成随干员生命变化的藏品时才出现（relics/operator-hp.ts）。选择藏品的浮层和页面底栏用的是同一个组件，状态在 store 里 */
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
  const lost = names(current === "full" ? "low" : "full");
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
    <div
      className="flex flex-wrap items-center gap-x-4 gap-y-1 px-4 py-2 text-[0.9rem]"
      style={{ background: "rgba(24, 24, 24, 0.7)" }}
    >
      <span className="font-bold">干员当前生命</span>
      {(["full", "low"] as const).map((hp) => (
        <button key={hp} type="button" aria-pressed={current === hp} onClick={() => select(hp)}>
          <StyledModeOption $active={current === hp}>{OPERATOR_HP_LABEL[hp].trim()}</StyledModeOption>
        </button>
      ))}
      <span className="text-light-gray text-[0.8rem]">
        {names("full") && names("low")
          ? `${names("full")}要满血，${names("low")}要 30% 生命，两类不能同时吃满。现在按${OPERATOR_HP_LABEL[current]}算，${lost}没有加成`
          : lost
            ? `现在按${OPERATOR_HP_LABEL[current]}算，${lost}没有加成`
            : `${names(current)}按${OPERATOR_HP_LABEL[current]}时的最大加成算`}
      </span>
    </div>
  );
}
