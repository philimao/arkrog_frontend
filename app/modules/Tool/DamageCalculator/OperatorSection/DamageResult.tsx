import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { toast } from "react-toastify";
import { styled } from "styled-components";
import { CopyIcon } from "~/components/Icons";
import { focusRing } from "~/components/ui/focus-ring";
import { HelpTip } from "~/components/ui/HelpTip";
import { Tag } from "~/components/ui/Tag";
import { useUndoToast } from "~/modules/Tool/components/use-undo-toast";
import type { Baseline } from "~/stores/damageCalculator/calcTypes";
import { useDamageCalculatorStore } from "~/stores/damageCalculatorStore";
import { usePageUpdate } from "../layout/use-page-update";
import { NARROW_RAIL, usePhone } from "../layout/media";
import { numeral, StyledHeading, StyledLink } from "../layout/parts";
import { copyText } from "../scheme/copy-text";
import { diffSchemes, sceneChanges } from "../scheme/diff";
import { summaryMetrics, focusedComparison, isSameKind, type Metric } from "../scheme/metrics";
import type { Scheme } from "../scheme/scheme";
import { useRelicStatuses, useScheme } from "../scheme/use-scheme";
import { assumptionsOf } from "./result-notices";
import { Numeral } from "./result-parts";
import type { ResultState } from "./result-state";
import { blankView, formatRounded, PENDING_VIEW } from "./result-view";
import { Change, ResultCompare, StyledBaseline } from "./ResultCompare";
import { DetailMain, DetailPhases } from "./ResultDetail";
import { Assumptions, Fold, RelicSummary, UncountedList, UncountedNames } from "./ResultNotes";
import { ResultSimple, TargetBars } from "./ResultSimple";
import { useCurrentResult, type CurrentResult } from "./use-current-result";

/**
 * 伤害结果，简洁、详细两版，和锁定对比。主要的数是后端算的；给不出数、公式有数时摆公式的，标上「公式估算」。
 * 现在是什么情况见 `result-state.ts`，结果怎么换成一行一行的数见 `result-view.ts`，这里只管摆
 */

const Summary = styled.section`
  font-size: 12px;
  line-height: 1.45;
  header,
  footer {
    display: flex;
    align-items: center;
    gap: 10px;
  }
  header b,
  footer > div {
    flex: 1;
  }
  footer {
    color: var(--light-gray);
  }
  button {
    min-height: 32px;
    font-size: 12px;
  }
  [aria-label="伤害摘要"] {
    display: flex;
    flex-wrap: wrap;
    gap: 0 8px;
    button {
      flex: 1 0 auto;
      text-align: left;
      padding: 3px 0;
      ${focusRing("1px")}
    }
    small {
      display: block;
      color: #ccc;
      font-size: 11px;
      font-weight: bold;
    }
    strong {
      ${numeral}
      font-size: 19px;
      line-height: 26px;
    }
    button[aria-pressed="true"] strong {
      color: var(--ak-blue);
      letter-spacing: -0.0037em;
      font-size: 22px;
    }
    button:disabled {
      cursor: default;
    }
  }
`;

const MetricTabs = styled.div`
  display: flex;
  margin: 0 0 10px;
  padding: 3px;
  background: var(--black-gray);
  button {
    flex: 1;
    height: 34px;
    font-size: 13px;
    font-weight: bold;
    color: var(--light-gray);
    ${focusRing("1px")}
  }
  button[aria-pressed="true"] {
    background: var(--mid-gray);
    color: white;
  }
  button:disabled {
    opacity: 0.5;
    cursor: not-allowed;
  }
`;
const metricNames = { main: "合计输出", target: "主目标", skillTotal: "技能爆发" };

/** 与复制、锁定对比共用方案字段，窄屏只在两个条件之间折行。 */
function TargetSummary({ scheme, targets, phone = false }: { scheme: Scheme; targets: number; phone?: boolean }) {
  const conditions = scheme.operator.filter(({ key }) => key === "thoughtLoad" || key === "candleHolder" || key === "dygmnyTile");
  return (
    <>
      {phone && (conditions.length ? <br /> : " · ")}
      <span className="whitespace-nowrap">{targets} 目标</span>
      {conditions.map(({ key, label, value }) => (
        <span key={key} className="whitespace-nowrap">
          {" / "}{key === "thoughtLoad" ? `思维${value}` : `${label} ${value}`}
        </span>
      ))}
    </>
  );
}

