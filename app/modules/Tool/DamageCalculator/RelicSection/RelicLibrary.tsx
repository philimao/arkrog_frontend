import { COMPACT } from "../layout/media";
import { useEffect, useMemo, useRef, useState, type Dispatch, type SetStateAction } from "react";
import { styled } from "styled-components";
import { useShallow } from "zustand/react/shallow";
import { focusRing } from "~/components/ui/focus-ring";
import ToolSelect from "~/modules/Tool/components/ToolSelect";
import { useUndoToast } from "~/modules/Tool/components/use-undo-toast";
import { useDamageCalculatorStore } from "~/stores/damageCalculatorStore";
import { useGameDataStore } from "~/stores/gameDataStore";
import { DOCK_HEIGHT } from "../layout/media";
import { Chevron, numeral } from "../layout/parts";
import { OutdatedNotice, ResultStatus } from "../OperatorSection/DamageResult";
import { formatRounded, type ResultView } from "../OperatorSection/result-view";
import { Change } from "../OperatorSection/ResultCompare";
import { type CurrentResult, useCurrentResult } from "../OperatorSection/use-current-result";
import { getRelicCondition } from "../relics/conditions";
import { isInactiveAtOperatorHp } from "../relics/operator-hp";
import { relicStatus } from "../relics/status";
import { focusedComparison } from "../scheme/metrics";
import { useRelicStatuses, useScheme } from "../scheme/use-scheme";
import OperatorHpOption from "./OperatorHpOption";
import { RelicCard } from "./RelicCard";
import { findRelics, NO_FILTER, RARITIES, tagsOf, type RelicFilter } from "./relic-filter";
import RelicItem from "./RelicItem";
import { noteRelicUse } from "./relic-use";
import { useSelectedRelics } from "./use-selected-relics";

const StyledLibrary = styled.div`
  position: fixed;
  inset: 0 0 ${DOCK_HEIGHT}px;
  z-index: 101;
  background: #343434;
  ${COMPACT} {
    bottom: 0;
    height: 100dvh;
    && > div {
      padding: 6px 4px calc(8px + env(safe-area-inset-bottom));
      gap: 6px;
      overflow-y: auto;
      overscroll-behavior: contain;
    }
    & > div > * {
      flex-shrink: 0;
    }
  }
  animation: open-library 0.18s ease-out;
  @keyframes open-library {
    from {
      transform: translateY(24px);
      opacity: 0;
    }
  }
  @media (prefers-reduced-motion: reduce) {
    animation: none;
  }
  & > div {
    width: min(1248px, 96vw);
    height: 100%;
    margin: 0 auto;
    padding: 18px 0;
    display: flex;
    flex-direction: column;
    gap: 12px;
  }
`;
const StyledHead = styled.header`
  min-height: 34px;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 4px 16px;
  ${COMPACT} {
    gap: 3px;
    && h2 {
      font-size: 16px;
      margin-right: auto;
    }
    && h2 small {
      margin-left: 6px;
    }
    && button {
      padding: 0 8px;
      min-height: 34px !important;
      font-size: 12px;
    }
  }
  & > h2 {
    font-size: 21px;
    font-weight: 700;
    white-space: nowrap;
    & > small {
      margin-left: 12px;
      font-size: 12px;
      font-weight: 400;
      color: var(--light-mid-gray);
    }
  }
`;
const StyledTrial = styled.div`
  flex: 1;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: center;
  gap: 2px 14px;
  ${COMPACT} {
    flex: 1 0 100%;
    order: 1;
    justify-content: start;
    gap: 4px 7px;
    font-size: 11px;
    & > span:first-child {
      display: none;
    }
    && > b {
      font-size: 15px;
    }
    & > button {
      margin-left: auto;
    }
  }
  font-size: 13px;
  color: var(--light-gray);
  & > b {
    font-family: sans-serif;
    font-weight: 400;
    font-size: 19px;
    color: var(--ak-blue);
  }
`;
const StyledButton = styled.button`
  flex: none;
  min-height: 34px;
  padding: 0 14px;
  display: inline-flex;
  align-items: center;
  gap: 5px;
  font-size: 13px;
  font-weight: 700;
  white-space: nowrap;
  background: var(--dark-gray);
  &:hover:not(:disabled) {
    color: var(--ak-blue);
  }
  &:disabled {
    opacity: 0.4;
    cursor: not-allowed;
  }
  ${focusRing()}
`;
const StyledFilters = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: 8px 18px;
  ${COMPACT} {
    gap: 6px;
    && > div:first-child {
      width: 100%;
      overflow-x: auto;
      flex-wrap: nowrap;
      scrollbar-width: none;
    }
    && > div:last-child {
      min-width: 0;
      flex-basis: 100%;
    }
    & button {
      white-space: nowrap;
      flex: none;
      padding-inline: 7px;
    }
  }
  & > div {
    display: flex;
    flex-wrap: wrap;
    gap: 5px;
  }
  & > div:last-child {
    flex: 1;
    flex-wrap: nowrap;
    min-width: 380px;
  }
  & input {
    flex: 1;
    min-width: 0;
    height: 33px;
    padding: 0 10px;
    background: var(--black-gray);
    font-size: 13px;
    font-weight: 700;
    &:focus {
      outline: 1px solid var(--ak-blue);
      outline-offset: -1px;
    }
  }
