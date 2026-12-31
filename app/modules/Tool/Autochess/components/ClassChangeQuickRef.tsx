import type { AutochessBond, AutochessTransfer } from "~/types/autochess";
import { bondIcon, transferIcon } from "../utils/icons";
import { StyledTitle } from "~/modules/Tool/components/Shared";

/**
 * 转职速查：道具 → 盟约 的映射关系（变形同构体装备转职规则）
 */
const ITEM_BOND_MAPPING: { itemName: string; bondName: string }[] = [
  { itemName: "炎国短刀", bondName: "炎" },
  { itemName: "维式重锤", bondName: "维多利亚" },
  { itemName: "阿戈尔重刃", bondName: "阿戈尔" },
  { itemName: "坚守盾牌", bondName: "坚守" },
  { itemName: "萨尔贡浓茶", bondName: "萨尔贡" },
  { itemName: "不屈弹射器", bondName: "不屈" },
  { itemName: "拉特兰桥夹", bondName: "拉特兰" },
  { itemName: "谢拉格不融冰", bondName: "谢拉格" },
  { itemName: "精准狙击镜", bondName: "精准" },
  { itemName: "突袭手雷", bondName: "突袭" },
  { itemName: "迅捷作战粮", bondName: "迅捷" },
  { itemName: "卡西米尔竞技旗", bondName: "卡西米尔" },
  { itemName: "叙拉古正装", bondName: "叙拉古" },
  { itemName: "口袋法阵", bondName: "奥术" },
];

export default function ClassChangeQuickRef({
  bonds,
  transfers,
}: {
  bonds: AutochessBond[];
  transfers?: AutochessTransfer[];
}) {
  const rows =
    transfers ??
    ITEM_BOND_MAPPING.flatMap(({ itemName, bondName }) => {
      const bond = bonds.find((b) => b.name === bondName);
      return bond ? [{ bondId: bond.bondId, itemNames: [itemName] }] : [];
    });
  return (
    <section className="mb-8">
      <StyledTitle>转职速查</StyledTitle>
      <p className="text-sm text-light-gray mb-4">
        变形同构体搭配下列装备时，携带者获得对应的额外盟约。
      </p>
      <div className="grid grid-cols-2 sm:grid-cols-[repeat(auto-fill,minmax(11rem,1fr))] gap-px bg-mid-gray border border-mid-gray">
        {rows.map(({ bondId, itemNames }) => {
          const bond = bonds.find((b) => b.bondId === bondId);
          const [item, ...variants] = itemNames;
          if (!bond || !item) return null;
          return (
            <div
              key={bondId}
              className="min-w-0 bg-black-gray py-3 px-1 text-center text-xs"
            >
              <div className="grid grid-cols-[1fr_auto_1fr] gap-1 items-start">
                <div>
                  <img
                    src={transferIcon(item)}
                    alt=""
                    loading="lazy"
                    className="mx-auto mb-1 size-11 object-contain"
                  />
                  {item}
                </div>
                <span className="text-light-gray text-base leading-[2.75rem]">
                  →
                </span>
                <div>
                  <img
                    src={bondIcon(bond.name)}
                    alt=""
                    loading="lazy"
                    className="mx-auto mb-1 size-11 object-contain"
                  />
                  {bond.name}
                </div>
              </div>
              {variants.length > 0 && (
                <details className="pt-1 px-2 leading-5">
                  <summary className="cursor-pointer text-ak-blue">
                    另有 {variants.length} 种形态
                  </summary>
                  {variants.map((name) => (
                    <div key={name}>{name}</div>
                  ))}
                </details>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}
