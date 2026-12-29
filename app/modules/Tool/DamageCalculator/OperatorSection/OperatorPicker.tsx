import { COMPACT, useCompact } from "../layout/media";
import { useEffect, useMemo, useRef, useState } from "react";
import { css, styled } from "styled-components";
import OperatorAvatar from "~/components/Character/Operator/OperatorAvatar";
import { CloseIcon } from "~/components/Icons";
import { focusRing } from "~/components/ui/focus-ring";
import { Tag } from "~/components/ui/Tag";
import { isUnlocked } from "~/stores/damageCalculator/calcUtils/charUtils";
import { useDamageCalculatorStore } from "~/stores/damageCalculatorStore";
import { useGameDataStore } from "~/stores/gameDataStore";
import { StyledHeading, StyledLink, TextInput } from "../layout/parts";
import { findOperators, isSupported, noteRecent, obtainable, quickOperators, readRecent, type OperatorEntry } from "./operator-list";
import { SkillNotes } from "./SkillNotes";
import { PROFESSION_NAMES } from "./professions";

const StyledTools = styled.div`
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  gap: 14px 6px;
  ${COMPACT} {
    grid-template-columns: auto auto minmax(0, 1fr);
    align-items: center;
    gap: 6px 10px;
    padding-top: 8px;
    & > b {
      font-size: 14px;
    }
    && input {
      height: 34px;
      font-size: 12px;
      padding-inline: 7px;
    }
    & > [aria-label="范围"] {
      grid-column: 1/-1;
    }
    && button {
      height: 34px;
      font-size: 12px;
    }
  }
  & > input {
    height: 40px;
  }
`;

const chip = css<{ $on: boolean }>`
  height: 32px;
  padding: 0 10px;
  font-size: 13px;
  white-space: nowrap;
  background: var(--black-gray);
  color: var(--light-gray);
  &:hover {
    color: var(--ak-blue);
  }
  ${focusRing()}
`;
const StyledRange = styled.button<{ $on: boolean }>`
  ${chip}
  height: 40px;
  font-size: 14px;
  font-weight: 700;
  ${({ $on }) => $on && "&& { background: #eaeae8; color: black; }"}
`;
const StyledProfessions = styled.div`
  grid-column: 1 / -1;
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(56px, 1fr));
  ${COMPACT} {
    grid-template-columns: repeat(5, minmax(0, 1fr));
    button:first-child {
      grid-row: span 2;
      align-self: center;
      white-space: normal;
    }
  }
  gap: 4px;
`;
const StyledProfession = styled.button<{ $on: boolean }>`
  ${chip}
  padding: 0 4px;
  ${({ $on }) => $on && "&& { background: var(--ak-blue); color: black; font-weight: 700; }"}
`;

const StyledTiles = styled.div`
  padding: 14px 0;
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(92px, 1fr));
  gap: 12px;
  ${COMPACT} {
    padding: 6px 0;
    grid-template-columns: repeat(5, minmax(0, 1fr));
    gap: 6px;
    &[data-quick] {
      grid-template-columns: repeat(6, minmax(0, 1fr));
      gap: 4px;
    }
    & > button {
      padding: 0 0 3px;
      gap: 2px;
      font-size: 11px;
      line-height: 16px;
      overflow-wrap: anywhere;
    }
    & > button[aria-pressed="true"] {
      background: var(--ak-blue);
      color: black;
    }
  }
`;
const StyledTile = styled.button<{ $on: boolean }>`
  min-width: 0;
  padding: 6px 6px 8px;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 5px;
  background: ${({ $on }) => ($on ? "#273a3e" : "var(--dark-gray)")};
  box-shadow: ${({ $on }) => ($on ? "inset 0 -3px 0 var(--ak-blue)" : "none")};
  font-size: 13px;
  font-weight: 700;
  line-height: 18px;
  & > img {
    width: 100%;
    max-width: 86px;
    aspect-ratio: 1;
    object-fit: contain;
  }
  & > small {
    font-size: 11px;
    font-weight: 400;
    line-height: 15px;
    color: var(--light-gray);
  }
  &:hover {
    color: var(--ak-blue);
  }
  ${focusRing()}
`;
/** 算不了的单独一组，放在后面 */
const StyledGroup = styled.div`
  padding: 6px 0 0;
  border-top: 1px solid var(--mid-gray);
`;
const StyledEmpty = styled.div`
  padding: 24px 0;
  display: flex;
  align-items: center;
  gap: 12px;
  font-size: 14px;
  color: var(--light-gray);
`;