`;
const StyledChip = styled.button<{ $on: boolean }>`
  min-width: 45px;
  height: 33px;
  padding: 0 9px;
  font-size: 12px;
  font-weight: 700;
  background: ${({ $on }) => ($on ? "#e9e9e6" : "var(--black-gray)")};
  color: ${({ $on }) => ($on ? "black" : "#e0e0dc")};
  &:hover {
    ${({ $on }) => !$on && "color: var(--ak-blue);"}
  }
  ${focusRing()}
`;
const StyledChosen = styled.div`
  min-height: 56px;
  ${COMPACT} {
    && {
      gap: 5px;
      padding: 0 4px;
    }
    && > button:first-child {
      width: 55px;
    }
    && > div:nth-child(2) {
      overflow-x: auto;
      flex-wrap: nowrap;
      scrollbar-width: thin;
    }
  }
  padding: 6px 10px 6px 0;
  display: flex;
  align-items: center;
  gap: 12px;
  background: #212121;
  & > button:first-child {
    flex: none;
    width: 72px;
    &[aria-pressed="true"] {
      color: var(--ak-blue);
    }
    ${focusRing("0px")}
    text-align: center;
    font-size: 12px;
    font-weight: 700;
    & > b {
      ${numeral}
      display: block;
      font-size: 17px;
    }
  }
  /* 多了就在这一格里滚，不把下面的列表顶下去 */
  & > div:nth-child(2) {
    flex: 1;
    min-width: 0;
    max-height: 104px;
    padding: 6px 4px;
    display: flex;
    flex-wrap: wrap;
    gap: 10px 14px;
    &[data-many] {
      overflow-y: auto;
    }
  }
  & > button:last-child {
    flex: none;
    height: 30px;
    padding: 0 11px;
    font-size: 13px;
    font-weight: 700;
    background: var(--ak-dark-red);
    &:disabled {
      opacity: 0.45;
      cursor: not-allowed;
    }
    ${focusRing("2px")}
  }
`;
const StyledTools = styled.div`
  min-height: 28px;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 4px 18px;
  ${COMPACT} {
    gap: 4px 10px;
    font-size: 12px;
    && > button {
      min-height: 34px;
    }
  }
  font-size: 13px;
  & > button {
    min-height: 28px;
    color: #bfbfbd;
    ${focusRing("2px")}
  }
  & > div {
    display: flex;
    gap: 12px;
    margin-left: auto;
    button {
      min-height: 34px;
      color: var(--light-gray);
      ${focusRing()}
    }
  }
  button[aria-pressed="true"] {
    color: var(--ak-blue);
    font-weight: bold;
    text-decoration: underline 2px;
    text-underline-offset: 7px;
  }
  & > small {
    font-size: 13px;
    color: var(--light-gray);
    @media (width < 480px) {
      display: none;
    }
  }
