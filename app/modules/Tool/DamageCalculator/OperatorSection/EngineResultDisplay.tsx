import { Button } from "@heroui/react";
import { styled } from "styled-components";
import { useDamageCalculatorStore } from "~/stores/damageCalculatorStore";
import type { CalculatorOutput } from "~/types/gameData";
import ToolSelect from "../../components/ToolSelect";
import { damageTypeLabel, damageTypesOf } from "../engine-client/damage-types";
import { resolveScenario, scenarioChoices, scenarioOptionsOf } from "../engine-client/scenario";
import { hasFormula } from "../skill-status";
import { shouldShowFormula } from "./formula-fallback";
import { formatEngineNumber as format, useEngineResult, useLasting } from "./use-engine-result";
import type { EngineCatalog, EngineNotice, EnginePublicPanel, EnginePublicResult, EnginePublicSummary, SegmentSummary } from "../engine-api/types";
import {
  StyledNumberPart,
  StyledNumberTotal,
  StyledOperator,
  StyledResultDisplay,
  StyledTable,
  StyledTableCell,
  StyledTableContainer,
  StyledTableRow,
} from "./ResultDisplay";

/**
 * 逐帧引擎的结果，是页面上的主结果；公式的伤害收在下面的折叠区里（`FormulaResult.tsx`，ADR-0008）。
 * 引擎在后端，前端这一部分见 docs/13-engine-client.md。
 */

const StyledEngineResult = styled.div`
  background: var(--black-gray);
  padding: 1rem;
`;

const StyledHeader = styled.div`
  display: flex;
  align-items: end;
  flex-wrap: wrap;
  gap: 0.5rem 1rem;
`;

const StyledHeaderTitle = styled.div`
  font-weight: bold;
  font-size: 1.1rem;
  & > span {
    margin-left: 0.5rem;
    font-size: 0.8rem;
    font-weight: normal;
    color: var(--light-gray);
  }
`;

/** 重新计算等得久了，上一次的数变淡 */
const StyledBody = styled.div<{ $dimmed: boolean }>`
  opacity: ${(props) => (props.$dimmed ? 0.4 : 1)};
  transition: opacity 0.15s;
`;

const StyledOptions = styled.div`
  margin-left: auto;
  display: flex;
  flex-wrap: wrap;
  /* 说明文字长短不一，几个选项按顶端对齐，下拉才在同一条线上 */
  align-items: flex-start;
  gap: 0.5rem 1rem;
  & > * {
    width: 12rem;
  }
`;

/** 沿用公式结果的两栏表格，去掉重复的底色和内边距 */
const StyledNumbers = styled(StyledResultDisplay)`
  padding: 0;
  background: none;
`;

/** 每段一行：左边是段名，右边是说明 */
const StyledLines = styled.div`
  margin-bottom: 0.75rem;
  font-size: 0.8rem;
  line-height: 1.5rem;
  & > div {
    display: flex;
    gap: 0.5rem;
  }
  & > div > b {
    flex: none;
    width: 6em;
    font-weight: bold;
  }
`;

const StyledDelta = styled.span<{ $large: boolean }>`
  color: ${(props) => (props.$large ? "var(--ak-red)" : "var(--light-gray)")};
`;

const StyledNotes = styled.div`
  font-size: 0.75rem;
  line-height: 1.3rem;
  color: var(--light-gray);
  & > div {
    display: flex;
    gap: 0.5rem;
  }
  & > div > b {
    flex: none;
    width: 6em;
    font-weight: normal;
    color: white;
  }
  & > div.warn > b {
    color: var(--ak-red);
  }
`;

const SEGMENT_KEYS = ["attack", "skill", "cycle"] as const;
type SegmentKey = (typeof SEGMENT_KEYS)[number];
/**
 * 各段的叫法。开了就不再关的技能没有循环，三段是切换之前、切换之后、整段；放不出来的技能只有普攻一段；
 * 丰川祥子 1、3 的循环是从一次 Fever 到下一次 Fever 的「大循环」，里面有好几次技能
 */