/** 选干员的列表：搜索、最近使用、职业，下面是头像。没选干员时直接摆在页面上，换干员时放在弹窗里 */
export function OperatorList({ onPicked }: { onPicked?: () => void }) {
  const charList = useDamageCalculatorStore((state) => state.charList);
  const activeCharName = useDamageCalculatorStore((state) => state.activeCharName);
  const setActiveCharName = useDamageCalculatorStore((state) => state.setActiveCharName);
  const { skill_table, uniequip_table } = useGameDataStore();
  const [query, setQuery] = useState("");
  const [professions, setProfessions] = useState<string[]>([]);
  const compact = useCompact();
  const [showJobs, setShowJobs] = useState(false);
  const [recent, setRecent] = useState(readRecent);
  const [onlyRecent, setOnlyRecent] = useState(false);
  const [short, setShort] = useState(false);
  const canShorten = compact && !!activeCharName && !query.trim();
  const quick = canShorten && short;

  const entries = useMemo(
    () =>
      findOperators(obtainable(charList), skill_table, {
        query,
        professions,
        within: onlyRecent ? recent : undefined,
      }),
    [charList, onlyRecent, professions, query, recent, skill_table],
  );

  /** 清单没到之前不知道哪些算得了，先不列，免得列出来又换位置。取不到也照样列 */
  const catalog = useDamageCalculatorStore((state) => state.engineCatalog);
  const ready = useDamageCalculatorStore((state) => !!state.engineCatalog || state.engineState.status !== "waiting" || !!state.activeCharName);
  const [supported, others] = useMemo(() => {
    const known = new Set(entries.filter(({ charData }) => isSupported(charData, catalog)));
    return [entries.filter((entry) => known.has(entry)), entries.filter((entry) => !known.has(entry))];
  }, [catalog, entries]);

  const visible = quick ? quickOperators([...supported, ...others], activeCharName, recent) : entries;
  const pick = ({ charData, skill }: OperatorEntry) => {
    if (charData.name !== activeCharName) setActiveCharName(charData.name, skill_table, uniequip_table);
    noteRecent(charData.name);
    if (compact) setRecent(readRecent());
    if (skill) {
      const store = useDamageCalculatorStore.getState();
      const { unlockCond } = charData.skills[skill.index - 1];
      // 存着的练度还没解锁这个技能：升到能用的那一阶段
      if (!isUnlocked(unlockCond, store.charInput)) store.setPhaseLevel(String(charData.phases.length - 1));
      store.setSkillKey(skill.id);
    }
    onPicked?.();
  };
  const toggle = (profession: string) =>
    setProfessions((before) => (before.includes(profession) ? before.filter((other) => other !== profession) : [...before, profession]));

  const tile = (entry: OperatorEntry) => (
    <StyledTile
      key={`${entry.charData.name}-${entry.skill?.id ?? ""}`}
      type="button"
      $on={entry.charData.name === activeCharName}
      aria-pressed={entry.charData.name === activeCharName}
      onClick={() => pick(entry)}
    >
      <OperatorAvatar name={entry.charData.name} alt="" loading="lazy" />
      {entry.charData.name}
      {quick && others.includes(entry) && <Tag>暂未支持</Tag>}
      {entry.skill && (
        <small>
          S{entry.skill.index} · {entry.skill.name}
        </small>
      )}
    </StyledTile>
  );

  return (
    <>
      <StyledTools>
        {compact && (
          <>
            <b>
              {quick ? "快捷切换" : activeCharName ? "切换干员" : "选择干员"} {visible.length}
            </b>
            <StyledLink type="button" aria-expanded={showJobs} onClick={() => setShowJobs(!showJobs)}>
              职业 {professions.length || ""} {showJobs ? "⌃" : "⌄"}
            </StyledLink>
          </>
        )}
        <TextInput
          type="search"
          autoComplete="off"
          aria-label="搜索干员或技能"
          placeholder="搜索干员 / 技能"
          value={query}
          onChange={(evt) => setQuery(evt.target.value)}
        />
        <div className="flex gap-1.5" role="group" aria-label="范围">
          <StyledRange type="button" $on={!onlyRecent} aria-pressed={!onlyRecent} onClick={() => setOnlyRecent(false)}>
            全部
          </StyledRange>
          <StyledRange type="button" $on={onlyRecent} aria-pressed={onlyRecent} onClick={() => setOnlyRecent(true)}>
            最近使用
          </StyledRange>
          {canShorten && (
            <StyledLink type="button" className="ml-auto px-2" aria-pressed={quick} onClick={() => setShort(!short)}>
              {quick ? "展开全部" : "精简"}
            </StyledLink>
          )}
        </div>
        {(!compact || showJobs) && (
          <StyledProfessions role="group" aria-label="职业">
            <StyledProfession type="button" $on={professions.length === 0} aria-pressed={professions.length === 0} onClick={() => setProfessions([])}>
              不限职业
            </StyledProfession>
            {PROFESSION_NAMES.map(([profession, name]) => (
              <StyledProfession
                key={profession}
                type="button"
                $on={professions.includes(profession)}
                aria-pressed={professions.includes(profession)}
                onClick={() => toggle(profession)}
              >
                {name}
              </StyledProfession>
            ))}
          </StyledProfessions>
        )}
      </StyledTools>
      {!ready ? (
        <StyledEmpty role="status">加载中</StyledEmpty>
      ) : quick && visible.length ? (
        <>
          <StyledTiles data-quick>{visible.map(tile)}</StyledTiles>
          <SkillNotes withFacts skillOnly />
        </>
      ) : entries.length > 0 ? (
        <>
          {supported.length > 0 && <StyledTiles>{supported.map(tile)}</StyledTiles>}
          {others.length > 0 && (
            <>
              <StyledGroup>
                <Tag>暂未支持</Tag>
              </StyledGroup>
              <StyledTiles>{others.map(tile)}</StyledTiles>
            </>
          )}
        </>
      ) : (
        <StyledEmpty>
          暂无干员
          {professions.length > 0 && (
            <StyledLink type="button" onClick={() => setProfessions([])}>
              清除职业
            </StyledLink>
          )}
          {query && (
            <StyledLink type="button" onClick={() => setQuery("")}>
              清除搜索
            </StyledLink>
          )}
        </StyledEmpty>
      )}
    </>
  );
}

