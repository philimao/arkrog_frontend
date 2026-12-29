import { styled } from "styled-components";
import { SegmentedControl } from "~/components/ui/SegmentedControl";
import { Stepper } from "~/components/ui/Stepper";
import { Tag } from "~/components/ui/Tag";
import type { DCalculatorState } from "~/stores/damageCalculator/calcTypes";
import { useDamageCalculatorStore } from "~/stores/damageCalculatorStore";
import { cosHost } from "~/utils/tools";
import { FieldSelect } from "../layout/parts";

/** 在名字下面、属性上面，一行放得下几项就放几项 */
const StyledSpecs = styled.div`
  min-width: 0;
  padding: 8px 0;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px 24px;
  /* 没有要选的就不占地方 */
  &:empty {
    display: none;
  }
`;

/** 名字在左，按钮在右，放不下就换行 */
const StyledSpec = styled.div`
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 4px 12px;
  font-size: 13px;
  color: var(--light-gray);
`;

export interface EnemySpec {
  id: string;
  value: { label: string; key: string; blackboard: { bbKey: string; value: number }[] }[];
}

export interface EnemySpecConfig {
  id: string;
  name: string;
  selects: {
    /** 控件的标题，也是敌人面板的算式里标的来源。不存本地，不发给引擎 */
    label: string;
    /** 默认选第一项。减伤多少写在选项里 */
    options: { label: string; key: number; count?: number }[];
    apply: (key: string) => EnemySpec["value"][number];
    img?: string;
  }[];
}

type SpecSelect = EnemySpecConfig["selects"][number];

/** 这两个敌人一定在年代印痕里 */
const ALWAYS_IN_MARK = ["trap_760_skztzs", "enemy_2073_skzrck"];

/** 当前敌人的词条，和现在能选的几项。只剩一项的不用选，写成名字后面的标签 */
export function currentSpecs({
  rogueInput,
  enemyData,
  enemyConfig,
  enemySpec,
}: Pick<DCalculatorState, "rogueInput" | "enemyData" | "enemyConfig" | "enemySpec">): {
  select: SpecSelect;
  index: number;
  options: SpecSelect["options"];
  value: string;
}[] {
  const { topic } = rogueInput;
  // 还没选敌人（算的是木桩）
  if (!enemyData || !enemyConfig || !enemySpec) return [];
  // 年代印痕从 N14 起才有
  const hasMark = topic === "rogue_4" && enemyData.name.m_value !== "木桩" && rogueInput[topic].difficulty >= 14;

  return enemyConfig.selects.flatMap((select, index) => {
    const isMark = select.label === Rogue4SkzdwxSelect.label;
    if (isMark && !hasMark) return [];
    const options = isMark && ALWAYS_IN_MARK.includes(enemyData.id) ? select.options.filter(({ key }) => key !== 0) : select.options;
    return [{ select, index, options, value: enemySpec.value[index].key }];
  });
}

/** 不用选的词条，跟在敌人名字后面 */
export function FixedSpecTags() {
  return currentSpecs(useDamageCalculatorStore())
    .filter(({ options }) => options.length === 1)
    .map(({ select, options }) => <Tag key={select.label}>{select.options.length === 1 ? options[0].label : `${select.label} ${options[0].label}`}</Tag>);
}

/** 选项不多、加起来一行放得下的并排摆开，其余的用下拉 */
const fitsOneLine = (options: SpecSelect["options"]) => options.length <= 6 && options.map(({ label }) => label).join("").length <= 24;

/**
 * 敌人特殊词条：和站位、阶段、持有的源石锭有关的减伤和加成
 */
