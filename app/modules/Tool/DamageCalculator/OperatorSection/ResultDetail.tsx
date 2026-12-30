import type { ReactNode } from "react";
import { styled } from "styled-components";
import { numeral } from "../layout/parts";
import { mainPhase, targetDps, focusedComparison, type Metric } from "../scheme/metrics";
import { DamageBar, DamageType, Numeral } from "./result-parts";
import { formatAttribute, formatExact, formatRange, formatShare, type PhaseView, type ResultView, type Singles } from "./result-view";

const StyledLabel = styled.div`
  min-height: 20px;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 2px 8px;
  font-size: 13px;
  color: var(--light-gray);
`;
const StyledMain = styled.div`
  display: flex;
  flex-wrap: wrap;
  align-items: flex-end;
  justify-content: space-between;
  gap: 4px 12px;
  & > strong {
    ${numeral}
    letter-spacing: -0.0037em;
    font-size: min(42px, 10vw);
    line-height: 1.15;
    color: var(--ak-blue);
  }
  & > div {
    margin-left: auto;
    text-align: right;
  }
  & > div > ${Numeral} {
    font-size: 23px;
    line-height: 1.2;
  }
`;
const StyledMinor = styled.div`
  font-size: 12px;
  line-height: 18px;
  color: var(--light-mid-gray);
  & > ${Numeral} {
    color: var(--light-gray);
  }
`;

const StyledEnemies = styled.section`
  margin-top: 16px;
  & > h3 {
    margin-bottom: 4px;
    font-size: 15px;
    font-weight: 700;
  }
  & > div {
    overflow-x: auto;
  }
  & table {
    width: 100%;
    border-collapse: collapse;
    white-space: nowrap;
  }
  & th,
  & td {
    padding: 4px 6px;
    @media (width < 360px) {
      padding-inline: 3px;
    }
    text-align: right;
    font-size: 12px;
    font-weight: 400;
    color: var(--light-gray);
  }
  & tr > :first-child {
    text-align: left;
  }
  & td {
    ${numeral}
    font-size: 15px;
    color: white;
  }
  & tbody > tr:nth-child(odd) {
    background: rgba(255, 255, 255, 0.05);
  }
`;

const StyledPhase = styled.section`
  padding: 12px 0 14px;
  &:not(:first-of-type) {
    border-top: 1px solid var(--mid-gray);
  }
  & > header {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    gap: 6px;
    & > h4 {
      font-size: 14px;
      font-weight: 700;
    }
    & > span {
      font-size: 12px;
      color: var(--light-mid-gray);
    }
    & > span > ${Numeral} {
      font-size: 20px;
      color: white;
    }
  }
`;
const StyledParts = styled.div`
  margin: 7px 0 10px;
  /* 下面紧接着本体、召唤物那一行 */
  & + & {
    margin-top: -4px;
  }
  display: flex;
  flex-wrap: wrap;
  gap: 4px 14px;
  font-size: 12px;
  & > span {
    display: inline-flex;
    align-items: baseline;
    gap: 5px;
  }
  & small {
    font-size: 11px;
    color: var(--light-mid-gray);
  }
`;
const StyledStats = styled.dl`
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 86px), 1fr));
  gap: 6px;
  & dt {
    font-size: 12px;
    line-height: 17px;
    color: var(--light-mid-gray);
  }
  & dd {
    ${numeral}
    font-size: 16px;
    line-height: 20px;
  }
`;
const StyledSingles = styled.div`
  margin-top: 10px;
  padding: 8px 10px;
  background: var(--black-gray);
  & > header {
    display: flex;
    flex-wrap: wrap;
    gap: 4px 12px;
    font-size: 12px;
    & > b {
      margin-right: auto;
    }
    & > span {
      font-size: 11px;
      color: var(--light-mid-gray);
    }
    & > span > ${Numeral} {
      margin-left: 2px;
      font-size: 12px;
      color: var(--light-gray);
    }
  }
  & > h5 {
    margin-top: 8px;
    font-size: 12px;
    font-weight: 700;
  }
  & > div {
    margin-top: 5px;
    display: flex;
    gap: 9px;
    font-size: 12px;
  }
  & > div > div {
    display: flex;
    flex-wrap: wrap;
    gap: 2px 12px;
    font-size: 14px;
  }
`;

/** 同一种类型的单击超过这么多种，就只写最小和最大（司霆惊蛰二技能有几十种） */
const MAX_SINGLES = 6;
/** 这几项没有的不摆：随模拟时长变的不给，公式只有总伤 */
const STATS = [
  ["total", "总伤"],
  ["seconds", "时长（秒）"],
  ["hits", "次数"],
] as const;

/** 每种伤害类型一行，后面是各种单击 */
const SingleRows = ({ singles }: { singles: Singles }) =>
  singles.map(({ type, values }) => (
    <div key={type}>
      <DamageType type={type} small />
      <div>
        {values.length > MAX_SINGLES ? (
          <Numeral>{formatRange({ min: values[0], max: values[values.length - 1] })}</Numeral>
        ) : (
          values.map((value) => <Numeral key={value}>{formatExact(value)}</Numeral>)
        )}
      </div>
    </div>
  ));

