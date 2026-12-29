import type { ReactNode } from "react";
import { styled } from "styled-components";
import { targetDps, mainPhase, type Metric } from "../scheme/metrics";
import { numeral } from "../layout/parts";
import { DamageBar, DamageType, LengthBar, Numeral } from "./result-parts";
import { formatRounded, formatShare, type ResultView } from "./result-view";

/** 数字字体里每个字大约多宽，单位是字号。没写的是 0.62 */
const WIDTHS: Record<string, number> = { "0": 0.72, "1": 0.48, "4": 0.66, ",": 0.28 };
/** 一串数字多宽。取到半个字，免得每换一个数就多一份样式 */
const widthOf = (text: string) => Math.ceil([...text].reduce((sum, char) => sum + (WIDTHS[char] ?? 0.62), 0) * 2) / 2;

const StyledMain = styled.div`
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  gap: 12px;
  & > div:first-child {
    /* 数字按这一块的宽度选字号 */
    container-type: inline-size;
    flex: 1;
    min-width: 0;
  }
  & > div:last-child:not(:first-child) {
    flex: none;
    padding-bottom: 4px;
    text-align: right;
  }
`;
const StyledLabel = styled.div`
  min-height: 22px;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 2px 8px;
  font-size: 14px;
  color: var(--light-gray);
`;
/** 大数字：最大 66px，放不下就缩小，不换行也不截断 */
const StyledNumber = styled.div<{ $em: number }>`
  ${numeral}
  height: 74px;
  display: flex;
  align-items: center;
  font-size: min(66px, calc(100cqi / ${({ $em }) => $em}));
  @media (height <= 540px) and (width >= 768px) {
    height: 48px;
    font-size: min(42px, calc(100cqi / ${({ $em }) => $em}));
  }
  white-space: nowrap;
  color: var(--ak-blue);
`;
const StyledSide = styled(Numeral)`
  font-size: 25px;
  line-height: 1.2;
  @media (height <= 540px) {
    font-size: 20px;
  }
`;

const StyledLegend = styled.div`
  /* 一种都没有时也占着一行，免得数字来了跳一下 */
  min-height: 18px;
  margin-top: 8px;
  display: flex;
  flex-wrap: wrap;
  gap: 4px 18px;
  font-size: 12px;
  line-height: 18px;
  & > span {
    display: inline-flex;
    gap: 8px;
  }
`;
const StyledTiles = styled.dl`
  margin-top: 14px;
  padding: 14px;
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 93px), 1fr));
  gap: 10px;
  background: var(--black-gray);
  & > div {
    min-width: 0;
    container-type: inline-size;
  }
  & dt {
    font-size: 12px;
    line-height: 18px;
    color: var(--light-gray);
  }
  & dd {
    ${numeral}
    font-size: min(clamp(16px, 1.6vw, 23px), 17cqi);
    line-height: 1.4;
    white-space: nowrap;
  }
`;

const StyledTargets = styled.section`
  margin-top: 16px;
  & > h3 {
    font-size: 16px;
    font-weight: 700;
    line-height: 24px;
  }
  & > div {
    min-height: 26px;
    display: grid;
    grid-template-columns: 76px minmax(0, 1fr) minmax(64px, auto);
    align-items: center;
    gap: 14px;
    font-size: 13px;
  }
  & > div > :last-child {
    text-align: right;
    font-size: 15px;
  }
`;

/** 每个敌人主要那一段的 DPS，一人一条 */
export function TargetBars({ view }: { view: ResultView }) {
  const { key, label } = mainPhase(view);
  const most = Math.max(...view.enemies.map((enemy) => enemy[key]));
  if (view.enemies.length === 0) return null;
  return (
    <StyledTargets>
      <h3>各目标{label} DPS</h3>
      {view.enemies.map((enemy) => (
        <div key={enemy.first}>
          <span>{enemy.last === 1 ? "主目标" : `目标 ${enemy.first === enemy.last ? enemy.first : `${enemy.first}～${enemy.last}`}`}</span>
          <LengthBar share={most > 0 ? enemy[key] / most : 0} main={enemy.first === 1} />
          <Numeral>{formatRounded(enemy[key])}</Numeral>
        </div>
      ))}
    </StyledTargets>
  );
}

/** 简洁版：一个大数，几个小的。`note` 跟在大数的名字后面 */
export function ResultSimple({ view, note, metric = "main" }: { view: ResultView; note: ReactNode; metric?: Metric["key"] }) {
  const [total, ...others] = view.tiles;
  const several = view.enemyCount > 1;
  const target = targetDps(view);
  const main =
    metric === "target"
      ? { key: "target", label: "主目标 DPS", value: target ?? NaN, parts: [] }
      : metric === "skillTotal"
        ? (view.tiles.find(({ key }) => key === "skill.total") ?? total)
        : total;
  const rest = others.filter(({ key }) => key !== main.key);
  const side =
    metric === "main"
      ? several
        ? { label: "主目标 DPS", value: target }
        : null
      : total !== main
        ? { label: several ? "合计 DPS" : total.label, value: total.value }
        : null;
  const text = formatRounded(main.value);
  return (
    <>
      <StyledLabel>
        {main.label}
        {several && metric !== "target" && " · 合计"}
        {note}
      </StyledLabel>
      <StyledMain>
        <div>
          {/* 数字字体里的「—」又粗又宽，放这么大像一块色条 */}
          <StyledNumber $em={Math.max(widthOf(text), 1)}>{Number.isNaN(main.value) ? <span className="font-sans text-[40px]">{text}</span> : text}</StyledNumber>
        </div>
        {side && (
          <div>
            <StyledLabel>{side.label}</StyledLabel>
            <StyledSide>{formatRounded(side.value ?? NaN)}</StyledSide>
          </div>
        )}
      </StyledMain>
      {metric !== "target" && (
        <div className="mt-2.5">
          <DamageBar parts={main.parts} height={6} />
          <StyledLegend>
            {main.parts.map(({ type, share }) => (
              <span key={type}>
                <DamageType type={type} />
                <Numeral>{formatShare(share)}</Numeral>
              </span>
            ))}
          </StyledLegend>
        </div>
      )}
      {rest.length > 0 && (
        <StyledTiles>
          {rest.map(({ key, label, value }) => (
            <div key={key}>
              <dt>{label}</dt>
              <dd>{formatRounded(value)}</dd>
            </div>
          ))}
        </StyledTiles>
      )}
    </>
  );
}
