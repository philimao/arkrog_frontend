import { useId, useState, type ReactNode } from "react";
import { css, styled } from "styled-components";
import { assetsHost } from "~/utils/tools";
import { Chevron, StyledLink, numeral } from "../layout/parts";
import { changeText, compareMetrics } from "../scheme/metrics";
import type { DiffRow, ItemDiff, SchemeDiff } from "../scheme/diff";
import type { Scheme, SchemeItem } from "../scheme/scheme";
import { relicAlterToBasic } from "../utils";
import { Numeral } from "./result-parts";
import { formatRounded, type ResultView } from "./result-view";

const StyledCompare = styled.section`
  margin-top: 14px;
  padding: 6px 12px 8px;
  background: #2d2d2d;
  font-size: 12px;
  & > header {
    min-height: 25px;
    display: flex;
    align-items: center;
    gap: 8px;
    & > b {
      font-size: 14px;
    }
    & > button {
      font-size: 12px;
      min-height: 25px;
    }
  }
`;
const StyledWarning = styled.div`
  margin: 4px 0;
  padding: 5px 9px;
  background: #493a29;
  color: #ffd192;
`;
const StyledBase = styled.button`
  width: 100%;
  min-height: 24px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 4px;
  text-align: left;
  color: var(--light-gray);
`;
const StyledBaseMore = styled.div`
  padding-bottom: 6px;
  line-height: 19px;
  color: var(--light-gray);
`;

const table = css`
  width: 100%;
  border-collapse: collapse;
  table-layout: fixed;
  & th,
  & td {
    padding: 2px 6px;
    text-align: right;
    overflow-wrap: anywhere;
    font-size: 12px;
    font-weight: 400;
    line-height: 18px;
  }
  & tr > :first-child {
    text-align: left;
  }
  & thead {
    background: var(--dark-gray);
    & th {
      font-size: 11px;
      color: var(--light-mid-gray);
    }
  }
`;
const StyledDiffTable = styled.table`
  ${table}
  margin-top: 5px;
  & td {
    text-align: center;
  }
  & thead th:not(:first-child) {
    text-align: center;
  }
  & tbody {
    background: rgba(255, 193, 94, 0.05);
  }
  & td:last-child {
    color: #ffd28a;
  }
`;
const StyledMetrics = styled.table`
  ${table}
  margin-top: 5px;
  & td {
    ${numeral}
    font-size: 13px;
    color: var(--light-gray);
  }
  & td:nth-child(3) {
    color: white;
  }
`;
const StyledChange = styled.span<{ $change: string | null }>`
  color: ${({ $change }) => ($change?.startsWith("+") ? "#59e6ac" : $change?.startsWith("-") ? "#ff8387" : "var(--light-mid-gray)")};
`;

const StyledItems = styled.div`
  margin-top: 5px;
  & > header {
    padding: 2px 6px;
    display: flex;
    justify-content: space-between;
    font-size: 11px;
    line-height: 18px;
    background: var(--dark-gray);
    color: var(--light-mid-gray);
  }
`;
const StyledItemLine = styled.div<{ $added: boolean }>`
  padding: 3px 6px;
  display: flex;
  gap: 9px;
  background: ${({ $added }) => ($added ? "#293731" : "#412f2f")};
  & > b {
    flex: none;
    line-height: 26px;
    color: ${({ $added }) => ($added ? "#67e8b4" : "#ff8387")};
  }
  & > div {
    display: flex;
    flex-wrap: wrap;
    gap: 3px 12px;
  }
  & > div > span {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    min-height: 26px;
  }
  & img {
    width: 26px;
    height: 26px;
    object-fit: contain;
  }
`;

/** 变化的百分比，涨绿跌红。说不出来的是「—」 */
export const Change = ({ before, after }: { before: number | null; after: number | null }) => {
  const text = changeText(before, after);
  return <StyledChange $change={text}>{text ?? "—"}</StyledChange>;
};

const itemNote = ({ active, layer, condition }: SchemeItem) => [layer, condition?.on && "已触发", !active && "已停用"].filter(Boolean).join(" · ");

function Items({ title, diff: { added, removed, before, after }, icons }: { title: string; diff: ItemDiff; icons?: boolean }) {
  if (added.length + removed.length === 0) return null;
  const line = (label: string, items: SchemeItem[], isAdded: boolean) =>
    items.length > 0 && (
      <StyledItemLine $added={isAdded}>
        <b>
          {label} {items.length}
        </b>
        <div>
          {items.map((item) => (
            <span key={item.id}>
              {icons && <img src={`${assetsHost}roguelike_topic_itempic/${relicAlterToBasic(item.id)}.png`} alt="" />}
              {[item.name, itemNote(item)].filter(Boolean).join(" · ")}
            </span>
          ))}
        </div>
      </StyledItemLine>
    );
  return (
    <StyledItems>
      <header>
        {title}
        <span>
          {before} 件 → {after} 件
        </span>
      </header>
      {line("新增", added, true)}
      {line("移除", removed, false)}
    </StyledItems>
  );
}