const SEGMENT_LABELS: Record<"cycle" | "whole" | "idle" | "big", Record<SegmentKey, string>> = {
  cycle: { attack: "普攻期", skill: "技能期", cycle: "周期" },
  big: { attack: "普攻期", skill: "技能期", cycle: "大循环" },
  whole: { attack: "切换前", skill: "切换后", cycle: "整段" },
  idle: { attack: "普攻", skill: "技能期", cycle: "整段" },
};
/** 放不出来（或者开局放过之后再也攒不满）的技能：只有普攻那一段有意义，只摆一行 */
const IDLE_KEYS = ["attack"] as const;
/** 部署即放、整局只放一次的技能：没有循环，只有技能期有意义，只摆一行 */
const ONCE_KEYS = ["skill"] as const;
const ONCE_TEXT =
  "这个技能部署后立刻放、整局只放一次，没有循环：数字只算技能期这一段，撤退再部署的周期引擎不算";
const bigCycleText = (skills: number) =>
  `这个技能的循环是「大循环」：从一次 Fever 开始算到下一次 Fever 开始，里面有 ${skills} 次技能。「技能期」是这 ${skills} 次合起来，「普攻期」是其余的时间，时长、次数和「总伤」都是整个大循环的合计`;
const IDLE_TEXT =
  "这个技能在当前的假设下放不出来，或者开局放过之后再也攒不满，数字只算普攻，「总伤」会随模拟时长变化。具体怎么算的见「当前假设」";

/** 一次结果摆哪几段、各叫什么 */
function layoutOf(summary: EnginePublicSummary | null): { labels: Record<SegmentKey, string>; rows: readonly SegmentKey[] } {
  const { idle = false, once = false, mode, bigCycle } = summary ?? {};
  return {
    labels: SEGMENT_LABELS[idle ? "idle" : mode === "whole" && !once ? "whole" : bigCycle ? "big" : "cycle"],
    rows: idle ? IDLE_KEYS : once ? ONCE_KEYS : SEGMENT_KEYS,
  };
}

/**
 * 这一段的 DPS 能不能和公式比。开了就不再关的技能：整段的平均随模拟时长变，公式的「周期」不是同一个量；
 * 切换前只有几秒、几次攻击，DPS 随窗口抖动
 */
const isComparable = (key: SegmentKey, { idle, whole }: { idle: boolean; whole: boolean }) => idle || !whole || key === "skill";

/** 每个敌人一行。挨着的几个显示出来一样的合成一行，免得一模一样的数排好几行 */
function enemyLines(enemies: NonNullable<EnginePublicSummary["enemies"]>, { labels, rows }: ReturnType<typeof layoutOf>) {
  const lines: { first: number; last: number; text: string }[] = [];
  enemies.forEach((enemy, i) => {
    const text = rows.map((key) => `${labels[key]} ${format(enemy[key].dps)}`).join("、");
    const previous = lines.at(-1);
    if (previous?.text === text) previous.last = i + 1;
    else lines.push({ first: i + 1, last: i + 1, text });
  });
  return lines.map(({ first, last, text }) => ({ name: first === last ? `第 ${first} 个` : `第 ${first}～${last} 个各`, text }));
}

const PANEL_LABELS = { base: "平时面板", skill: "技能期面板" } as const;
const panelText = ({ atk, def, maxHp, attackSpeed }: EnginePublicPanel) =>
  `攻击力 ${format(atk)}、防御 ${format(def)}、生命 ${format(maxHp)}、攻速 ${format(attackSpeed)}`;

/** 「怎么读」里跟着稳态取法变的那一句 */
const MODE_TEXT: Record<EnginePublicSummary["mode"], string> = {
  last: "「总伤」是一个循环里这一阶段的合计",
  mean: "这个技能各次循环不完全一样（长短不一，或者伤害带随机），数字取后一半循环的平均，「总伤」是平均每个循环里这一阶段的合计",
  whole:
    "这个技能开了就不再关，没有循环：「切换前」从第一次出手算到切换，「切换后」算到模拟结束，「整段」是两者合计，会随模拟时长变化",
};