const StyledDialog = styled.dialog`
  width: min(650px, calc(100vw - 16px));
  height: min(792px, calc(100dvh - 32px));
  max-width: none;
  max-height: none;
  margin: auto;
  padding: 0;
  overflow: hidden;
  background: #282828;
  color: white;
  &::backdrop {
    background: rgba(0, 0, 0, 0.6);
    backdrop-filter: blur(6px);
  }
  & > div {
    height: 100%;
    display: flex;
    flex-direction: column;
  }
  & > div > :first-child {
    flex: none;
    min-height: 60px;
    padding: 0 20px;
    background: var(--dark-gray);
  }
  & > div > :first-child > h2 {
    font-size: 18px;
  }
  & > div > :last-child {
    flex: 1;
    min-height: 0;
    padding: 0 20px;
    overflow-y: auto;
  }
  /* 列表很长，往下滚时搜索和筛选留在上面 */
  & ${StyledTools} {
    position: sticky;
    top: 0;
    z-index: 1;
    padding: 12px 0;
    background: #282828;
  }
`;
const StyledClose = styled.button`
  width: 38px;
  height: 38px;
  display: flex;
  align-items: center;
  justify-content: center;
  &:hover {
    color: var(--ak-blue);
  }
  ${focusRing()}
`;

/** 换干员的弹窗。用浏览器自带的 `dialog`：焦点圈在里面、按 Esc 关，都不用自己写 */
export function OperatorDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    if (open) dialog.current?.showModal();
    else dialog.current?.close();
  }, [open]);
  return (
    <StyledDialog
      ref={dialog}
      aria-label="选择干员"
      onClose={onClose}
      // 点到弹窗外面时，点的是 `dialog` 自己
      onClick={(evt) => evt.target === dialog.current && onClose()}
    >
      {open && (
        <div>
          <StyledHeading>
            <h2>选择干员</h2>
            <StyledClose type="button" aria-label="关闭" onClick={onClose}>
              <CloseIcon aria-hidden width="1.25rem" height="1.25rem" />
            </StyledClose>
          </StyledHeading>
          <div>
            <OperatorList onPicked={onClose} />
          </div>
        </div>
      )}
    </StyledDialog>
  );
}
