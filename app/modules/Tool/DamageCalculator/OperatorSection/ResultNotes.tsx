import { useId, useState, type ReactNode } from "react";
import { styled } from "styled-components";
import { focusRing } from "~/components/ui/focus-ring";
import type { EngineNotice, EnginePublicResult } from "../engine-api/types";
import { Chevron } from "../layout/parts";
import { RELIC_STATE_LABEL, type RelicStatus } from "../relics/status";
import type { SchemeItem } from "../scheme/scheme";
import { assumptionsOf, uncountedOf, uncountedPicks } from "./result-notices";

const StyledFold = styled.div`
  & > button {
    width: 100%;
    min-height: 36px;
    display: flex;
    align-items: center;
    gap: 6px;
    text-align: left;
    font-size: 13px;
    font-weight: 700;
    &:hover {
      color: var(--ak-blue);
    }
    ${focusRing("0px")}
  }
  & > button > small {
    font-size: 12px;
    font-weight: 400;
    color: var(--light-mid-gray);
  }
  & > button > svg {
    margin-left: auto;
  }
`;

/** 能点开的一条，默认收着，收着时不渲染内容 */
export function Fold({ title, note, children }: { title: ReactNode; note?: ReactNode; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const id = useId();
  return (
    <StyledFold>
      <button type="button" aria-expanded={open} aria-controls={id} onClick={() => setOpen(!open)}>
        {title}
        {note && <small>{note}</small>}
        <Chevron open={open} />
      </button>
      <div id={id} hidden={!open}>
        {open && children}
      </div>
    </StyledFold>
  );
}

const StyledList = styled.ul`
  padding: 0 0 8px 18px;
  list-style: disc;
  font-size: 12px;
  line-height: 20px;
  color: var(--light-gray);
`;
/** 按什么情况算的，默认收着 */
export function Assumptions({ result }: { result: EnginePublicResult }) {
  const lines = assumptionsOf(result);
  if (lines.length === 0) return null;
  return (
    <Fold title="计算假设" note={`${lines.length} 条`}>
      <StyledList>
        {lines.map((line) => (
          <li key={line}>{line}</li>
        ))}
      </StyledList>
    </Fold>
  );
}

const StyledReasons = styled.dl`
  padding: 2px 0 8px;
  display: flex;
  flex-direction: column;
  gap: 5px;
  font-size: 12px;
  line-height: 18px;
  & dt {
    color: white;
  }
  & dd {
    color: var(--light-mid-gray);
  }
`;
/** 藏品以外没有算进结果的，后面跟原因。藏品的在 `RelicSummary` 里 */
export function UncountedList({ notices }: { notices: EngineNotice[] }) {
  const items = uncountedOf(notices.filter(({ scope }) => scope !== "relic"));
  if (items.length === 0) return null;
  return (
    <Fold title="未计入" note={`${items.length} 项`}>
      <StyledReasons>
        {items.map(({ names, reason }) => (
          <div key={reason}>
            <dt>{names.join("、")}</dt>
            <dd>{reason}</dd>
          </div>
        ))}
      </StyledReasons>
    </Fold>
  );
}

const StyledNames = styled.p`
  margin-top: 10px;
  font-size: 12px;
  line-height: 18px;
  color: var(--light-mid-gray);
`;
/** 简洁版只写名字：用户自己选的（主题机制、敌人的条件、关卡）里没有算进去的 */
export function UncountedNames({ notices }: { notices: EngineNotice[] }) {
  const names = uncountedPicks(notices.filter(({ scope }) => scope !== "relic"));
  return names.length > 0 && <StyledNames>未计入：{names.join("、")}</StyledNames>;
}

const StyledRelics = styled.div`
  font-size: 12px;
  line-height: 18px;
  color: var(--light-gray);
  & > button {
    min-height: 24px;
    display: inline-flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0 4px;
    &:hover {
      color: var(--ak-blue);
    }
    ${focusRing("2px")}
  }
`;
const StyledState = styled.span<{ $state: RelicStatus["state"] }>`
  color: ${({ $state }) => ($state === "partial" ? "#ffb855" : "#a4aaae")};
`;
const STATES = ["partial", "excluded", "paused"] as const;

/** 带了几件藏品，其中几件没有全算进去。有这样的才能点开，看是哪几件、为什么 */
export function RelicSummary({
  relics,
  statuses,
  onInspect,
  expanded = false,
}: {
  onInspect?: () => void;
  expanded?: boolean;
  relics: SchemeItem[];
  statuses: Map<string, RelicStatus>;
}) {
  const [open, setOpen] = useState(expanded);
  const id = useId();
  if (relics.length === 0) return <StyledRelics>无藏品</StyledRelics>;
  const groups = STATES.map((state) => ({ state, items: relics.filter((relic) => statuses.get(relic.id)?.state === state) })).filter(({ items }) => items.length > 0);
  if (groups.length === 0) return <StyledRelics>{relics.length} 件藏品</StyledRelics>;
  return (
    <StyledRelics>
      <button type="button" aria-expanded={open} aria-controls={id} onClick={onInspect ?? (() => setOpen(!open))}>
        {relics.length} 件藏品
        {groups.map(({ state, items }) => (
          <span key={state}>
            {" · "}
            <StyledState $state={state}>
              {items.length} 件{RELIC_STATE_LABEL[state]}
            </StyledState>
          </span>
        ))}
        <Chevron open={open} />
      </button>
      <div id={id} hidden={!open}>
        <StyledReasons>
          {groups.map(({ state, items }) => (
            <div key={state}>
              {items.map(({ id: relicId, name }) => {
                const reasons = statuses.get(relicId)!.reasons;
                return (
                  <div key={relicId}>
                    <dt>
                      <StyledState $state={state}>{RELIC_STATE_LABEL[state]}</StyledState> {name}
                    </dt>
                    {reasons.length > 0 && <dd>{state === "partial" ? `没有算：${reasons.join("；")}` : reasons.join("；")}</dd>}
                  </div>
                );
              })}
            </div>
          ))}
        </StyledReasons>
      </div>
    </StyledRelics>
  );
}
