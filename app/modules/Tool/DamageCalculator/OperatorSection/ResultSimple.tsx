import type { ReactNode } from "react";
import { css, styled } from "styled-components";
import { PHONE } from "~/components/ui/media";
import { Tag } from "~/components/ui/Tag";
import { DamageBar, DamageMarks, numeral } from "./result-parts";
import { formatRounded, type ResultView } from "./result-view";

/** 大块旁边的小块有几个。小块多，窄的时候大块自己占一行 */
const StyledTiles = styled.dl<{ $rest: number }>`
  display: grid;
  gap: 0.5rem;
  grid-template-columns: ${({ $rest }) => `repeat(${Math.max($rest, 1)}, minmax(0, 1fr))`};
  & > :first-child {
    grid-column: 1 / -1;
  }
  ${({ $rest }) =>
    $rest > 0 &&
    css`
      @media (width >= ${$rest > 1 ? 1024 : 768}px) {
        grid-template-columns: minmax(0, 2fr) repeat(${$rest}, minmax(0, 1fr));
        & > :first-child {
          grid-column: auto;
        }
      }
    `}
`;

/** 里面的数字按这一块的宽度选字号，所以它是个容器 */
const StyledTile = styled.div`
  container-type: inline-size;
  background: var(--black-gray);
  padding: 1rem;
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  gap: 0.75rem;
  & > dt {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.25rem 0.5rem;
    min-height: 1.25rem;
    font-size: 0.875rem;
    color: var(--light-gray);
  }
  & > dd {
    display: flex;
    flex-direction: column;
    gap: 0.5rem;
  }
`;

const StyledSmallTile = styled(StyledTile)`
  ${PHONE} {
    padding: 0.75rem;
    gap: 0.5rem;
    & > dt {
      font-size: 0.75rem;
    }
  }
`;

/** 数字字体里每个字多宽，单位是字号。没写的是 0.62 */
const WIDTHS: Record<string, number> = { "0": 0.72, "1": 0.48, "4": 0.66, ",": 0.28, "…": 0.8 };
/** 一串数字多宽。取到四分之一，免得每换一个数就多一份样式 */
const widthOf = (text: string) => Math.ceil([...text].reduce((sum, char) => sum + (WIDTHS[char] ?? 0.62), 0) * 4) / 4;

/** 一档字号：放得下（`em` 个字宽）才用 */
const sized = (em: number, rem: number) => css`
  @container (width >= ${em * rem}rem) {
    font-size: ${rem}rem;
  }
`;

/** 大数字：不换行、不截断，放不下就降一档字号。小块里超过 9 个字符的也降，手机上本来就小一档 */
const StyledNumber = styled.span<{ $main: boolean; $em: number; $long: boolean }>`
  ${numeral}
  font-size: 0.875rem;
  line-height: 1.1;
  white-space: nowrap;
  color: ${({ $main }) => ($main ? "var(--ak-blue)" : "white")};
  ${({ $em }) => sized($em, 1.25)}
  ${({ $main, $em, $long }) =>
    $main
      ? css`
          ${sized($em, 1.75)}
          ${sized($em, 4)}
        `
      : !$long &&
        css`
          @media (width >= 768px) {
            ${sized($em, 1.75)}
          }
        `}
`;

/** 占比，取整。不到 1% 的不写成 0% */
const percent = (share: number) => (share < 0.005 ? "<1%" : `${Math.round(share * 100)}%`);

/** 简洁版：一个大数，旁边几个小的。`note` 跟在大数的名字后面 */
export function ResultSimple({ view, note }: { view: ResultView; note: ReactNode }) {
  const [main, ...rest] = view.tiles;
  const numberOf = (value: number, big = false) => {
    const text = formatRounded(value);
    return (
      <StyledNumber $main={big} $em={widthOf(text)} $long={text.length > 9}>
        {text}
      </StyledNumber>
    );
  };
  return (
    <StyledTiles $rest={rest.length}>
      <StyledTile>
        <dt>
          {main.label}
          {view.enemyCount > 1 && <Tag>{view.enemyCount} 个敌人合计</Tag>}
          {note}
        </dt>
        <dd>
          {numberOf(main.value, true)}
          <DamageBar parts={main.parts} thick />
          <DamageMarks parts={main.parts} text={({ share }) => percent(share)} />
        </dd>
      </StyledTile>
      {rest.map(({ key, label, value, parts }) => (
        <StyledSmallTile key={key}>
          <dt>{label}</dt>
          <dd>
            {numberOf(value)}
            <DamageBar parts={parts} />
          </dd>
        </StyledSmallTile>
      ))}
    </StyledTiles>
  );
}
