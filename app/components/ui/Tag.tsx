import type { HTMLAttributes } from "react";
import { styled } from "styled-components";

export type TagTone = "neutral" | "warning";

const StyledTag = styled.span<{ $tone: TagTone }>`
  display: inline-block;
  flex: none;
  padding: 0 0.5rem;
  border-radius: 0.25rem;
  font-size: 0.75rem;
  font-weight: 400;
  line-height: 1.25rem;
  white-space: nowrap;
  background: ${({ $tone }) => ($tone === "warning" ? "var(--warning-yellow)" : "var(--mid-gray)")};
  color: ${({ $tone }) => ($tone === "warning" ? "black" : "white")};
`;

/** 状态小标签，跟在标题或数字的名字后面。`warning` 是要留意的（黄底黑字） */
export function Tag({ tone = "neutral", ...props }: { tone?: TagTone } & HTMLAttributes<HTMLSpanElement>) {
  return <StyledTag $tone={tone} {...props} />;
}
