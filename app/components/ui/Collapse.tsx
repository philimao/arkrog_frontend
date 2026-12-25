import { useId, useState, type ReactNode } from "react";
import { styled } from "styled-components";
import { focusRing } from "./focus-ring";

const StyledCollapse = styled.div`
  background: var(--black-gray);
`;

const StyledHeader = styled.button`
  width: 100%;
  height: 2.75rem;
  padding: 0 1rem;
  display: flex;
  align-items: center;
  gap: 0.625rem;
  font-size: 0.875rem;
  text-align: left;
  cursor: pointer;
  &:hover {
    color: var(--ak-blue);
  }
  ${focusRing()}
  & > b {
    display: flex;
    align-items: center;
    gap: inherit;
  }
  & > svg {
    flex: none;
    margin-left: auto;
    transition: transform 0.2s ease-in-out;
    @media (prefers-reduced-motion: reduce) {
      transition: none;
    }
  }
  &[aria-expanded="true"] > svg {
    transform: rotate(180deg);
  }
`;

const StyledCount = styled.span`
  font-family: "NovecentoWide", sans-serif;
  color: var(--light-mid-gray);
`;

/** 一条能点开的标题，默认收着，收着时不渲染内容。标题里可以放 `Tag` */
export function Collapse({ title, count, children }: { title: ReactNode; count?: number; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const id = useId();
  return (
    <StyledCollapse>
      <StyledHeader type="button" aria-expanded={open} aria-controls={id} onClick={() => setOpen(!open)}>
        <b>{title}</b>
        {count !== undefined && <StyledCount>{count}</StyledCount>}
        <svg aria-hidden width="1rem" height="1rem" viewBox="0 0 16 16" fill="none">
          <path d="M3 6l5 5 5-5" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </StyledHeader>
      {/* 外面这层一直在，`aria-controls` 才指得到东西 */}
      <div id={id} hidden={!open}>
        {open && children}
      </div>
    </StyledCollapse>
  );
}
