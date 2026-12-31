import type { AutochessBand } from "~/types/autochess";
import { parseAutochessDesc } from "../utils/autochess";
import { getPath, imageHost } from "~/utils/tools";
import { StyledTitle } from "../../components/Shared";

export default function BandTable({ bands }: { bands: AutochessBand[] }) {
  return (
    <section className="mb-8">
      <StyledTitle>策略一览</StyledTitle>
      <div className="border border-mid-gray bg-black-gray-70">
        <div className="max-h-[80vh] overflow-auto">
          <table className="w-full table-auto max-md:block">
            <thead className="sticky top-0 z-10 bg-black-gray max-md:sr-only">
              <tr className="text-left border-b border-mid-gray">
                <th className="p-3 whitespace-nowrap">图片</th>
                <th className="p-3 whitespace-nowrap">发起人</th>
                <th className="p-3 whitespace-nowrap">策略名称</th>
                <th className="p-3 whitespace-nowrap">策略血量</th>
                <th className="p-3 whitespace-nowrap">策略描述</th>
              </tr>
            </thead>
            <tbody className="max-md:block">
              {bands.map((band) => (
                <tr
                  key={band.bandId}
                  className="border-b border-mid-gray max-md:flex max-md:flex-wrap max-md:items-center max-md:gap-x-3 max-md:gap-y-1 max-md:p-3"
                >
                  <td className="md:p-3">
                    <img
                      src={
                        imageHost +
                        getPath(
                          `卫戍协议：盟约_策略发起人_${band.bandName}.png`,
                        )
                      }
                      alt=""
                      loading="lazy"
                      className="size-9 object-contain md:size-10"
                      onError={(evt) => {
                        (evt.target as HTMLImageElement).onerror = null;
                        (evt.target as HTMLImageElement).src =
                          "/images/logo/logo.png";
                      }}
                    />
                  </td>
                  <td className="md:p-3 max-md:font-bold">{band.bandName}</td>
                  <td className="md:p-3 max-md:text-ak-blue">
                    {band.strategy}
                  </td>
                  <td className="md:p-3 max-md:ml-auto max-md:text-sm">
                    <span className="md:hidden">生命 </span>
                    {band.totalHp}
                  </td>
                  <td className="text-sm leading-relaxed whitespace-pre-line max-md:basis-full md:min-w-72 md:p-3">
                    {parseAutochessDesc(
                      band.bandDesc.replace(/^(?:\\n|\s)+/, ""),
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </section>
  );
}
