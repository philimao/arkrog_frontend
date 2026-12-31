import { useMemo, useState } from "react";
import type { AutochessBond } from "~/types/autochess";
import {
  getBondActiveMethodLabel,
  parseAutochessDesc,
} from "../utils/autochess";
import { bondIcon } from "../utils/icons";
import { StyledTitle } from "~/modules/Tool/components/Shared";

type BondTableRow = AutochessBond & {
  count?: number;
  enabled?: boolean;
  active?: boolean;
};

type BondTableMode = "激活盟约" | "关联盟约" | "显示全部";

const emptyMessageByMode: Record<BondTableMode, string> = {
  激活盟约: "暂无已激活盟约",
  关联盟约: "将干员加入 Pick 池后，可查看关联盟约。",
  显示全部: "暂无盟约数据",
};

export default function BondTable({ bonds }: { bonds: BondTableRow[] }) {
  const [mode, setMode] = useState<BondTableMode>("关联盟约");
  const tableRows = useMemo(() => {
    if (mode === "显示全部") return bonds;
    if (mode === "关联盟约")
      return bonds.filter((bond) => Boolean(bond.enabled));
    return bonds.filter((bond) => Boolean(bond.active));
  }, [bonds, mode]);

  return (
    <section className="mb-8">
      <StyledTitle
        modes={["激活盟约", "关联盟约", "显示全部"]}
        activeMode={mode}
        setActiveMode={(value) => setMode(value as BondTableMode)}
      >
        盟约一览
      </StyledTitle>
      <div className="border border-mid-gray bg-black-gray-70">
        <div className="max-h-[80vh] overflow-auto">
          <table className="w-full table-auto max-md:block">
            <thead className="sticky top-0 z-10 bg-black-gray max-md:sr-only">
              <tr className="text-left border-b border-mid-gray">
                <th className="p-3 whitespace-nowrap">图片</th>
                <th className="p-3 whitespace-nowrap">盟约名称</th>
                <th className="p-3 whitespace-nowrap">激活人数</th>
                <th className="p-3 whitespace-nowrap">激活方式</th>
                <th className="p-3 whitespace-nowrap">盟约描述</th>
              </tr>
            </thead>
            <tbody className="max-md:block">
              {tableRows.length === 0 ? (
                <tr className="max-md:block">
                  <td className="p-3 text-light-gray max-md:block" colSpan={5}>
                    {emptyMessageByMode[mode]}
                  </td>
                </tr>
              ) : (
                tableRows.map((bond) => (
                  <tr
                    key={bond.bondId}
                    className="border-b border-mid-gray max-md:flex max-md:flex-wrap max-md:items-center max-md:gap-x-3 max-md:gap-y-1 max-md:p-3"
                  >
                    <td className="md:p-3">
                      <img
                        src={bondIcon(bond.name)}
                        alt={bond.name}
                        loading="lazy"
                        className="size-9 object-contain md:size-10"
                        onError={(evt) => {
                          (evt.target as HTMLImageElement).onerror = null;
                          (evt.target as HTMLImageElement).src =
                            "/images/logo/logo.png";
                        }}
                      />
                    </td>
                    <td className="md:p-3 max-md:font-bold">{bond.name}</td>
                    <td className="md:p-3 whitespace-nowrap max-md:text-ak-blue">
                      {bond.hideOperatorList
                        ? "精锐 "
                        : (bond.count ?? 0) + "/"}
                      {bond.activeCount}
                      {bond.maxActiveCount && "（仅限）"}
                    </td>
                    <td className="md:p-3 max-md:ml-auto max-md:text-sm max-md:text-light-gray">
                      {getBondActiveMethodLabel(bond)}
                    </td>
                    <td className="text-sm leading-relaxed whitespace-pre-line max-md:basis-full md:min-w-72 md:p-3">
                      {parseAutochessDesc(bond.desc)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </section>
  );
}