`;
const StyledCards = styled.div`
  flex: 1;
  min-height: 0;
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(270px, 1fr));
  align-content: start;
  gap: 12px;
  overflow-y: auto;
  overscroll-behavior: contain;
  scrollbar-gutter: stable;
  &[data-dense] {
    grid-template-columns: repeat(auto-fill, minmax(82px, 1fr));
    gap: 6px;
    @media (width < 480px) {
      grid-template-columns: repeat(4, minmax(0, 1fr));
    }
  }
  & > p {
    grid-column: 1/-1;
  }
  ${COMPACT} {
    gap: 6px;
    min-height: min(260px, 45dvh);
    scrollbar-gutter: auto;
    @media (max-height: 540px) {
      flex: none;
      overflow: visible;
    }
  }
`;

const Preview = styled.div`
  flex: none;
  overflow-y: auto;
  max-height: min(170px, 28dvh);
  & > div {
    content-visibility: visible;
  }
`;

/** 从打开藏品库那时候算起，换这几件藏品差了多少 */
function Trial({ current }: { current: CurrentResult }) {
  const scheme = useScheme();
  const { state, ready, settled, computing, retry } = current;
  const captureInputs = useDamageCalculatorStore((store) => store.captureInputs);
  const undoToast = useUndoToast();
  const relics = useDamageCalculatorStore((store) => store.relicWrapperMap[store.rogueInput.topic]);
  const selected = useDamageCalculatorStore((store) => store.rogueInput[store.rogueInput.topic].relics);
  /** 打开时的样子 */
  const [start] = useState(() => ({ restore: captureInputs(), relics, selected }));
  const touched = start.relics !== relics || start.selected !== selected;
  /** 打开时的结果。那时候还没算完的，趁还没动过补上 */
  const [before, setBefore] = useState<ResultView | null>(settled && ready ? ready.view : null);
  useEffect(() => {
    if (!before && settled && ready && !touched) setBefore(ready.view);
  }, [before, ready, settled, touched]);

  const reset = () => {
    const undo = captureInputs();
    start.restore();
    undoToast("已还原", undo);
  };
  const restored = useDamageCalculatorStore((s) => s.restored);
  const restoreButton = (
    <StyledButton type="button" disabled={!touched} onClick={reset} style={{ minHeight: 26 }}>
      还原
    </StyledButton>
  );
  if (!scheme)
    return (
      <StyledTrial>
        <OutdatedNotice trial />
        {restored && "选择干员后查看伤害"}
        {restoreButton}
      </StyledTrial>
    );
  const { brief } = scheme;
  const metric = focusedComparison(before, ready?.view ?? null, current.metric);
  // 中文标签沿用界面字体，英文单位和数值一起排版。
  const hasDps = metric.label.endsWith("DPS");
  const label = hasDps ? metric.label.slice(0, -3) : metric.label + " ";
  const text = (value: number | null) => (value === null ? "—" : formatRounded(value));
  return (
    <StyledTrial>
      <span>
        {brief.operator} S{brief.skillIndex}
        {"　"}
        {brief.enemy} × {brief.targets}
      </span>
      <span>试选前 {text(metric.before)}</span>
      <b>
        {label}
        <span className="yyj-gsf">{hasDps && "DPS "}{text(metric.after)}</span>
      </b>
      <Change before={metric.before} after={settled ? metric.after : null} />
      {ready?.formula && <span style={{ color: "var(--warning-yellow)" }}>公式估算</span>}
      <ResultStatus state={state} computing={computing} retry={retry} />
      {restoreButton}
      <OutdatedNotice trial />
    </StyledTrial>
  );
}

export function Categories({ topic, filter, patch }: { topic: string; filter: RelicFilter; patch: (next: Partial<RelicFilter>) => void }) {
  const tags = tagsOf(topic);
  const picked = filter.tags.filter((tag) => tags.includes(tag));
  const toggleTag = (tag: string) => patch({ tags: picked.includes(tag) ? picked.filter((other) => other !== tag) : [...picked, tag] });
  return (
    <div role="group" aria-label="分类">
      <StyledChip type="button" $on={picked.length === 0} aria-pressed={picked.length === 0} onClick={() => patch({ tags: [] })}>
        全部
      </StyledChip>
      {tags.map((tag) => (
        <StyledChip key={tag} type="button" $on={picked.includes(tag)} aria-pressed={picked.includes(tag)} onClick={() => toggleTag(tag)}>
          {tag}
        </StyledChip>
      ))}
    </div>
  );
}

function Library({ current, filter, setFilter }: { current: CurrentResult; filter: RelicFilter; setFilter: Dispatch<SetStateAction<RelicFilter>> }) {
  const toggleShowRelics = useDamageCalculatorStore((state) => state.toggleShowRelics);
  const setSelectedIds = useDamageCalculatorStore((state) => state.setSelectedIds);
  const topic = useDamageCalculatorStore((state) => state.rogueInput.topic);
  const difficulty = useDamageCalculatorStore((state) => state.rogueInput[state.rogueInput.topic].difficulty);
  const wrappers = useDamageCalculatorStore(useShallow((state) => state.relicWrapperMap[state.rogueInput.topic]));
  const data = useDamageCalculatorStore((state) => state.relicDataMap[state.rogueInput.topic]);
  const selectedIds = useDamageCalculatorStore(useShallow((state) => state.rogueInput[state.rogueInput.topic].relics));
  const topics = useGameDataStore((store) => store.topics);
  const settled = useSelectedRelics();
  const statuses = useRelicStatuses();
  const [dense, setDense] = useState(false);
  const [inspected, setInspected] = useState("");
  const [owned, setOwned] = useState(false);
  const patch = (next: Partial<RelicFilter>) => setFilter((now) => ({ ...now, ...next }));

  const found = useMemo(
    () => findRelics(wrappers, filter, { topic, difficulty, hasCondition: (id) => !!getRelicCondition(data[id]) }),
    [data, difficulty, filter, topic, wrappers],
  );

  const shown = owned ? found.filter(({ id }) => selectedIds.includes(id)) : found;
  const preview = shown.find(({ id }) => id === inspected) ?? shown[0];
  const cards = useRef<HTMLDivElement>(null);
  useEffect(() => {
    cards.current?.scrollTo(0, 0);
  }, [filter, owned]);

  // 打开时焦点进来，按 Esc 收起；收起时记下这一趟新带上了哪几件
  const panel = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const ids = () => {
      const { rogueInput } = useDamageCalculatorStore.getState();
      return rogueInput[rogueInput.topic].relics;
    };
    const before = ids();
    const trigger = document.activeElement;
    panel.current?.focus({ preventScroll: true });
    return () => {
      noteRelicUse(before, ids());
      if (trigger instanceof HTMLElement && trigger.isConnected) trigger.focus({ preventScroll: true });
    };
  }, []);

  const toggleOnly = (only: RelicFilter["only"]) => patch({ only: filter.only === only ? "" : only });
  return (
    <StyledLibrary ref={panel} role="dialog" aria-label="藏品库" tabIndex={-1} onKeyDown={(evt) => evt.key === "Escape" && !evt.defaultPrevented && toggleShowRelics()}>
      <div>
        <StyledHead>
          <h2>
            藏品<small>{topics?.[topic]?.name}</small>
          </h2>
          <Trial current={current} />
          <StyledButton type="button" onClick={toggleShowRelics}>
            返回配置
            <Chevron />
          </StyledButton>
        </StyledHead>
        <StyledFilters>
          <Categories topic={topic} filter={filter} patch={patch} />
          <div>
            <input
              type="search"
              autoComplete="off"
              aria-label="搜索藏品"
              placeholder="搜索名称 / 拼音 / 效果"
              value={filter.query}
              onChange={(evt) => patch({ query: evt.target.value })}
            />
            <ToolSelect
              aria-label="价值"
              className="w-[104px] flex-none"
              array={[["", "价值"], ...RARITIES]}
              getKey={([rarity]) => rarity || "all"}
              getValue={([, name]) => name}
              selectedKeys={[filter.rarity || "all"]}
              onChange={(evt) => patch({ rarity: evt.target.value === "all" ? "" : evt.target.value })}
              classNames={{
                trigger: "h-[33px] min-h-[33px] bg-black-gray data-[hover=true]:bg-black-gray",
                value: "text-[13px] font-bold",
                popoverContent: "rounded-none",
                listbox: "rounded-none",
              }}
            />
            <StyledButton
              type="button"
              style={{ minHeight: 33 }}
              disabled={filter === NO_FILTER && !owned}
              onClick={() => {
                setFilter(NO_FILTER);
                setOwned(false);
              }}
            >
              重置筛选
            </StyledButton>
          </div>
        </StyledFilters>
        <StyledChosen>
          <button type="button" aria-pressed={owned} onClick={() => setOwned(!owned)}>
            <b>{selectedIds.length}</b>
            已选藏品
          </button>
          <div data-many={selectedIds.length > 30 || undefined}>
            {selectedIds
              .flatMap((id) => wrappers[id] ?? [])
              .map((wrapper) => (
                <RelicItem key={wrapper.id} relicWrapper={wrapper} editable />
              ))}
          </div>
          <button type="button" disabled={!selectedIds.length} onClick={() => setSelectedIds([])}>
            清空
          </button>
        </StyledChosen>
        <OperatorHpOption />
        <StyledTools>
          <button type="button" aria-pressed={!filter.hideUseless} onClick={() => patch({ hideUseless: false })}>
            显示全部
          </button>
          <button type="button" aria-pressed={filter.hideUseless} onClick={() => patch({ hideUseless: true })}>
            隐藏无关
          </button>
          <button type="button" aria-pressed={filter.only === "layer"} onClick={() => toggleOnly("layer")}>
            可调数值
          </button>
          <button type="button" aria-pressed={filter.only === "condition"} onClick={() => toggleOnly("condition")}>
            触发条件
          </button>
          <small>{shown.length} 件</small>
          <div role="group" aria-label="藏品布局">
            <button type="button" aria-pressed={!dense} onClick={() => setDense(false)}>
              列表
            </button>
            <button type="button" aria-pressed={dense} onClick={() => setDense(true)}>
              集中
            </button>
          </div>
        </StyledTools>
        <StyledCards ref={cards} data-dense={dense || undefined}>
          {shown.length === 0 && <p>{owned && !selectedIds.length ? "尚未选择藏品" : "没有符合的藏品"}</p>}
          {shown.map(({ id }) => (
            <Card
              key={id}
              id={id}
              selected={selectedIds.includes(id)}
              status={statuses.get(id)}
              settled={settled}
              mode={dense ? "dense" : undefined}
              onInspect={setInspected}
            />
          ))}
        </StyledCards>
        {dense && preview && (
          <Preview aria-label="藏品说明">
            <Card key={preview.id} id={preview.id} selected={selectedIds.includes(preview.id)} status={statuses.get(preview.id)} settled={settled} mode="preview" />
          </Preview>
        )}
      </div>
    </StyledLibrary>
  );
}

/** 把一件藏品的数据和状态拼好交给卡片 */
export function Card({
  id,
  selected,
  status,
  settled,
  mode,
  onInspect,
}: {
  mode?: "direct" | "selected" | "dense" | "preview";
  onInspect?: (id: string) => void;
  id: string;
  selected: boolean;
  status: ReturnType<typeof relicStatus>;
  settled: ReturnType<typeof useSelectedRelics>;
}) {
  const data = useDamageCalculatorStore((state) => state.relicDataMap[state.rogueInput.topic][id]);
  const wrapper = useDamageCalculatorStore((state) => state.relicWrapperMap[state.rogueInput.topic][id]);
  const relic = useMemo(() => ({ ...data, ...wrapper }), [data, wrapper]);
  const own = useMemo(() => relicStatus(relic), [relic]);
  return (
    <RelicCard mode={mode} onInspect={onInspect} relic={relic} selected={selected} status={selected ? status : own} inactive={isInactiveAtOperatorHp(relic, settled)} />
  );
}

/** 藏品库：从底栏打开，盖住配置，底栏还在。筛选的条件收起以后还留着 */
export default function RelicLibrary() {
  const open = useDamageCalculatorStore((state) => state.showRelics);
  const [filter, setFilter] = useState(NO_FILTER);
  // 等待从配置变化时开始算，打开藏品库不能重新等一轮。
  const current = useCurrentResult();
  return open && <Library current={current} filter={filter} setFilter={setFilter} />;
}
