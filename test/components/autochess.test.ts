import { expect, test } from "vitest";
import {
  getBondActiveMethodLabel,
  getBondCandidates,
  getExcludedOperators,
  isBondActive,
  splitBondsByCore,
} from "~/modules/Tool/Autochess/utils/autochess";
import {
  computeDisplayedEnemyAttributes,
  computeSeasonEnemyAttributes,
  getSeasonWaveMultipliers,
} from "~/modules/Tool/Autochess/utils/calculate";
import type {
  AutochessBond,
  AutochessMode,
  AutochessOperator,
} from "~/types/autochess";

const bond = (bondId: string, isCore?: boolean): AutochessBond => ({
  bondId,
  isCore,
  name: bondId,
  desc: "",
  activeCount: 2,
  isActiveInDeck: false,
  activeCondition: "BOARD",
  chessIdList: [],
  operatorNames: [],
});
const bonds = [
  bond("ursusShip", true),
  bond("iberiaShip", true),
  bond("soloShip", false),
  bond("docShip", false),
  { ...bond("suntShip"), hideOperatorList: true },
];
const operator = (chessId: string, ...bondIds: string[]) =>
  ({ chessId, bondIds }) as AutochessOperator;
const list = [
  operator("core", "ursusShip"),
  operator("twoCore", "ursusShip", "iberiaShip"),
  operator("extra", "soloShip"),
  operator("twoExtra", "soloShip", "docShip"),
  operator("both", "iberiaShip", "soloShip"),
  operator("empty"),
];

test("规程使用当期分类，隐藏名单的盟约不参与干员选择", () => {
  const { core, extra } = splitBondsByCore(bonds);
  expect(core.map((b) => b.bondId)).toEqual(["ursusShip", "iberiaShip"]);
  expect(extra.map((b) => b.bondId)).toEqual(["soloShip", "docShip"]);
  expect(splitBondsByCore([bond("yanShip", false)]).core).toHaveLength(0);
});

test("旧接口保留原有核心名单和全部缺席时禁用的逻辑", () => {
  expect(splitBondsByCore([bond("lateranoShip")]).core).toHaveLength(1);
  expect(
    getExcludedOperators(list, bonds, ["ursusShip", "soloShip"], false),
  ).toEqual([list[0], list[2]]);
});

test("规程任一核心缺席即禁用，只有附加全部缺席才因附加禁用", () => {
  const blocked = (ids: string[]) =>
    getExcludedOperators(list, bonds, ids, true).map((op) => op.chessId);
  expect(blocked([])).toEqual([]);
  expect(blocked(["ursusShip"])).toEqual(["core", "twoCore"]);
  expect(blocked(["soloShip"])).toEqual(["extra", "both"]);
  expect(blocked(["soloShip", "docShip"])).toEqual([
    "extra",
    "twoExtra",
    "both",
  ]);
});

test("关键干员从当前候选中排除已选与禁用干员", () => {
  const pool = { ursusShip: [list[0], list[1]] };
  expect(getBondCandidates(bonds, pool, [], [])).toEqual([]);
  expect(getBondCandidates(bonds, pool, [list[0]], [])[0].candidates).toEqual([
    list[1],
  ]);
  expect(
    getBondCandidates(bonds, pool, [list[0]], ["twoCore"])[0].reason,
  ).toBeTruthy();
  expect(
    getBondCandidates(bonds, pool, [list[0], list[1]], []).some(
      (row) => row.bond.bondId === "ursusShip",
    ),
  ).toBe(false);
});

test("独行超过一人失效，整备区和精锐的生效方式分别显示", () => {
  const solo = { ...bond("soloShip"), activeCount: 1, maxActiveCount: 1 };
  expect([0, 1, 2].map((count) => isBondActive(solo, count))).toEqual([
    false,
    true,
    false,
  ]);
  expect(
    getBondActiveMethodLabel({ ...solo, activeCondition: "BOARD_AND_DECK" }),
  ).toContain("整备区");
  expect(
    getBondActiveMethodLabel({ ...solo, activeCondition: "BOARD_ALL_CHESS" }),
  ).toContain("精锐");
});

const mode: AutochessMode = {
  modeId: "mode_single_15",
  name: "规程等级15",
  modeType: "SINGLE",
  modeDifficulty: "ABYSS",
  waves: [1, 2, 3],
  waveEffects: [
    { waves: [1, 2], hp: 1.2, atk: 1.11, excluded: ["immune"] },
    { waves: [3], speed: 1.3 },
  ],
};

test("波次叠乘只计已生效的项目，排除名单按效果独立生效", () => {
  expect(getSeasonWaveMultipliers(mode, 1)).toEqual({
    hp: 1.2,
    atk: 1.11,
    speed: 1,
  });
  expect(getSeasonWaveMultipliers(mode, 3, "immune")).toEqual({
    hp: 1,
    atk: 1,
    speed: 1.3,
  });
  expect(getSeasonWaveMultipliers(mode, 4)).toBeNull();
  expect(
    getSeasonWaveMultipliers({ ...mode, waveEffects: undefined }, 1),
  ).toBeNull();
});

test("规程用本季波次倍率，旧版计算沿用原规则，均不改写原值", () => {
  const base = { maxHp: 500, atk: 171, def: 10 };
  const factors = getSeasonWaveMultipliers(mode, 3)!;
  expect(computeSeasonEnemyAttributes(base, factors).attributes).toEqual({
    maxHp: 720,
    atk: 210.69,
    def: 10,
  });
  expect(
    computeDisplayedEnemyAttributes("SINGLE", "ABYSS", 1, base).breakdown
      .preprocessMult,
  ).toBe(1);
  expect(
    computeDisplayedEnemyAttributes("MULTI", "FUNNY", 1, base).breakdown
      .preprocessMult,
  ).toBe(0.8);
  expect(base).toEqual({ maxHp: 500, atk: 171, def: 10 });
});