/** 这些来源的条目，编号就是藏品名、机制名或敌人词条名 */
const NAMED_SCOPES = new Set(["relic", "topic", "enemySpec"]);

/** 等了这么久（毫秒）才显示「正在连接」。很快就好的不显示，免得闪一下 */
const WAITING_HINT_MS = 300;
/** 公式路径同一段的 DPS：各伤害类型之和。公式没有给出结果时是 0 */
function formulaDps(output: CalculatorOutput, key: SegmentKey): number {
  const total = Object.values(output[key].dps).reduce((a: number, b) => a + (Number(b) || 0), 0);
  return Number.isFinite(total) ? total : 0;
}

/** 已经接入的技能，写成「银灰 3 技能、赫德雷 1 技能」 */
const supportedText = ({ operators }: EngineCatalog) =>
  operators
    .flatMap(({ name, skills }) => skills.map(({ id }) => `${name} ${id.split("_").pop()} 技能`))
    .join("、");

function NoticeLine({ title, items, warn }: { title: string; items: EngineNotice[]; warn?: boolean }) {
  if (items.length === 0) return null;
  // 同一句话只显示一次。藏品、主题机制、词条的名字对读的人有用，跟在后面；其余的编号是内部用的，不显示
  const grouped = new Map<string, Set<string>>();
  for (const item of items) {
    const names = grouped.get(item.message) ?? new Set<string>();
    if (NAMED_SCOPES.has(item.scope)) names.add(item.id);
    grouped.set(item.message, names);
  }
  return (
    <div className={warn ? "warn" : undefined}>
      <b>{title}</b>
      <span>
        {[...grouped].map(([message, names]) => (names.size ? `${message}（${[...names].join("、")}）` : message)).join("；")}
      </span>
    </div>
  );
}

/**
 * 引擎答不支持时的原因，和另外几项没有算进去的。
 * 旧版本的后端没有 `reason`：它一遇到算不了的就停，`unsupported` 的最后一条就是原因
 */
function refusal({ reason = null, unsupported }: EnginePublicResult): { reason: string | undefined; others: EngineNotice[] } {
  const why = reason ?? unsupported.at(-1);
  return { reason: why?.message, others: unsupported.filter(({ scope, id, message }) => !(scope === why?.scope && id === why.id && message === why.message)) };
}

function NumberCells({ parts }: { parts: { type: string; value: number }[] }) {
  return (
    <>
      {parts.map(({ type, value }, i) => [
        i > 0 && (
          <StyledTableCell key={`plus-${type}`}>
            <StyledOperator>+</StyledOperator>
          </StyledTableCell>
        ),
        <StyledTableCell key={type}>
          <StyledNumberPart $type={type}>
            <label>{damageTypeLabel(type)}</label>
            <div>{format(value)}</div>
          </StyledNumberPart>
        </StyledTableCell>,
      ])}
    </>
  );
}

