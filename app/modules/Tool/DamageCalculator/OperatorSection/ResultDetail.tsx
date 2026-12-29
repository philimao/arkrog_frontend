import type { ReactNode } from "react";
import { styled } from "styled-components";
import { PHONE } from "~/components/ui/media";
import { Tag } from "~/components/ui/Tag";
import { DamageBar, DamageMark, DamageMarks, Numeral, numeral, ShareBar } from "./result-parts";
import { formatShare, formatAttribute, formatExact, formatRange, type PhaseView, type ResultView } from "./result-view";

const StyledBlocks = styled.div`
  display: flex;
  flex-direction: column;
  gap: 1rem;
  ${PHONE} {
    gap: 0.5rem;
  }
`;
/** 宽屏摆表格，手机上摆卡片。两样都渲染，由样式决定显示哪一样 */
const StyledWide = styled(StyledBlocks)`
  ${PHONE} {
    display: none;
  }
`;
const StyledNarrow = styled(StyledBlocks)`
  @media (width >= 768px) {
    display: none;
  }
`;

const StyledTable = styled.table`
  width: 100%;
  border-collapse: separate;
  border-spacing: 0;
  background: var(--black-gray);
  font-size: 0.875rem;
  & th,
  & td {
    padding: 0.75rem;
    text-align: left;
    font-weight: 400;
    white-space: nowrap;
  }
  /* 横着滚的时候第一列不动 */
  & tr > :first-child {
    position: sticky;
    left: 0;
    background: var(--black-gray);
  }
  & thead > tr > * {
    padding-block: 0.5rem;
    font-size: 0.75rem;
    color: var(--light-mid-gray);
  }
  & thead > tr > *,
  & tbody > tr:not(:last-child) > * {
    border-bottom: 1px solid var(--mid-gray);
  }
  & tr[data-main] > * {
    background: var(--dark-gray);
  }
`;

/** 表格宽过一屏时在自己的框里横着滚 */
const Table = ({ children }: { children: ReactNode }) => (
  <div className="overflow-x-auto">
    <StyledTable>{children}</StyledTable>
  </div>
);

/** 行、卡片的名字，后面能跟标签 */
const StyledName = styled.div`
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.25rem 0.5rem;
  font-weight: 700;
`;

const StyledDps = styled.div<{ $main: boolean }>`
  ${numeral}
  font-size: ${({ $main }) => ($main ? "1.75rem" : "1.25rem")};
  line-height: 1.2;
  color: ${({ $main }) => ($main ? "var(--ak-blue)" : "white")};
`;

/** 色带和下面的数字 */
const StyledParts = styled.div`
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
`;
/** 没有 DPS 的（瞬发的技能）写占比 */
const Parts = ({ parts, dps: whole }: Pick<PhaseView, "parts" | "dps">) => (
  <StyledParts>
    <DamageBar parts={parts} />
    <DamageMarks parts={parts} text={({ dps, share }) => (whole === null ? formatShare(share) : formatExact(dps))} />
  </StyledParts>
);

/** 单位、备注这类次要的小字 */
const StyledMinor = styled.span`
  font-size: 0.75rem;
  color: var(--light-mid-gray);
  & > ${Numeral} {
    font-size: 0.75rem;
  }
`;

const StyledBlockTitle = styled.div`
  padding: 0.25rem 0 0.5rem;
  font-size: 0.875rem;
  font-weight: 700;
`;

/** 没有数的写「-」 */
const Exact = ({ value, unit }: { value: number | null; unit?: string }) => (
  <>
    <Numeral>{value === null ? "-" : formatExact(value)}</Numeral>
    {unit && value !== null && <StyledMinor> {unit}</StyledMinor>}
  </>
);
const Range = ({ range }: { range: { min: number; max: number } }) => <Numeral>{formatRange(range)}</Numeral>;
const Attack = ({ atk }: Pick<PhaseView, "atk">) => <Numeral>{atk ? formatRange(atk, formatAttribute) : "-"}</Numeral>;
const Speed = ({ attackSpeed }: Pick<PhaseView, "attackSpeed">) => <Numeral>{attackSpeed === null ? "-" : formatAttribute(attackSpeed)}</Numeral>;

const Spread = ({ range }: Pick<ResultView, "range">) =>
  range && (
    <StyledMinor>
      随机波动 <Range range={range} />
    </StyledMinor>
  );

