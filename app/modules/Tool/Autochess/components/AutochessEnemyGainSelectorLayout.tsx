/**
 * 卫戍协议「敌人悬赏」：左侧头像网格 + 右侧只读详情，布局与样式参考
 * DamageCalculator/EnemySection/StageSelector（StyledStageSelectorBody、StyledEnemies 等），
 * 不依赖 damageCalculatorStore。
 *
 * 顶部敌方标价过滤（group.enemyPrice）：样式对齐 OperatorPicker 盟约按钮网格（minmax(7rem,1fr)）。
 */
import { useMemo, useState } from "react";
import { styled } from "styled-components";
import EnemyAvatar from "~/components/Character/Enemy/EnemyAvatar";
import ToolSelect from "~/modules/Tool/components/ToolSelect";
import type { AutochessEnemyGainGroup, AutochessMode } from "~/types/autochess";
import {
  type AutochessCalcDifficulty,
  type AutochessCalcModeType,
  computeDisplayedEnemyAttributes,
  computeSeasonEnemyAttributes,
  getSeasonWaveMultipliers,
} from "../utils/calculate";
import AutochessEnemyGainReadonlyPanel from "./AutochessEnemyGainReadonlyPanel";

/** 与 StageSelector 一致 */
const StyledStageSelectorBody = styled.div`
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
  gap: 1.5rem;
  & > div:first-child {
    height: 34rem;
    min-width: 0;
  }
  @media (max-width: 900px) {
    grid-template-columns: minmax(0, 1fr);
    gap: 0.5rem;
    & > div:first-child {
      height: auto;
    }
  }
`;

const StyledEnemiesLabel = styled.div`
  height: 1.25rem;
  display: flex;
  justify-content: space-between;
  font-size: 0.75rem;
  font-weight: bold;
  margin-bottom: 0.5rem;
  & > span:first-child {
    color: var(--light-gray);
  }
`;

const StyledEnemies = styled.div`
  max-height: calc(34rem - 1.75rem);
  @media (max-width: 900px) {
    max-height: 13.25rem;
  }
  overflow: auto;
  display: grid;
  grid-template-columns: repeat(auto-fill, 4rem);
  gap: 0.5rem;
  align-content: start;
  align-items: start;
  justify-content: start;
  padding: 0.5rem;
  background: rgba(78, 78, 78, 0.5);

  user-select: none;
  &::-webkit-scrollbar {
    width: 4px;
  }
  &::-webkit-scrollbar-thumb {
    background-color: var(--light-gray);
  }
  &::-webkit-scrollbar-track {
    background-color: rgba(0, 0, 0, 0.3);
  }
`;

const StyledEnemy = styled.button<{ $selected: boolean }>`
  outline: ${({ $selected }) =>
    $selected ? "2px solid var(--ak-blue)" : "none"};
  &:focus-visible {
    outline: 2px solid white;
  }
  width: 4rem;
`;

function getGroupEnemyPrice(entry: AutochessEnemyGainGroup): number {
  const p = entry.enemyPrice;
  return typeof p === "number" && !Number.isNaN(p) ? p : 0;
}

function matchesEnemyPriceFilter(
  entry: AutochessEnemyGainGroup,
  filter: number,
): boolean {
  return getGroupEnemyPrice(entry) === filter;
}

/** EnemyAvatar.name 使用敌人展示名（与手册头像文件名一致）；缺省时用首条 effect 标题兜底 */
function avatarNameForEntry(row: AutochessEnemyGainGroup) {
  const ed = row.enemyData;
  const fx = row.effects[0];
  const titleFallback =
    fx?.effectName.replace(/·.+?$/, "") || fx?.effectName || "";
  return ed?.enemyName?.trim() || titleFallback;
}

function displayNameForEntry(row: AutochessEnemyGainGroup) {
  return row.enemyData?.enemyName || row.effects[0]?.effectName || "";
}

const CALC_MODE_TYPE_OPTIONS: { id: AutochessCalcModeType; label: string }[] = [
  { id: "MULTI", label: "联机" },
  { id: "SINGLE", label: "单人" },
];