const Rows = ({ title, rows }: { title: string; rows: DiffRow[] }) => (
  <StyledDiffTable>
    <colgroup>
      <col className="w-[36%]" />
      <col />
      <col />
    </colgroup>
    <thead>
      <tr>
        <th scope="col">{title}</th>
        <th scope="col">基准</th>
        <th scope="col">当前</th>
      </tr>
    </thead>
    <tbody>
      {rows.map(([label, before, after]) => (
        <tr key={label}>
          <th scope="row">{label}</th>
          <td>{before ?? "不适用"}</td>
          <td>{after ?? "不适用"}</td>
        </tr>
      ))}
    </tbody>
  </StyledDiffTable>
);

/** 收着的时候写一句：哪几类各变了几处 */
function digest({ relics, mechanics, tables }: SchemeDiff): string {
  const items = (name: string, { added, removed }: ItemDiff) => {
    const counts = [added.length > 0 && `+${added.length}`, removed.length > 0 && `−${removed.length}`].filter(Boolean);
    return counts.length > 0 && `${name} ${counts.join(" ")}`;
  };
  return [items("藏品", relics), items("主题机制", mechanics), ...tables.map(({ title, rows }) => `${title} ${rows.length}`)].filter(Boolean).join(" · ");
}

interface Side {
  scheme: Scheme;
  view: ResultView | null;
  formula: boolean;
}

/** 基准和当前的差别：配置哪里不一样，伤害差多少。`problem` 是当前这一边为什么没有数 */
export function ResultCompare({ base, current, diff, scene, problem }: { base: Side & { view: ResultView }; current: Side; diff: SchemeDiff; scene: string[]; problem?: ReactNode }) {
  const [open, setOpen] = useState(true);
  const [baseOpen, setBaseOpen] = useState(false);
  const [enemyOpen, setEnemyOpen] = useState(false);
  const id = useId();
  const { brief } = base.scheme;
  const [layer, ...where] = brief.stage;
  return (
    <StyledCompare aria-label="方案对比">
      <header>
        <b>方案对比</b>
        {diff.count > 0 ? (
          <StyledLink type="button" aria-expanded={open} aria-controls={id} onClick={() => setOpen(!open)}>
            {diff.count} 项配置差异
            <Chevron open={open} />
          </StyledLink>
        ) : (
          <span>配置相同</span>
        )}
      </header>
      {scene.length > 0 && <StyledWarning>跨场景对比 · {scene.join(" · ")}</StyledWarning>}
      <StyledBase type="button" aria-expanded={baseOpen} onClick={() => setBaseOpen(!baseOpen)}>
        <span>
          基准{"　"}
          {brief.operator} S{brief.skillIndex} · {where.join(" ")} · {brief.enemy} · {base.scheme.relics.length} 藏品
          {base.formula && " · 公式估算"}
        </span>
        <Chevron open={baseOpen} />
      </StyledBase>
      {baseOpen && (
        <StyledBaseMore>
          <div>
            {brief.targets} 目标 · {layer}
          </div>
          <div>
            {base.scheme.operator
              .slice(1)
              .map(({ value }) => value)
              .join(" · ")}
          </div>
          <div>{base.scheme.relics.map(({ name }) => name).join("、") || "无藏品"}</div>
        </StyledBaseMore>
      )}
      <div id={id}>
        {diff.count > 0 &&
          (open ? (
            <>
              <Items title="藏品" diff={diff.relics} icons />
              <Items title="主题机制" diff={diff.mechanics} />
              {diff.tables.map((part) => (
                <Rows key={part.title} {...part} />
              ))}
              {diff.enemy.length > 0 && (
                <>
                  <StyledLink type="button" className="mt-1" style={{ fontSize: 12 }} aria-expanded={enemyOpen} onClick={() => setEnemyOpen(!enemyOpen)}>
                    敌方属性变化 {diff.enemy.length} 项
                    <Chevron open={enemyOpen} />
                  </StyledLink>
                  {enemyOpen && <Rows title="敌方属性" rows={diff.enemy} />}
                </>
              )}
            </>
          ) : (
            <p>{digest(diff)}</p>
          ))}
      </div>
      {problem}
      <StyledMetrics aria-label="伤害对比">
        <thead>
          <tr>
            <th scope="col">伤害指标</th>
            <th scope="col">基准</th>
            <th scope="col">当前</th>
            <th scope="col">变化</th>
          </tr>
        </thead>
        <tbody>
          {compareMetrics(base.view, current.view).map(({ label, before, after }) => (
            <tr key={label}>
              <th scope="row">{label}</th>
              <td>{before === null ? "—" : formatRounded(before)}</td>
              <td>{after === null ? "—" : formatRounded(after)}</td>
              <td>
                <Change before={before} after={after} />
              </td>
            </tr>
          ))}
        </tbody>
      </StyledMetrics>
    </StyledCompare>
  );
}

export const StyledBaseline = styled.div`
  min-height: 36px;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0 10px;
  font-size: 12px;
  color: #b5c3cb;
  & > span:first-child > ${Numeral} {
    margin-left: 4px;
    font-size: 15px;
    color: white;
  }
  & > div {
    margin-left: auto;
    display: flex;
    gap: 14px;
  }
  & > div > button {
    font-size: 12px;
  }
`;