function PositionButton() {
  const top = useDamageCalculatorStore((s) => s.summaryTop);
  const setTop = useDamageCalculatorStore((s) => s.setSummaryTop);
  return (
    <StyledLink type="button" onClick={() => setTop(!top)}>
      {top ? "⌄ 置底" : "⌃ 置顶"}
    </StyledLink>
  );
}

const StyledPanel = styled.section`
  &.calculator-detail {
    --panel-side: 14px;
    position: fixed;
    inset: 54px 0 0;
    height: calc(100dvh - 54px);
    & ${StyledHeading} {
      gap: 6px;
      flex-wrap: wrap;
    }
    & ${StyledHeading} > h2 {
      gap: 5px;
    }
    overflow-y: auto;
    overscroll-behavior: contain;
    padding-bottom: calc(18px + env(safe-area-inset-bottom));
  }
  --panel-side: 24px;
  padding: 0 var(--panel-side) 18px;
  background: #202020;
  ${NARROW_RAIL} {
    --panel-side: 16px;
  }
`;
/** 往下滚的时候标题和基准留在上面 */
const StyledPin = styled.div`
  position: sticky;
  top: 0;
  z-index: 2;
  margin: 0 calc(-1 * var(--panel-side));
  padding: 6px var(--panel-side) 4px;
  background: #202020;
  @media (height <= 540px) {
    padding-block: 2px;
    & ${StyledHeading} {
      min-height: 38px;
    }
  }
`;
const StyledTabs = styled.div`
  display: flex;
  gap: 18px;
  white-space: nowrap;
  ${NARROW_RAIL}, (width < 380px) {
    gap: 10px;
  }
  & > button {
    min-height: 34px;
    font-size: 13px;
    color: #a8a9a8;
    ${focusRing("2px")}
  }
  & > button[aria-pressed="true"] {
    font-weight: 700;
    color: var(--ak-blue);
  }
`;
const StyledLock = styled.button<{ $on: boolean }>`
  && {
    margin-left: 6px;
  }
  width: 102px;
  height: 34px;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  font-size: 13px;
  font-weight: 700;
  white-space: nowrap;
  background: ${({ $on }) => ($on ? "#1f3b44" : "#ecece9")};
  color: ${({ $on }) => ($on ? "var(--ak-blue)" : "black")};
  &:disabled {
    opacity: 0.4;
    cursor: not-allowed;
  }
  ${NARROW_RAIL}, (width < 380px) {
    width: 70px;
    & > svg {
      display: none;
    }
  }
  ${focusRing("2px")}
`;
const StyledContext = styled.div`
  margin: 4px 0 12px;
  @media (height <= 540px) {
    margin: 0 0 4px;
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 0 8px;
    & > p {
      order: 1;
      width: 100%;
    }
  }
  & > b {
    font-size: 16px;
    line-height: 24px;
  }
  & > p {
    display: flex;
    flex-wrap: wrap;
    gap: 0 10px;
    font-size: 12px;
    line-height: 20px;
    color: var(--light-gray);
  }
  & > p > em {
    font-style: normal;
    font-weight: 700;
    color: white;
  }
`;
const StyledStatus = styled.div`
  min-height: 24px;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 2px 8px;
  font-size: 13px;
  color: var(--light-gray);
`;
const StyledNotice = styled.div`
  margin: 4px 0;
  padding: 6px 10px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  background: #493a29;
  font-size: 13px;
  color: #ffd192;
`;
const StyledFoot = styled.footer`
  margin-top: 12px;
  & > button {
    height: 36px;
    margin: 8px 0 0 auto;
    padding: 0 12px;
    display: flex;
    align-items: center;
    gap: 7px;
    font-size: 12px;
    font-weight: 700;
    background: #383838;
    &:hover:not(:disabled) {
      color: var(--ak-blue);
    }
    &:disabled {
      opacity: 0.4;
      cursor: not-allowed;
    }
    ${focusRing("2px")}
  }
`;

const LockIcon = () => (
  <svg aria-hidden width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
    <path d="M5 11h14v10H5zM8 11V7a4 4 0 0 1 8 0v4" />
  </svg>
);

/** 换掉基准以后，多久之内能撤销 */
const REPLACED_MS = 4500;