const CALC_DIFFICULTY_OPTIONS: {
  id: AutochessCalcDifficulty;
  label: string;
}[] = [
  { id: "FUNNY", label: "标准" },
  { id: "NORMAL", label: "险境" },
  { id: "HARD", label: "绝境" },
  { id: "ABYSS", label: "终极" },
];

const CALC_WAVE_OPTIONS = Array.from({ length: 15 }, (_, i) => {
  const w = i + 1;
  return { id: String(w), label: String(w) };
});

const ENEMY_GAIN_CALC_SUMMARY =
  "单人标准和险境的初始生命与攻击为 70%，绝境为 80%，终极为 100%。联机标准和险境为 80%，绝境和终极为 100%。强化按波次累计，可查看生命和攻击的计算过程。";

type Props = {
  rows: AutochessEnemyGainGroup[];
  modes?: AutochessMode[];
};

export default function AutochessEnemyGainSelectorLayout({
  rows,
  modes,
}: Props) {
  const [enemyPriceFilter, setEnemyPriceFilter] = useState(0);
  const [selectedGroupId, setSelectedGroupId] = useState<string | null>(null);
  const [calcModeType, setCalcModeType] =
    useState<AutochessCalcModeType>("MULTI");
  const [calcDifficulty, setCalcDifficulty] =
    useState<AutochessCalcDifficulty>("ABYSS");
  const [modeIds, setModeIds] = useState({
    MULTI: "mode_multi_abyss",
    SINGLE: "mode_single_1",
  });
  const [wave, setWave] = useState(3);
  const modeTypes = CALC_MODE_TYPE_OPTIONS.filter(
    (type) => !modes || modes.some((m) => m.modeType === type.id),
  );
  const currentType =
    modeTypes.find((type) => type.id === calcModeType)?.id ?? modeTypes[0]?.id;
  const available = modes?.filter((m) => m.modeType === currentType);
  const mode =
    available?.find((m) => m.modeId === modeIds[calcModeType]) ??
    available?.[0];
  const difficulties =
    available?.map((m) => ({ id: m.modeId, label: m.name })) ??
    CALC_DIFFICULTY_OPTIONS;
  const waves =
    mode?.waves.map((w) => ({ id: String(w), label: String(w) })) ??
    CALC_WAVE_OPTIONS;
  const calcWave =
    mode && !mode.waves.includes(wave)
      ? mode.waves[mode.waves.length - 1]
      : wave;

  const prices = useMemo(
    () => [...new Set(rows.map(getGroupEnemyPrice))].sort((a, b) => a - b),
    [rows],
  );
  const price = prices.includes(enemyPriceFilter)
    ? enemyPriceFilter
    : prices[0];
  const filteredRows = rows.filter((r) => matchesEnemyPriceFilter(r, price));
  const selectedRow =
    filteredRows.find((r) => r.id === selectedGroupId) ?? filteredRows[0];
  const enemyId = selectedRow?.enemyData?.enemyId;
  const base = selectedRow?.enemyData?.attributes ?? {};
  const multipliers = mode && getSeasonWaveMultipliers(mode, calcWave, enemyId);
  const displayEnemyCalc = modes
    ? multipliers
      ? computeSeasonEnemyAttributes(base, multipliers)
      : undefined
    : computeDisplayedEnemyAttributes(
        calcModeType,
        calcDifficulty,
        calcWave,
        base,
      );
  const summary = !modes
    ? ENEMY_GAIN_CALC_SUMMARY
    : multipliers
      ? "生命和攻击按该模式截至所选波次的累计倍率估算，未计入额外决策和局内效果。"
      : "当前模式暂无可靠的波次倍率，仅展示关卡基础属性。";

  if (!rows.length) return <p className="p-3 text-light-gray">暂无数据</p>;

  return (
    <div className="px-2 pb-2">
      {currentType && (
        <div className="mb-3 grid min-w-0 grid-cols-[1fr_1.6fr_0.9fr] gap-2 sm:grid-cols-3 sm:gap-4">
          <ToolSelect
            label="模式"
            array={modeTypes}
            getKey={(o) => o.id}
            getValue={(o) => o.label}
            selectedKeys={[currentType]}
            onChange={(e) =>
              setCalcModeType(e.target.value as AutochessCalcModeType)
            }
          />
          <ToolSelect
            label="难度"
            array={difficulties}
            getKey={(o) => o.id}
            getValue={(o) => o.label}
            selectedKeys={[mode?.modeId ?? calcDifficulty]}
            onChange={(e) => {
              if (modes) {
                const selectedId = e.target.value;
                setModeIds((prev) => ({ ...prev, [calcModeType]: selectedId }));
              } else
                setCalcDifficulty(e.target.value as AutochessCalcDifficulty);
            }}
          />
          <ToolSelect
            label="波次"
            array={waves}
            getKey={(o) => o.id}
            getValue={(o) => o.label}
            selectedKeys={[String(calcWave)]}
            onChange={(e) => setWave(Number(e.target.value))}
          />
        </div>
      )}
      {!modes && calcDifficulty === "ABYSS" && (
        <p className="mb-2 text-xs text-ak-red">
          终极模拟从第 3 波起，敌人移速变为 115%。
        </p>
      )}
      {mode && enemyId && mode.inactiveEnemyIds?.includes(enemyId) && (
        <p className="mb-2 text-xs text-ak-red">
          该敌人在此模式的常规敌人池中缺席。
        </p>
      )}
      {multipliers && (
        <div className="mb-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-light-gray">
          <span>累计倍率</span>
          <span>生命 ×{Number(multipliers.hp.toFixed(4))}</span>
          <span>攻击 ×{Number(multipliers.atk.toFixed(4))}</span>
          {multipliers.speed !== 1 && <span>移速 ×{multipliers.speed}</span>}
        </div>
      )}
      {modes && !multipliers && (
        <p className="mb-3 text-xs text-light-gray">{summary}</p>
      )}
      <div className="mb-2 text-xs font-bold text-light-gray">选择赏金</div>
      <div className="mb-3 grid grid-flow-col auto-cols-fr gap-[1px] bg-black-gray">
        {prices.map((n) => (
          <button
            key={n}
            aria-pressed={price === n}
            type="button"
            className={
              "text-center font-bold leading-[2.5rem] text-sm " +
              (price === n
                ? "bg-ak-blue text-black"
                : "bg-black-gray text-white")
            }
            onClick={() => setEnemyPriceFilter(n)}
          >
            {n}
          </button>
        ))}
      </div>

      {filteredRows.length === 0 ? (
        <p className="p-3 text-light-gray">当前标价下暂无悬赏</p>
      ) : (
        <StyledStageSelectorBody>
          <div>
            <StyledEnemiesLabel>
              <span className="whitespace-nowrap">点击选择悬赏敌人</span>
            </StyledEnemiesLabel>
            <StyledEnemies>
              {filteredRows.map((row) => (
                <StyledEnemy
                  key={row.id}
                  type="button"
                  aria-label={displayNameForEntry(row)}
                  aria-pressed={row.id === selectedRow?.id}
                  $selected={row.id === selectedRow?.id}
                  onClick={() => setSelectedGroupId(row.id)}
                >
                  <EnemyAvatar
                    name={avatarNameForEntry(row)}
                    displayName={displayNameForEntry(row)}
                    fontSize="0.65rem"
                  />
                </StyledEnemy>
              ))}
            </StyledEnemies>
          </div>
          {selectedRow ? (
            <AutochessEnemyGainReadonlyPanel
              entry={selectedRow}
              displayAttributes={displayEnemyCalc?.attributes}
              attrCalcBreakdown={displayEnemyCalc?.breakdown}
            />
          ) : (
            <div></div>
          )}
        </StyledStageSelectorBody>
      )}
      {(!modes || multipliers) && (
        <p className="mt-3 pt-3 text-xs leading-relaxed text-light-mid-gray">
          {summary}
        </p>
      )}
    </div>
  );
}