export default function EnemySpecSelector() {
  const state = useDamageCalculatorStore();
  return (
    <StyledSpecs>
      {currentSpecs(state)
        .filter(({ options }) => options.length > 1)
        .map(({ select, index, options, value }) => {
          const pick = (key: string) => state.updateEnemySpec(index, select.apply(key));
          // 数量和写进配置的值不一定相同，例如攻击能量存的是减伤比例。
          const counts = options.filter((option) => option.count !== undefined).sort((a, b) => a.count! - b.count!);
          if (counts.length === options.length) {
            const chosen = counts.find(({ key }) => String(key) === String(value)) ?? options[0];
            const increment = counts[1].count! - counts[0].count!;
            return (
              <StyledSpec key={select.label}>
                <span>{select.label}</span>
                <Stepper
                  label={select.label}
                  min={counts[0].count!}
                  max={counts[counts.length - 1].count!}
                  value={chosen.count!}
                  increment={increment}
                  onChange={(next) => pick(String(counts.find(({ count }) => count === next)!.key))}
                />
                <span>{increment > 1 ? `每 ${increment} 锭一档` : chosen.label}</span>
              </StyledSpec>
            );
          }
          return fitsOneLine(options) ? (
            <StyledSpec key={select.label}>
              <span>{select.label}</span>
              <SegmentedControl
                label={select.label}
                height={32}
                options={options.map(({ label, key }) => ({ value: String(key), label }))}
                value={value}
                onChange={pick}
              />
            </StyledSpec>
          ) : (
            <div key={select.label} className="w-60 max-w-full">
              <FieldSelect
                label={select.label}
                array={options}
                getKey={({ key }) => String(key)}
                getValue={({ label }) => label}
                selectedKeys={[value]}
                onChange={(evt) => pick(evt.target.value)}
              />
            </div>
          );
        })}
    </StyledSpecs>
  );
}

/** 拼一条词条。标题和算式里的来源是同一个名字，只写一处；`toBlackboard` 拿选项的值算出加成 */
const spec = (label: string, options: SpecSelect["options"], toBlackboard: (key: number) => { bbKey: string; value: number }[]): SpecSelect => ({
  label,
  options,
  apply: (key) => ({ label, key, blackboard: toBlackboard(Number(key)) }),
});

/** 物法减伤。多数词条的选项值就是减伤的比例 */
const resistance = (value: number) => [{ bbKey: "enemy_damage_resistance", value }];

const maxHpAndAtk = (maxHp: number, atk: number) => [
  { bbKey: "in_game_buff_final_mul.enemy_max_hp", value: maxHp },
  { bbKey: "in_game_buff_final_mul.enemy_atk", value: atk },
];

export const sharedConfigs: Record<string, EnemySpecConfig> = {};
[
  { id: "enemy_1220_dzoms", name: "大君之触" },
  { id: "enemy_1220_dzoms_2", name: "仁慈之触" },
  { id: "enemy_1221_dzomg", name: "大君之赐" },
  { id: "enemy_1221_dzomg_2", name: "慷慨之赐" },
].forEach(({ id, name }) => {
  sharedConfigs[id] = { id, name, selects: [spec("重生造物", [{ label: "物法减伤 90%", key: 0.9 }], resistance)] };
});

export const Rogue4SkzdwxSelect: SpecSelect = spec(
  "年代印痕",
  [
    { label: "无", key: 0 },
    { label: "减伤 50%", key: 0.5 },
  ],
  resistance,
);

/** “巢穴”“襁褓”：不在我方攻击范围里时成长，30 秒长到头，生命上限 +400%、攻击力 +80%。选项的值是长了几成 */
const growth = spec(
  "脱离视野",
  [
    { label: "0 秒", key: 0 },
    { label: "7.5 秒", key: 0.25 },
    { label: "15 秒", key: 0.5 },
    { label: "22.5 秒", key: 0.75 },
    { label: "30 秒", key: 1 },
  ],
  (ratio) => maxHpAndAtk(4 * ratio + 1, 0.8 * ratio + 1),
);