/** 当前这一边为什么没有数，写在对比里 */
const missingReason = (state: ResultState): string | undefined =>
  ({
    ready: undefined,
    pending: undefined,
    failed: "当前方案计算失败，无法计算伤害差异",
    outdated: "刷新页面后才能计算伤害差异",
    unsupported: state.kind === "unsupported" && state.noDamage ? "当前技能不造成伤害，无法计算伤害差异" : "当前方案暂未支持，无法计算伤害差异",
  })[state.kind];

/** 没有数的时候为什么没有：在算、没有算出来、算不了。只占一处，跟在指标的名字后面 */
export function ResultStatus({ state, computing, retry }: Pick<CurrentResult, "state" | "computing" | "retry">) {
  if (computing) return <span role="status">计算中</span>;
  if (state.kind === "failed")
    return (
      <span role="status" className="inline-flex items-center gap-1.5">
        计算失败 ·
        <StyledLink type="button" onClick={retry} style={{ color: "var(--ak-blue)", minHeight: 0 }}>
          重试
        </StyledLink>
        <HelpTip text={state.reason} />
      </span>
    );
  if (state.kind === "unsupported")
    return (
      <>
        <Tag>{state.noDamage ? "没有伤害" : "暂未支持"}</Tag>
        {!state.noDamage && <HelpTip text={state.reason} />}
      </>
    );
  return null;
}

/** 新版可用时照常操作，版本不兼容时只留刷新入口。 */
export function OutdatedNotice({ trial = false }: { trial?: boolean }) {
  const library = useDamageCalculatorStore((s) => s.showRelics);
  const blocked = useDamageCalculatorStore((s) => s.engineState.status === "outdated");
  const updated = usePageUpdate();
  if ((!trial && library) || (!blocked && !updated)) return null;
  return (
    <StyledNotice role="status">
      {blocked ? "版本已更新，请刷新后继续计算" : "发现新版本，刷新后生效"}
      <StyledLink type="button" onClick={() => location.reload()}>
        刷新
      </StyledLink>
    </StyledNotice>
  );
}

function useComparison(scheme: Scheme, ready: CurrentResult["ready"], metric: Metric["key"]) {
  const captureInputs = useDamageCalculatorStore((state) => state.captureInputs);
  const baseline = useDamageCalculatorStore((state) => state.baseline);
  const setBaseline = useDamageCalculatorStore((state) => state.setBaseline);
  const undoToast = useUndoToast();

  /** 刚换掉的那一份基准，一会儿之内能撤销 */
  const [replaced, setReplaced] = useState<Baseline | null>(null);
  useEffect(() => {
    if (!replaced) return;
    const timer = setTimeout(() => setReplaced(null), REPLACED_MS);
    return () => clearTimeout(timer);
  }, [replaced]);

  const diff = useMemo(() => baseline && diffSchemes(baseline.scheme, scheme), [baseline, scheme]);
  const scene = baseline ? [...sceneChanges(baseline.scheme, scheme), ...(ready && !isSameKind(baseline, ready) ? ["统计口径变化"] : [])] : [];
  const mainMetric = baseline && focusedComparison(baseline.view, ready?.view ?? null, metric);

  const lock = () => {
    if (!ready) return;
    setReplaced(baseline);
    setBaseline({
      scheme,
      view: ready.view,
      formula: ready.formula,
      restore: captureInputs(),
    });
  };
  const restore = () => {
    const undo = captureInputs();
    baseline?.restore();
    undoToast("已恢复基准", undo);
  };
  const unlock = () => {
    setBaseline(null);
    setReplaced(null);
  };
  const undoReplace = () => {
    setBaseline(replaced);
    setReplaced(null);
  };
  return {
    baseline,
    mainMetric,
    scene,
    diff,
    replaced,
    lock,
    unlock,
    undoReplace,
    restore,
  };
}