export function EngineResultDisplay() {
  const { status, error } = useDamageCalculatorStore((state) => state.engineState);
  const setEngineState = useDamageCalculatorStore((state) => state.setEngineState);
  const pickedScenario = useDamageCalculatorStore((state) => state.engineScenario);
  const setEngineScenario = useDamageCalculatorStore((state) => state.setEngineScenario);
  const position = useDamageCalculatorStore((state) => state.charData?.position);
  /** 引擎的清单；还没取到时是 null，这时不说「没有接入」 */
  const catalog = useDamageCalculatorStore((state) => state.engineCatalog);
  const skillKey = useDamageCalculatorStore((state) => state.charInput?.skillKey);
  const activeCharName = useDamageCalculatorStore((state) => state.activeCharName);
  /** 不造成伤害的技能（纯治疗）：引擎不用算，照实写明 */
  const noDamage = skillKey ? catalog?.noDamageSkills[skillKey] : undefined;
  /** 公式路径有没有实现这个技能：没有的话，引擎没接入时不能再叫人去看公式结果 */
  const formulaReady = activeCharName && skillKey ? hasFormula(activeCharName, skillKey) : true;

  /** 引擎给不出数，下面的公式估算自动展开了 */
  const showsFormula = useDamageCalculatorStore((state) => shouldShowFormula(state.engineState, state.calcOutput));

  // 计算中先留着上一次的数，等得久了变淡
  const { result, computing, slow } = useEngineResult();
  const waitedLong = useLasting(status === "waiting", WAITING_HINT_MS);
  /** 清单里没有这个技能，没有发请求。只有这时才说「没有接入」 */
  const notSupported = status === "unsupported";
  /** 技能接入了，但引擎说这次算不了 */
  const refused = status === "ok" && result?.status === "unsupported" ? refusal(result) : null;

  const summary = result?.summary ?? null;
  const steady = summary?.steady ?? null;
  const ran = result?.status === "ok";
  const idle = summary?.idle === true;
  const once = summary?.once === true;
  const whole = summary?.mode === "whole";
  const big = summary?.bigCycle ?? null;
  const { labels, rows } = layoutOf(summary);
  /** 选了几个敌人时才有。这时上面的数字、次数都是合计 */
  const enemies = summary?.enemies ?? [];
  /** 旧版本的后端没有面板 */
  const panels = (["base", "skill"] as const).flatMap((phase) => {
    const panel = result?.panel?.[phase];
    return panel ? [{ phase, panel }] : [];
  });
  /**
   * 清单给现在这个技能列了哪些选项就摆哪些。按现在选的技能，不按 `result` 的：换了技能、新结果还没到时，改的是新技能的选项。
   * 引擎答不支持时也要摆：原因可能就是选项（几个敌人时有的站法算不了），收起来就改不回去了
   */
  const options = result ? scenarioOptionsOf(catalog, skillKey) : [];
  const scenario = resolveScenario(options, pickedScenario, position);

  /** 一段的两种数：每秒伤害、整段总伤 */
  const numbers = (segment: SegmentSummary) => {
    const types = damageTypesOf(segment.byType);
    const seconds = segment.frames / 30;
    return {
      dps: types.map((type) => ({ type, value: seconds > 0 ? segment.byType[type] / seconds : 0 })),
      total: types.map((type) => ({ type, value: segment.byType[type] })),
    };
  };

  return (
    <StyledEngineResult>
      <StyledHeader>
        <StyledHeaderTitle>
          伤害结果
          {slow && <span role="status">计算中…</span>}
          <span>
            由逐帧引擎一击一击模拟出来
            {enemies.length > 0 && `，${enemies.length} 个敌人合计`}
          </span>
        </StyledHeaderTitle>
        {options.length > 0 && (
          <StyledOptions>
            {options.map((option) => {
              const choices = scenarioChoices(option);
              // 页面不认识的类型，不显示
              if (choices.length === 0) return null;
              const { key, label, description } = option;
              return (
                <div key={key}>
                  <ToolSelect
                    array={choices}
                    getKey={(item) => item.key}
                    getValue={(item) => item.label}
                    getDescription={(item) => item.description}
                    label={label}
                    aria-label={label}
                    selectedKeys={choices.filter(({ value }) => value === scenario[key]).map((item) => item.key)}
                    onChange={(evt) => {
                      const picked = choices.find((item) => item.key === evt.target.value);
                      if (picked) setEngineScenario({ ...pickedScenario, [key]: picked.value });
                    }}
                  />
                  {/* 说明放在下拉外面：交给下拉自己显示的话，标签会压在选中的值上 */}
                  {description && <div className="text-light-gray text-[0.75rem] leading-snug mt-1">{description}</div>}
                </div>
              );
            })}
          </StyledOptions>
        )}
      </StyledHeader>

      {waitedLong && (
        <div className="text-sm mt-2">{catalog ? "正在等干员和关卡的数据…" : "正在连接引擎服务…"}</div>
      )}

      {status === "catalogError" && (
        <div className="text-sm mt-2 flex flex-wrap items-center gap-2">
          <span>{error}。连上之前不知道哪些技能已经接入，也给不出引擎的结果。</span>
          <Button size="sm" radius="none" onPress={() => setEngineState({ status: "waiting", result: null, error: null })}>
            重试
          </Button>
        </div>
      )}

      {status === "outdated" && <div className="text-sm mt-2">页面版本和服务器不一致，请刷新页面。</div>}

      {(status === "error" || (computing && !slow)) && error && (
        <div className="text-sm mt-2">引擎这次没有算出结果：{error}。</div>
      )}

      {notSupported && noDamage && <div className="text-sm mt-2">{noDamage}。</div>}

      {notSupported && !noDamage && catalog && (
        <div className="text-sm mt-2">
          {formulaReady
            ? "这名干员的这个技能还没有接入逐帧引擎。"
            : "这名干员的这个技能还没有接入逐帧引擎，公式路径也没有实现，两边现在都给不出结果。"}
          目前已接入：{supportedText(catalog)}。
        </div>
      )}

      {refused && (
        <>
          <div className="text-sm mt-2">
            引擎这次给不出结果{refused.reason ? `：${refused.reason}` : "，没有说明原因"}。
          </div>
          <StyledNotes>
            <NoticeLine title="没有算进结果" items={refused.others} warn />
          </StyledNotes>
        </>
      )}

      {ran && !steady && (
        <div className="text-sm mt-2">
          {whole ? "模拟时长内技能没有开出来，给不出结果。" : "模拟时长内没有出现完整的技能循环，给不出稳态结果。"}
        </div>
      )}

      {showsFormula && !slow && <div className="text-sm mt-2">下面是公式估算的结果。</div>}

      <StyledBody $dimmed={slow} aria-busy={computing}>

        {ran && steady && (
          <>
            <StyledNumbers>
              {(["dps", "total"] as const).map((column) => (
                <StyledTableContainer key={column}>
                  <StyledTable>
                    <tbody>
                      {rows.map((key) => {
                        const segment = steady[key];
                        const label = labels[key];
                        return (
                          <StyledTableRow key={key}>
                            <StyledTableCell>
                              <StyledNumberTotal>
                                <label>
                                  {label}
                                  {column === "dps" ? "DPS" : "总伤"}
                                </label>
                                <div>{format(column === "dps" ? segment.dps : segment.total)}</div>
                              </StyledNumberTotal>
                            </StyledTableCell>
                            <StyledTableCell>
                              <StyledOperator>=</StyledOperator>
                            </StyledTableCell>
                            <NumberCells parts={numbers(segment)[column]} />
                          </StyledTableRow>
                        );
                      })}
                    </tbody>
                  </StyledTable>
                </StyledTableContainer>
              ))}
            </StyledNumbers>

            <StyledLines>
              {rows.map((key) => {
                const segment = steady[key];
                const label = labels[key];
                // 这一段里每一种单击的数值，同一种只列一次
                const singles = [
                  ...new Set(
                    (summary?.hitKinds ?? [])
                      .filter((kind) => kind.segment === key)
                      .map((kind) => `${damageTypeLabel(kind.type)} ${format(kind.value)}`),
                  ),
                ];
                return (
                  <div key={key}>
                    <b>{label}</b>
                    <span>
                      {format(segment.frames / 30)} 秒，造成伤害 {format(segment.hits)} 次
                      {singles.length > 0 && `，单击 ${singles.join("、")}`}
                      {!isComparable(key, { idle, whole }) &&
                        (key === "cycle" ? "；随模拟时长变化" : "；时间很短，DPS 仅供参考")}
                    </span>
                  </div>
                );
              })}
            </StyledLines>

            {enemies.length > 0 && (
              <StyledLines>
                <div>每个敌人的 DPS（第 1 个是一直被瞄准的）</div>
                {enemyLines(enemies, { labels, rows }).map(({ name, text }) => (
                  <div key={name}>
                    <b>{name}</b>
                    <span>{text}</span>
                  </div>
                ))}
              </StyledLines>
            )}
          </>
        )}

        {ran && panels.length > 0 && (
          <StyledLines>
            {panels.map(({ phase, panel }) => (
              <div key={phase}>
                <b>{PANEL_LABELS[phase]}</b>
                <span>{panelText(panel)}</span>
              </div>
            ))}
          </StyledLines>
        )}

        {ran && result && (
          <StyledNotes>
            <NoticeLine title="没有算进结果" items={result.unsupported} warn />
            <NoticeLine title="时间是估计值" items={result.estimated} warn />
            {result.dice?.cycleDps && result.dice.seeds > 1 && (
              <div>
                <b>随机范围</b>
                <span>
                  {/* 各个种子的结果显示出来一样时（丰川祥子 2：随机只改变落地的先后），不写「在 x～x 之间」 */}
                  {format(result.dice.cycleDps.min) === format(result.dice.cycleDps.max)
                    ? `上面的数字是 ${result.dice.seeds} 个随机种子的平均；各个种子的${labels.cycle} DPS 相同，随机只改变落地的先后`
                    : `上面的数字是 ${result.dice.seeds} 个随机种子的平均；单看一个种子，${labels.cycle} DPS 在 ${format(result.dice.cycleDps.min)}～${format(result.dice.cycleDps.max)} 之间`}
                </span>
              </div>
            )}
            <NoticeLine title="当前假设" items={result.assumptions} />
            <div>
              <b>怎么读</b>
              <span>
                引擎只算一名干员打{enemies.length > 0 ? ` ${enemies.length} 个站在同一格的` : "一个"}站桩敌人，技能好了就放；{idle ? IDLE_TEXT : once ? ONCE_TEXT : big ? bigCycleText(big.skills) : MODE_TEXT[summary?.mode ?? "last"]}
                。带条件的藏品只收其中几种，按什么情况算写在「当前假设」里。
              </span>
            </div>
          </StyledNotes>
        )}
      </StyledBody>
    </StyledEngineResult>
  );
}