export const EnemySpecConfigs: Record<string, EnemySpecConfig> = {
  // rogue_5 岁的界园志异
  enemy_2105_dyrnge: {
    id: "enemy_2105_dyrnge",
    name: "似兽",
    selects: [
      spec(
        "起飞",
        [
          { label: "否", key: 0 },
          { label: "是", key: -1500 },
        ],
        (value) => [{ bbKey: "in_game_buff_final_add.enemy_def", value }],
      ),
    ],
  },
  enemy_2106_dyremy: {
    id: "enemy_2106_dyremy",
    name: "怪葫芦",
    selects: [
      // 每 3 个，生命上限和攻击力 +15%
      spec(
        "源石锭",
        [
          { label: "0", key: 0, count: 0 },
          { label: "3", key: 3, count: 3 },
          { label: "6", key: 6, count: 6 },
          { label: "9", key: 9, count: 9 },
          { label: "12", key: 12, count: 12 },
          { label: "15", key: 15, count: 15 },
          { label: "18", key: 18, count: 18 },
          { label: "21", key: 21, count: 21 },
          { label: "24", key: 24, count: 24 },
          { label: "27", key: 27, count: 27 },
          { label: "30 以上", key: 30, count: 30 },
        ],
        (count) => maxHpAndAtk(count * 0.05 + 1, count * 0.05 + 1),
      ),
    ],
  },
  enemy_10066_ftxjl: { id: "enemy_10066_ftxjl", name: "“巢穴”", selects: [growth] },
  enemy_10066_ftxjl_2: { id: "enemy_10066_ftxjl_2", name: "“襁褓”", selects: [growth] },
  // rogue_4 萨卡兹的无终奇语
  enemy_2081_skztxs: {
    id: "enemy_2081_skztxs",
    name: "特雷西斯，黑冠尊主",
    selects: [
      {
        ...spec(
          "与特蕾西娅的距离",
          [
            { label: "≤1.0 减伤 90%", key: 0.9 },
            { label: "≤1.5 减伤 75%", key: 0.75 },
            { label: "≤2.5 减伤 60%", key: 0.6 },
            { label: "≤3.5 减伤 50%", key: 0.5 },
            { label: ">3.5 减伤 35%", key: 0.35 },
          ],
          resistance,
        ),
        img: cosHost + "/images%2Frogue_4%2F%E7%89%B9%E9%9B%B7%E8%A5%BF%E6%96%AF-%E5%87%8F%E4%BC%A4%E7%A4%BA%E6%84%8F%E5%9B%BE.png",
      },
    ],
  },
  enemy_2098_skzftx: {
    id: "enemy_2098_skzftx",
    name: "特雷西斯，黑冠尊主",
    selects: [spec("本关固定减伤", [{ label: "物法减伤 50%", key: 0.5 }], resistance)],
  },
  enemy_2080_skzlwy: {
    id: "enemy_2080_skzlwy",
    name: "弗莱蒙特，诸思之解答",
    selects: [
      spec(
        "攻击能量",
        [
          { label: "3 颗 减伤 90%", key: 0.9, count: 3 },
          { label: "2 颗 减伤 60%", key: 0.6, count: 2 },
          { label: "1 颗 减伤 30%", key: 0.3, count: 1 },
          { label: "0 颗", key: 0, count: 0 },
        ],
        resistance,
      ),
    ],
  },
  enemy_2082_skzdd: {
    id: "enemy_2082_skzdd",
    name: "博卓卡斯替，圣卫铳骑",
    selects: [
      spec(
        "距离",
        [
          { label: "≥2.0 减伤 80%", key: 0.8 },
          { label: "<2.0", key: 0 },
        ],
        resistance,
      ),
    ],
  },
  enemy_2089_skzjkl: {
    id: "enemy_2089_skzjkl",
    name: "奎隆，摩诃萨埵权化",
    selects: [
      // 每个 20%，几个之间连乘，取两位小数
      spec(
        "尼卢火",
        [
          { label: "0 个", key: 0, count: 0 },
          { label: "1 个 减伤 20%", key: 1, count: 1 },
          { label: "2 个 减伤 36%", key: 2, count: 2 },
          { label: "3 个 减伤 49%", key: 3, count: 3 },
          { label: "4 个 减伤 59%", key: 4, count: 4 },
          { label: "5 个 减伤 67%", key: 5, count: 5 },
        ],
        (count) => resistance(Math.round((Math.round((1 - Math.pow(0.8, count)) * 10000) / 10000) * 100) / 100),
      ),
    ],
  },
  enemy_2092_skzamy: {
    id: "enemy_2092_skzamy",
    name: "“阿米娅”，炉芯终曲",
    selects: [
      spec(
        "形态",
        [
          { label: "第一 减伤 50%", key: 0.5 },
          { label: "第二", key: 0 },
        ],
        resistance,
      ),
    ],
  },
  enemy_2085_skzjxd: {
    id: "enemy_2085_skzjxd",
    name: "圆仔",
    selects: [
      spec(
        "护盾朝向",
        [
          { label: "干员 减伤 80%", key: 0.8 },
          { label: "其他", key: 0 },
        ],
        resistance,
      ),
    ],
  },
  ...sharedConfigs,
};