function Result({ scheme }: { scheme: Scheme }) {
  const { state, ready, settled, metric, computing, result, formula, retry } = useCurrentResult();
  const phone = usePhone();
  const [page, setPage] = useState<"summary" | "detail" | "relics">("summary");
  const savedDetail = useDamageCalculatorStore((s) => s.resultView === "detail");
  const [phoneDetail, setPhoneDetail] = useState(true);
  const detail = phone ? phoneDetail : savedDetail;
  const setMetric = useDamageCalculatorStore((s) => s.setPreferredMetric);
  const setResultView = useDamageCalculatorStore((s) => s.setResultView);
  const statuses = useRelicStatuses();
  const { baseline, mainMetric, scene, diff, replaced, lock, unlock, undoReplace, restore } = useComparison(scheme, settled ? ready : null, metric);
  /** 没有数的时候照上一次的样子摆 */
  const last = useRef(PENDING_VIEW);
  useEffect(() => {
    if (ready) last.current = ready.view;
  }, [ready]);
  const view = ready?.view ?? blankView(last.current);

  const copy = async () => {
    if (!ready || !settled) return;
    const text = copyText(scheme, ready.view, {
      formula: ready.formula,
      assumptions: !ready.formula && result ? assumptionsOf(result) : [],
    });
    try {
      await navigator.clipboard.writeText(text);
      toast.success("已复制");
    } catch (error) {
      console.error(error);
      toast.error("复制失败");
    }
  };

  const reason = missingReason(state);
  const problem: ReactNode = reason && <StyledNotice>{reason}</StyledNotice>;
  const note = (
    <>
      {ready && view.mode && <Tag tone={view.mode.tone}>{view.mode.text}</Tag>}
      {ready?.formula && (
        <>
          <Tag tone="warning">公式估算</Tag>
          {/* 公式只算一个敌人，选了几个的要标明 */}
          {scheme.brief.targets > 1 && <Tag>1 个敌人</Tag>}
          {ready.reason && <HelpTip text={ready.reason} />}
        </>
      )}
      <ResultStatus state={state} computing={computing} retry={retry} />
    </>
  );
  /** 后端算了的才有「未计入」和假设 */
  const facts = ready && !ready.formula && result ? result : null;
  const { brief } = scheme;
  const comparison = baseline && mainMetric && (
    <StyledBaseline>
      <span>
        基准 {(!phone || page !== "summary") && mainMetric.label}
        {baseline.formula && " · 公式估算"}
        <Numeral>{mainMetric.before === null ? "—" : formatRounded(mainMetric.before)}</Numeral>
      </span>
      {scene.length > 0 ? <span style={{ color: "#ffc881" }}>{phone ? "跨场景" : "跨场景对比"}</span> : <Change {...mainMetric} />}
      <div>
        {replaced ? (
          <>
            <span role="status">基准已替换</span>
            <StyledLink type="button" onClick={undoReplace}>
              撤销
            </StyledLink>
          </>
        ) : (
          <>
            <StyledLink type="button" disabled={!diff?.count} onClick={restore}>
              恢复基准
            </StyledLink>
            <StyledLink type="button" disabled={!diff?.count || !settled} onClick={lock}>
              替换基准
            </StyledLink>
          </>
        )}
        {phone && page === "summary" && (
          <StyledLink type="button" onClick={unlock}>
            解除
          </StyledLink>
        )}
      </div>
    </StyledBaseline>
  );
  const targets = ready?.formula ? 1 : brief.targets;
  const metrics = summaryMetrics(view, targets);
  const summaryFocus = useRef<HTMLElement | null>(null);
  const showPage = (next: "summary" | "detail" | "relics") => {
    if (next === "summary") {
      requestAnimationFrame(() => summaryFocus.current?.focus({ preventScroll: true }));
    } else {
      summaryFocus.current = document.activeElement as HTMLElement;
      setPhoneDetail(true);
    }
    setPage(next);
  };
  const summary = phone && (
    <Summary inert={page !== "summary"} style={{ visibility: page === "summary" ? "visible" : "hidden" }}>
      <header>
        <b>
          {brief.operator} S{brief.skillIndex} 对 {brief.enemy}
          <TargetSummary scheme={scheme} targets={targets} phone />
        </b>
        <PositionButton />
        <StyledLink type="button" onClick={() => showPage("detail")}>
          {baseline ? "查看对比" : "详细结果"} ›
        </StyledLink>
      </header>
      {page === "summary" && <OutdatedNotice />}
      <div className="flex items-center flex-wrap gap-1">{note}</div>
      <div role="group" aria-label="伤害摘要">
        {metrics.map(({ key, label, value }) => (
          <button key={key} type="button" aria-pressed={key === metric} disabled={value === null} onClick={() => setMetric(key)}>
            <small>{label}</small>
            <strong>{value === null ? "—" : formatRounded(value)}</strong>
          </button>
        ))}
      </div>
      {comparison || (
        <footer>
          <div>
            {brief.stage.join(" · ")}
            <RelicSummary relics={scheme.relics} statuses={statuses} onInspect={() => showPage("relics")} />
          </div>
          <StyledLink type="button" disabled={!settled} onClick={lock}>
            <LockIcon />
            锁定对比
          </StyledLink>
        </footer>
      )}
    </Summary>
  );
  if (phone && page === "summary") return summary;

  return (
    <>
      {summary}
      <StyledPanel
        className={phone ? "calculator-detail" : undefined}
        aria-label="伤害结果"
        onKeyDown={(event) => {
          if (phone && event.key === "Escape" && !event.defaultPrevented) showPage("summary");
        }}
      >
        <StyledPin>
          {phone && (
            <div className="flex justify-between">
              <StyledLink type="button" autoFocus onClick={() => showPage("summary")}>
                ‹ 返回配置
              </StyledLink>
              <StyledLink type="button" disabled={!settled} onClick={copy}>
                复制结果
              </StyledLink>
            </div>
          )}
          <StyledHeading>
            <h2>
              伤害结果<Tag style={{ alignSelf: "center" }}>内测</Tag>
            </h2>
            <StyledTabs role="group" aria-label="结果的详略">
              {(["simple", "detail"] as const).map((mode) => (
                <button
                  key={mode}
                  type="button"
                  aria-pressed={detail === (mode === "detail")}
                  onClick={() => (phone ? setPhoneDetail(mode === "detail") : setResultView(mode))}
                >
                  {mode === "detail" ? "详细" : "简洁"}
                </button>
              ))}
            </StyledTabs>
            <StyledLock type="button" $on={!!baseline} disabled={!baseline && !settled} onClick={() => (baseline ? unlock() : lock())}>
              <LockIcon />
              {baseline ? "解除锁定" : "锁定对比"}
            </StyledLock>
          </StyledHeading>
          <OutdatedNotice />
          {comparison}
        </StyledPin>
        <StyledContext>
          <b>
            {brief.operator} · {brief.skill}
          </b>
          <p>
            <em>
              <TargetSummary scheme={scheme} targets={brief.targets} />
            </em>
            <span>
              {brief.stage.join(" · ")} / {brief.enemy}
            </span>
          </p>
          <RelicSummary relics={scheme.relics} statuses={statuses} expanded={page === "relics"} />
        </StyledContext>
        {phone && (
          <MetricTabs role="group" aria-label="选择主要指标">
            {metrics.map(({ key, value }) => (
              <button key={key} type="button" aria-pressed={key === metric} disabled={value === null} onClick={() => setMetric(key)}>
                {metricNames[key]}
              </button>
            ))}
          </MetricTabs>
        )}
        {detail ? <DetailMain view={view} note={note} metric={metric} /> : <ResultSimple view={view} note={note} metric={metric} />}
        {baseline && diff && (
          <ResultCompare
            base={baseline}
            current={{
              scheme,
              view: settled && ready ? ready.view : null,
              formula: !!ready?.formula,
            }}
            diff={diff}
            scene={scene}
            problem={problem}
          />
        )}
        {detail ? <DetailPhases view={view} /> : !baseline && <TargetBars view={view} />}
        {!detail && facts && <UncountedNames notices={facts.unsupported} />}
        <StyledFoot>
          {detail && facts && <UncountedList notices={facts.unsupported} />}
          {facts && <Assumptions result={facts} />}
          {detail && formula && !ready?.formula && (
            <Fold title="公式估算" note="1 个敌人">
              <DetailMain view={formula} />
              <DetailPhases view={formula} />
            </Fold>
          )}
          {!phone && (
            <button type="button" disabled={!settled} onClick={copy}>
              <CopyIcon aria-hidden width="14" height="14" />
              复制结果
            </button>
          )}
        </StyledFoot>
      </StyledPanel>
    </>
  );
}

export function DamageResult() {
  const scheme = useScheme();
  const restored = useDamageCalculatorStore((state) => state.restored);
  const phone = usePhone();
  if (scheme) return <Result scheme={scheme} />;
  const message = restored && "选择干员后查看伤害";
  if (phone)
    return (
      <Summary>
        <OutdatedNotice />
        <header>
          <b>{message}</b>
          <PositionButton />
        </header>
      </Summary>
    );
  return (
    <StyledPanel aria-label="伤害结果">
      <StyledHeading>
        <h2>
          伤害结果<Tag style={{ alignSelf: "center" }}>内测</Tag>
        </h2>
      </StyledHeading>
      <OutdatedNotice />
      <StyledStatus>{message}</StyledStatus>
    </StyledPanel>
  );
}
