import type { ReactNode } from "react";
import { styled } from "styled-components";
import { Tag } from "~/components/ui/Tag";
import type { EnemyAbility } from "~/types/gameData";

const StyledAbilities = styled.div`
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
  padding: 1rem;
  background: var(--black-gray-70);
  font-size: 0.875rem;
  line-height: 1.43;
`;

const StyledTitle = styled.div`
  font-weight: 700;
  color: var(--light-gray);
  &:not(:first-child) {
    margin-top: 0.5rem;
  }
`;

const StyledAbility = styled.div`
  display: flex;
  align-items: start;
  gap: 0.5rem;
  padding: 0.5rem 0.75rem;
  background: var(--black-gray);
  /* 原文里有换行 */
  white-space: pre-line;
  & > :first-child {
    flex: 1;
    min-width: 0;
  }
`;

/**
 * 原文里只有 `<@样式>…</>`、`<$术语>…</>` 是标记，加粗，标记本身去掉；
 * `<乌萨斯平民>` 这样的是原文自己的尖括号，照样显示。
 */
export function parseAbilityText(text: string): ReactNode[] {
  return text
    .split(/<[@$][^>]*>([^<]*)<\/>/)
    .map((part, index) => (index % 2 ? <strong key={index}>{part}</strong> : part))
    .filter((part) => part !== "");
}

/** 图鉴里写的机制。没有的整块不显示 */
export default function EnemyAbilities({ abilities }: { abilities?: EnemyAbility[] }) {
  if (!abilities?.length) return null;
  return (
    <StyledAbilities>
      {abilities.map(({ text, textFormat }, index) =>
        textFormat === "TITLE" ? (
          <StyledTitle key={index}>{parseAbilityText(text)}</StyledTitle>
        ) : (
          <StyledAbility key={index}>
            <div>{parseAbilityText(text)}</div>
            {textFormat === "SILENCE" && <Tag>可沉默</Tag>}
          </StyledAbility>
        ),
      )}
    </StyledAbilities>
  );
}
