import { styled } from "styled-components";
import { WarningIcon } from "~/components/Icons";
import { Collapse } from "~/components/ui/Collapse";
import { PHONE } from "~/components/ui/media";
import type { EngineNotice, EnginePublicResult } from "../engine-api/types";
import { assumptionsOf, uncountedOf, uncountedPicks } from "./result-notices";

const StyledUncounted = styled.div`
  padding: 0.625rem 1rem;
  display: flex;
  flex-wrap: wrap;
  /* 标题对着第一行 */
  align-items: flex-start;
  gap: 0.25rem 1rem;
  background: var(--black-gray);
  font-size: 0.875rem;
  line-height: 1.5rem;
  color: var(--light-gray);
  & > b {
    display: inline-flex;
    align-items: center;
    gap: 0.5rem;
    color: var(--warning-yellow);
  }
`;

/** 一条一格，放不下就少摆几列 */
const StyledReasons = styled.div`
  flex: 1 1 20rem;
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(20rem, 100%), 1fr));
  gap: 0.25rem 2rem;
  & > div {
    display: flex;
    gap: 0.75rem;
  }
  & > div > :first-child {
    flex: none;
    max-width: 50%;
    color: white;
  }
  & > div > :last-child {
    color: var(--light-mid-gray);
  }
`;

const StyledList = styled.ul`
  padding: 0 1rem 0.875rem 2.125rem;
  list-style: disc;
  font-size: 0.875rem;
  line-height: 1.5rem;
  color: var(--light-gray);
  ${PHONE} {
    padding-left: 1.75rem;
  }
`;

const Title = () => (
  <b>
    <WarningIcon aria-hidden width="1rem" height="1rem" />
    未计入
  </b>
);

/** 简洁版的「未计入」：只列用户自己选的东西的名字，没有就整条不显示 */
export function UncountedNames({ notices }: { notices: EngineNotice[] }) {
  const names = uncountedPicks(notices);
  if (names.length === 0) return null;
  return (
    <StyledUncounted>
      <Title />
      {names.map((name) => (
        <span key={name}>{name}</span>
      ))}
    </StyledUncounted>
  );
}

/** 详细版的「未计入」：全部列出来，后面跟原因 */
export function UncountedList({ notices }: { notices: EngineNotice[] }) {
  const items = uncountedOf(notices);
  if (items.length === 0) return null;
  return (
    <StyledUncounted>
      <Title />
      <StyledReasons>
        {items.map(({ names, reason }) => (
          <div key={reason}>
            <span>{names.join("、")}</span>
            <span>{reason}</span>
          </div>
        ))}
      </StyledReasons>
    </StyledUncounted>
  );
}

/** 按什么情况算的，默认收着 */
export function Assumptions({ result }: { result: EnginePublicResult }) {
  const lines = assumptionsOf(result);
  if (lines.length === 0) return null;
  return (
    <Collapse title="计算假设" count={lines.length}>
      <StyledList>
        {lines.map((line) => (
          <li key={line}>{line}</li>
        ))}
      </StyledList>
    </Collapse>
  );
}