/** 这几项整列都没有的不摆：随模拟时长变的不给，公式只有总伤 */
const statsOf = (phases: PhaseView[]) =>
  ([["total", "总伤"], ["seconds", "时长", "秒"], ["hits", "次数"]] as const).filter(([key]) => phases.some((phase) => phase[key] !== null));

/** 每一段一行，主要的那一行在最后 */
function PhaseTable({ view: { phases, enemyCount, range }, note }: { view: ResultView; note: ReactNode }) {
  const stats = statsOf(phases);
  return (
    <Table>
      <thead>
        <tr>
          {enemyCount > 1 ? <th scope="col">{enemyCount} 个敌人合计</th> : <td />}
          <th scope="col">DPS</th>
          <th scope="col" className="w-[32%]">
            构成
          </th>
          {stats.map(([key, label]) => (
            <th key={key} scope="col">
              {label}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {phases.map((phase, i) => {
          const main = i === phases.length - 1;
          return (
            <tr key={phase.key} data-main={main || undefined}>
              <th scope="row">
                <StyledName>
                  {phase.label}
                  {main && note}
                </StyledName>
              </th>
              <td>
                <StyledDps $main={main}>{phase.dps === null ? "-" : formatExact(phase.dps)}</StyledDps>
                {main && <Spread range={range} />}
              </td>
              <td>
                <Parts parts={phase.parts} dps={phase.dps} />
              </td>
              {stats.map(([key, , unit]) => (
                <td key={key}>
                  <Exact value={phase[key]} unit={unit} />
                </td>
              ))}
            </tr>
          );
        })}
      </tbody>
    </Table>
  );
}

const StyledSingles = styled.div`
  display: flex;
  flex-direction: column;
  gap: 0.375rem;
  & > div {
    display: flex;
    gap: 0.5rem;
  }
  /* 方块对着第一行数字 */
  & > div > :first-child {
    margin-top: 0.125rem;
  }
  & > div > div {
    display: flex;
    flex-wrap: wrap;
    gap: 0 0.875rem;
  }
`;

/** 同一种类型的单击超过这么多种，就只写最小和最大（司霆惊蛰二技能有几十种） */
const MAX_SINGLES = 6;

/** 一段里每种类型的单击各是多少 */
const Singles = ({ singles }: Pick<PhaseView, "singles">) => (
  <StyledSingles>
    {singles.map(({ type, values }) => (
      <div key={type}>
        <DamageMark type={type} />
        <div>
          {values.length > MAX_SINGLES ? (
            <Range range={{ min: values[0], max: values[values.length - 1] }} />
          ) : (
            values.map((value) => <Exact key={value} value={value} />)
          )}
        </div>
      </div>
    ))}
  </StyledSingles>
);

function SinglesTable({ phases }: { phases: PhaseView[] }) {
  const atk = phases.some((phase) => phase.atk);
  const speed = phases.some((phase) => phase.attackSpeed !== null);
  return (
    <Table>
      <thead>
        <tr>
          <td />
          {atk && <th scope="col">攻击力</th>}
          {speed && <th scope="col">攻速</th>}
          <th scope="col" className="w-3/5">
            伤害
          </th>
        </tr>
      </thead>
      <tbody>
        {phases.map((phase) => (
          <tr key={phase.key}>
            <th scope="row">
              <StyledName>{phase.label}</StyledName>
            </th>
            {atk && (
              <td>
                <Attack atk={phase.atk} />
              </td>
            )}
            {speed && (
              <td>
                <Speed attackSpeed={phase.attackSpeed} />
              </td>
            )}
            <td>
              <Singles singles={phase.singles} />
            </td>
          </tr>
        ))}
      </tbody>
    </Table>
  );
}

/** 每个敌人各挨多少。宽屏右边多一条占比 */
function EnemyTable({ view: { phases, enemies }, bar }: { view: ResultView; bar?: boolean }) {
  return (
    <Table>
      <thead>
        <tr>
          <td />
          {phases.map(({ key, label }) => (
            <th key={key} scope="col">
              {label}
            </th>
          ))}
          {bar && <td className="w-1/5" />}
        </tr>
      </thead>
      <tbody>
        {enemies.map(({ first, last, share, ...dps }) => (
          <tr key={first}>
            <th scope="row">
              <StyledName>
                <Numeral>{first === last ? first : `${first}～${last}`}</Numeral>
                {last === 1 && <Tag>主目标</Tag>}
              </StyledName>
            </th>
            {phases.map(({ key }) => (
              <td key={key}>
                <Exact value={dps[key]} />
              </td>
            ))}
            {bar && (
              <td>
                <ShareBar share={share} />
              </td>
            )}
          </tr>
        ))}
      </tbody>
    </Table>
  );
}

const StyledCard = styled.div<{ $main: boolean }>`
  padding: 0.75rem;
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
  font-size: 0.875rem;
  background: ${({ $main }) => ($main ? "var(--dark-gray)" : "var(--black-gray)")};
  & > header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.5rem;
    text-align: right;
  }
  & > dl {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 0.5rem;
    overflow-wrap: anywhere;
  }
`;

/** 手机上一段一张卡片，攻击力、攻速、单击都并进来。`note`、`range` 只有主要那一张有 */
function PhaseCard({ phase, main, note, range = null }: { phase: PhaseView; main: boolean; note?: ReactNode; range?: ResultView["range"] }) {
  const { label, dps, parts, atk, attackSpeed, singles } = phase;
  const stats: [string, ReactNode][] = [
    ...statsOf([phase]).map(([key, name, unit]): [string, ReactNode] => [name, <Exact value={phase[key]} unit={unit} />]),
    ...(atk ? [["攻击力", <Attack atk={atk} />] as [string, ReactNode]] : []),
    ...(attackSpeed !== null ? [["攻速", <Speed attackSpeed={attackSpeed} />] as [string, ReactNode]] : []),
  ];
  return (
    <StyledCard $main={main}>
      <header>
        <StyledName>
          {label}
          {note}
        </StyledName>
        <div>
          <StyledDps $main={main}>{dps === null ? "-" : formatExact(dps)}</StyledDps>
          <Spread range={range} />
        </div>
      </header>
      <Parts parts={parts} dps={dps} />
      {stats.length > 0 && (
        <dl>
          {stats.map(([name, value]) => (
            <div key={name}>
              <dt>
                <StyledMinor>{name}</StyledMinor>
              </dt>
              <dd>{value}</dd>
            </div>
          ))}
        </dl>
      )}
      {singles.length > 0 && (
        <div>
          <StyledMinor>单击</StyledMinor>
          <Singles singles={singles} />
        </div>
      )}
    </StyledCard>
  );
}

const StyledSplit = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: 1rem;
  & > * {
    flex: 1 1 30rem;
    min-width: 0;
  }
`;

/**
 * 详细版：每一段的 DPS、构成、总伤、时长、次数，单击和每个敌人各挨多少。引擎的、公式的用同一套，没有的列不摆。
 * `note` 跟在主要那一行的名字后面
 */
export function ResultDetail({ view, note }: { view: ResultView; note?: ReactNode }) {
  const { phases, enemyCount, enemies, range } = view;
  const main = phases[phases.length - 1];
  const withSingles = phases.filter(({ singles }) => singles.length > 0);
  return (
    <>
      <StyledWide>
        <PhaseTable view={view} note={note} />
        {(withSingles.length > 0 || enemies.length > 0) && (
          <StyledSplit>
            {withSingles.length > 0 && (
              <div>
                <StyledBlockTitle>单击</StyledBlockTitle>
                <SinglesTable phases={withSingles} />
              </div>
            )}
            {enemies.length > 0 && (
              <div>
                <StyledBlockTitle>每个敌人的 DPS</StyledBlockTitle>
                <EnemyTable view={view} bar />
              </div>
            )}
          </StyledSplit>
        )}
      </StyledWide>
      <StyledNarrow>
        <PhaseCard
          phase={main}
          main
          range={range}
          note={
            <>
              {enemyCount > 1 && <Tag>{enemyCount} 个敌人合计</Tag>}
              {note}
            </>
          }
        />
        {phases.slice(0, -1).map((phase) => (
          <PhaseCard key={phase.key} phase={phase} main={false} />
        ))}
        {enemies.length > 0 && (
          <div>
            <StyledBlockTitle>每个敌人的 DPS</StyledBlockTitle>
            <EnemyTable view={view} />
          </div>
        )}
      </StyledNarrow>
    </>
  );
}