/** 一段：DPS、构成，本体和召唤物各多少，总伤、时长、次数，单击。瞬发的技能没有 DPS，构成写占比 */
function Phase({ phase: { label, dps, parts, owners, atk, attackSpeed, singles, summonSingles, ...stats }, several }: { phase: PhaseView; several: boolean }) {
  const shown = STATS.filter(([key]) => stats[key] !== null);
  return (
    <StyledPhase>
      <header>
        <h4>{label}</h4>
        {dps !== null && (
          <span>
            <Numeral>{formatExact(dps)}</Numeral> DPS{several && "（合计）"}
          </span>
        )}
      </header>
      <div className="mt-1.5">
        <DamageBar parts={parts} height={4} />
      </div>
      <StyledParts>
        {parts.map((part) => (
          <span key={part.type}>
            <DamageType type={part.type} small />
            {dps !== null && <Numeral>{formatExact(part.dps)}</Numeral>}
            <small>{formatShare(part.share)}</small>
          </span>
        ))}
      </StyledParts>
      {owners.length > 0 && (
        <StyledParts>
          {owners.map(({ owner, dps: own, share }) => (
            <span key={owner}>
              {owner}
              {dps !== null && <Numeral>{formatExact(own)}</Numeral>}
              <small>{formatShare(share)}</small>
            </span>
          ))}
        </StyledParts>
      )}
      {shown.length > 0 && (
        <StyledStats>
          {shown.map(([key, name]) => (
            <div key={key}>
              <dt>{name}</dt>
              <dd>{formatExact(stats[key]!)}</dd>
            </div>
          ))}
        </StyledStats>
      )}
      {singles.length + summonSingles.length > 0 && (
        <StyledSingles>
          <header>
            <b>单击伤害</b>
            {atk && (
              <span>
                攻击力 <Numeral>{formatRange(atk, formatAttribute)}</Numeral>
              </span>
            )}
            {attackSpeed !== null && (
              <span>
                攻速 <Numeral>{formatAttribute(attackSpeed)}</Numeral>
              </span>
            )}
          </header>
          <SingleRows singles={singles} />
          {summonSingles.length > 0 && (
            <>
              <h5>召唤物</h5>
              <SingleRows singles={summonSingles} />
            </>
          )}
        </StyledSingles>
      )}
    </StyledPhase>
  );
}

/** 详细版最上面：主要的数，随机波动，主目标的 */
export function DetailMain({ view, note, metric = "main" }: { view: ResultView; note?: ReactNode; metric?: Metric["key"] }) {
  const { enemyCount, range } = view;
  const main = mainPhase(view);
  const several = enemyCount > 1;
  const overall = `${several ? "合计 " : ""}${main.label} DPS`;
  const selected = focusedComparison(null, view, metric);
  const side = metric === "main" ? targetDps(view) : main.dps;
  return (
    <>
      <StyledLabel>
        {metric === "main" ? overall : selected.label}
        {note}
      </StyledLabel>
      <StyledMain>
        <strong>{formatExact(selected.after ?? NaN)}</strong>
        {(metric === "main" ? several : side !== null) && (
          <div>
            <StyledLabel>{metric === "main" ? "主目标 DPS" : overall}</StyledLabel>
            <Numeral>{formatExact(side ?? NaN)}</Numeral>
          </div>
        )}
      </StyledMain>
      {range && (
        <StyledMinor>
          {metric !== "main" && `${overall} `}随机波动 <Numeral>{formatRange(range)}</Numeral>
        </StyledMinor>
      )}
    </>
  );
}

/** 每个敌人各挨多少，再是一段一段的。引擎的、公式的用同一套，没有的不摆 */
export function DetailPhases({ view: { phases, enemies, enemyCount } }: { view: ResultView }) {
  return (
    <>
      {enemies.length > 0 && (
        <StyledEnemies>
          <h3>每个敌人的 DPS</h3>
          <div>
            <table>
              <thead>
                <tr>
                  <th scope="col">目标</th>
                  {phases.map(({ key, label }) => (
                    <th key={key} scope="col">
                      {label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {enemies.map((enemy) => (
                  <tr key={enemy.first}>
                    <th scope="row">
                      <Numeral>{enemy.first === enemy.last ? enemy.first : `${enemy.first}～${enemy.last}`}</Numeral>
                      {enemy.first === 1 && (enemy.last === 1 ? " · 主目标" : " · 含主目标")}
                    </th>
                    {phases.map(({ key }) => (
                      <td key={key}>{formatExact(enemy[key])}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </StyledEnemies>
      )}
      <div className="mt-2">
        {phases.map((phase) => (
          <Phase key={phase.key} phase={phase} several={enemyCount > 1} />
        ))}
      </div>
    </>
  );
}