/** 公式和引擎差多少，放在公式的折叠区里。两边有一边没有数、或者引擎算的是几个敌人合计时不显示 */
export function FormulaComparison() {
  const calcOutput = useDamageCalculatorStore((state) => state.calcOutput);
  const { status, result } = useDamageCalculatorStore((state) => state.engineState);
  const skillKey = useDamageCalculatorStore((state) => state.charInput?.skillKey);
  const summary = status === "ok" && result?.skillId === skillKey ? result?.summary : null;
  const steady = summary?.steady;
  if (!summary || !steady || summary.enemies) return null;
  const { labels, rows } = layoutOf(summary);
  const lines = rows
    .filter((key) => isComparable(key, { idle: summary.idle, whole: summary.mode === "whole" }))
    .map((key) => ({ key, formula: formulaDps(calcOutput, key), engine: steady[key].dps }))
    .filter(({ formula }) => formula > 0);
  if (lines.length === 0) return null;
  return (
    <div className="px-4 pb-4">
      <StyledLines>
        {lines.map(({ key, formula, engine }) => {
          const delta = (engine - formula) / formula;
          return (
            <div key={key}>
              <b>{labels[key]}</b>
              <span>
                公式 DPS {format(formula)}，
                <StyledDelta $large={Math.abs(delta) > 0.1}>
                  引擎{delta >= 0 ? "高" : "低"} {Math.abs(delta * 100).toFixed(1)}%
                </StyledDelta>
              </span>
            </div>
          );
        })}
      </StyledLines>
      <StyledNotes>公式有已知的缺陷，带条件的藏品多半按最佳情况算，两边不同时以引擎为准。</StyledNotes>
    </div>
  );
}
