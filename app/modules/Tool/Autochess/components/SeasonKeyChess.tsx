import OperatorAvatar from "~/components/Character/Operator/OperatorAvatar";
import { StyledTitle } from "~/modules/Tool/components/Shared";
import type { AutochessBond, AutochessOperator } from "~/types/autochess";
import { getBondCandidates } from "../utils/autochess";

export default function SeasonKeyChess({
  bonds,
  operatorsByBond,
  picked,
  banned,
  onPick,
}: {
  bonds: AutochessBond[];
  operatorsByBond: Record<string, AutochessOperator[]>;
  picked: AutochessOperator[];
  banned: string[];
  onPick: (id: string) => void;
}) {
  const rows = getBondCandidates(bonds, operatorsByBond, picked, banned);
  return (
    <section className="mb-8">
      <StyledTitle>关键干员</StyledTitle>
      <p className="mb-3 text-sm text-light-gray">
        {picked.length === 0
          ? "将干员加入 Pick 池，查看还差一人即可激活的盟约。"
          : "按 Pick 池人数计算，已排除 Ban 池干员，不计转职和精锐。点击干员可直接加入 Pick 池。"}
      </p>
      {picked.length > 0 && !rows.length && (
        <p className="bg-black-gray p-3 text-sm">当前没有还差一人的盟约。</p>
      )}
      <div className="space-y-2">
        {rows.map(({ bond, count, candidates, reason }) => (
          <div key={bond.bondId} className="bg-black-gray p-3">
            <h4 className="font-bold">
              {bond.name}{" "}
              <span className="ml-1 text-ak-blue">
                {count}/{bond.activeCount}
              </span>
            </h4>
            {reason ? (
              <p className="mt-2 text-sm text-light-gray">{reason}</p>
            ) : (
              <div className="mt-2 grid grid-cols-[repeat(auto-fill,minmax(8.5rem,1fr))] gap-2">
                {candidates.map((op) => (
                  <button
                    key={op.chessId}
                    type="button"
                    className="flex min-w-0 items-center gap-2 border border-mid-gray p-1 text-sm hover:border-ak-blue"
                    onClick={() => onPick(op.chessId)}
                  >
                    <OperatorAvatar
                      name={op.name}
                      className="size-9 shrink-0"
                      loading="lazy"
                    />
                    <span className="truncate">{op.name}</span>
                    <span className="ml-auto text-ak-blue" aria-hidden>
                      ＋
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>
        ))}
      </div>
    </section>
  );
}
