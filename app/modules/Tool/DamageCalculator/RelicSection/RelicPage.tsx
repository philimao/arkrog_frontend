import { useState, useEffect, useMemo } from "react";
import { styled } from "styled-components";
import { calculatorStorage } from "~/stores/damageCalculator/localStorage";
import { useDamageCalculatorStore } from "~/stores/damageCalculatorStore";
import { TextInput } from "../layout/parts";
import { getRelicCondition } from "../relics/conditions";
import { useRelicStatuses } from "../scheme/use-scheme";
import TopicSpecTrigger from "../TopicSpecSection/TopicSpecTrigger";
import { BuffTooltip } from "./BuffPanel";
import OperatorHpOption from "./OperatorHpOption";
import { Card, Categories } from "./RelicLibrary";
import { findRelics, NO_FILTER, type RelicFilter } from "./relic-filter";
import { frequentRelics } from "./relic-use";
import { useSelectedRelics } from "./use-selected-relics";

const Page = styled.section`
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 6px;
  font-size: 12px;
  padding-block: 8px;
  header,
  footer,
  & > [aria-label="分类"],
  & > [aria-label="范围"] {
    display: flex;
    align-items: center;
    gap: 5px;
  }
  header button,
  footer button,
  & > [aria-label="范围"] button {
    min-height: 36px;
    white-space: nowrap;
    font-weight: bold;
  }
  header {
    gap: 10px;
  }
  header input {
    font-size: 12px;
    height: 34px;
    padding: 0 6px;
  }
  header b {
    font-size: 16px;
    white-space: nowrap;
  }
  header button:disabled {
    opacity: 0.45;
  }
  footer button,
  & > [aria-label="范围"] button {
    background: #202020;
    flex: 1;
  }
  & > [aria-label="分类"] {
    overflow-x: auto;
    scrollbar-width: none;
  }
  & > [aria-label="分类"] button {
    flex: none;
  }
  & > [aria-label="范围"] button[aria-pressed="true"] {
    background: #eee;
    color: black;
  }
  p {
    padding: 18px 0;
    text-align: center;
    color: var(--light-gray);
  }
`;
const scopes = { frequent: "常用", selected: "已选", layer: "可调数值", condition: "触发条件" };
export default function RelicPage() {
  const topic = useDamageCalculatorStore((s) => s.rogueInput.topic);
  const { difficulty, relics } = useDamageCalculatorStore((s) => s.rogueInput[topic]);
  const wrappers = useDamageCalculatorStore((s) => s.relicWrapperMap[topic]);
  const data = useDamageCalculatorStore((s) => s.relicDataMap[topic]);
  const toggle = useDamageCalculatorStore((s) => s.toggleShowRelics);
  const clear = useDamageCalculatorStore((s) => s.setSelectedIds);
  const open = useDamageCalculatorStore((s) => s.showRelics);
  const [scope, setScope] = useState<keyof typeof scopes>("frequent");
  const [filter, setFilter] = useState(NO_FILTER);
  const [buff, setBuff] = useState(false);
  const [history, setHistory] = useState(() => calculatorStorage.read()?.relicUse);
  useEffect(() => {
    if (!open) setHistory(calculatorStorage.read()?.relicUse);
  }, [open, relics]);
  const settled = useSelectedRelics();
  const statuses = useRelicStatuses();
  const patch = (next: Partial<RelicFilter>) => setFilter((prev) => ({ ...prev, ...next }));
  const context = useMemo(() => ({ topic, difficulty, hasCondition: (id: string) => !!getRelicCondition(data[id]) }), [topic, difficulty, data]);
  const count = useMemo(() => findRelics(wrappers, NO_FILTER, context).length, [context, wrappers]);
  const only = scope === "layer" || scope === "condition" ? scope : "";
  const found = findRelics(wrappers, { ...filter, only }, context);
  const selected = scope === "selected";
  const frequent = scope === "frequent" && !filter.query.trim() && !filter.tags.length;
  const shown = selected ? relics.flatMap((id) => found.find((r) => r.id === id) ?? []) : frequent ? frequentRelics(found, history) : found;
  return (
    <Page aria-label="藏品">
      <header>
        <b>藏品 {relics.length}</b>
        <button type="button" onClick={toggle}>
          藏品库 {count} ›
        </button>
        <TextInput type="search" aria-label="搜索藏品" placeholder="搜索藏品" value={filter.query} onChange={(e) => patch({ query: e.target.value })} />
        <button type="button" disabled={!relics.length} onClick={() => clear([])}>
          清空
        </button>
      </header>
      <OperatorHpOption />
      <div role="group" aria-label="范围">
        {(Object.keys(scopes) as (keyof typeof scopes)[]).map((key) => (
          <button
            type="button"
            key={key}
            aria-pressed={key === scope}
            onClick={() => {
              setScope(key);
              setFilter(NO_FILTER);
            }}
          >
            {scopes[key]}
          </button>
        ))}
      </div>
      <Categories topic={topic} filter={filter} patch={patch} />
      {!shown.length && <p>{frequent ? "暂无常用藏品" : selected && !relics.length ? "尚未选择藏品" : "没有符合的藏品"}</p>}
      {shown.map(({ id }) => (
        <Card key={id} id={id} selected={relics.includes(id)} settled={settled} status={statuses.get(id)} mode={selected ? "selected" : "direct"} />
      ))}
      <footer>
        <TopicSpecTrigger compact />
        <button type="button" aria-expanded={buff} onClick={() => setBuff(!buff)}>
          加成明细 {buff ? "⌃" : "⌄"}
        </button>
      </footer>
      {buff && <BuffTooltip show />}
    </Page>
  );
}
