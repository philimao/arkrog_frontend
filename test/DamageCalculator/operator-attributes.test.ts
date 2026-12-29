/**
 * 干员区的面板表：游戏里显示的数，要等触发的不算。攻击力、防御、生命、攻速四项用引擎的 `shown`，还在算就占位；
 * 引擎给不出来才用公式的。其余各项、局外面板一直是公式的。
 * 只渲染成静态的 HTML，store 用替身；算式、干员脚本是真的。
 */
import { createElement, type ReactElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, expect, test, vi } from "vitest";
import type { BuffContext } from "~/modules/Tool/DamageCalculator/calculator/buff-context";

const state: Record<string, unknown> = {};
vi.doMock("~/stores/damageCalculatorStore", () => ({
  useDamageCalculatorStore: (select: (s: unknown) => unknown = (s) => s) => select(state),
}));
const Children = ({ children }: { children?: unknown }) => children;
/** 点开数字才看得到的内容，一项一份 */
let popovers: string[] = [];
const SourceTip = ({ content, children }: { content: () => ReactElement; children: ReactNode }) => (popovers.push(renderToStaticMarkup(content())), children);
/** 悬停提示写在数字后面的方括号里 */
const Tooltip = ({ content, children }: { content: string; children: ReactNode }) => [children, `[${content}]`];
vi.doMock("@heroui/react", () => ({ Chip: Children, Tooltip }));
vi.doMock("~/modules/Tool/components/SourceTip", () => ({ default: SourceTip }));
// 几个计算器模块互相引用，要先从入口进
const { CalculatorHelper } = await import("~/modules/Tool/DamageCalculator/calculator");
const { NumericLiteralNode } = await import("~/modules/Tool/DamageCalculator/calculator/ast");
const { panelRelics } = await import("~/modules/Tool/DamageCalculator/relics/on-panel");
const { default: OperatorAttributes } = await import("~/modules/Tool/DamageCalculator/OperatorSection/OperatorAttributes");

const base = {
  maxHp: 2000, atk: 1000, def: 400, magicResistance: 0, cost: 20, blockCnt: 2, attackSpeed: 100, baseAttackTime: 1.3, respawnTime: 70,
  hpRecoveryPerSec: 0, spRecoveryPerSec: 1,
};
const panel = {
  base: { atk: 1260.004, def: 480.25, maxHp: 2000, attackSpeed: 109 },
  skill: { atk: 3456.789, def: 512.0000000001, maxHp: 2345, attackSpeed: 130.5 },
};
const engine = (status: string, result: unknown = null, error: string | null = null) => ({ status, result, error });
/** `panel` 是算伤害用的，多了要等触发的加成；表里要的是 `shown` */
const used = { base: { ...panel.base, atk: 2260.004, attackSpeed: 129 }, skill: { ...panel.skill, atk: 4456.789 } };
const ok = { status: "ok", skillId: "s", shown: panel, panel: used, summary: {}, unsupported: [], assumptions: [] };
const refused = { ...ok, status: "unsupported", shown: null, panel: null, summary: null };

type Mode = "out_game" | "in_game" | "skill";
const html = (mode: Mode) => {
  popovers = [];
  return renderToStaticMarkup(createElement(OperatorAttributes, { mode }));
};
/** 一项显示的数 */
const shown = (page: string, label: string) => new RegExp(`<span>${label}</span><div[^>]*>(?:<span[^>]*>)?([^<]*)<`).exec(page)?.[1];
const FOUR = ["攻击力", "防御力", "生命上限", "攻击速度"];
const REST = ["法术抗性", "部署费用", "阻挡数", "攻击间隔", "再部署时间", "每秒生命回复", "每秒技力回复", "伤害倍率", "物理闪避率", "法术闪避率"];
const four = (page: string) => FOUR.map((label) => shown(page, label));
const rest = (page: string) => REST.map((label) => shown(page, label));
/** 点开四项数字各看到什么，先后同 `FOUR`。表里的先后是生命、攻击力、防御……第 7 个是攻速 */
const expressions = (mode: Mode) => {
  html(mode);
  expect(popovers).toHaveLength(FOUR.length + REST.length);
  return [1, 2, 0, 6].map((i) => popovers[i].replace(/<[^>]+>/g, "").trim());
};

/** 技能黑板里都写着 +80% 攻击力；会不会用上看干员的脚本 */
const pick = (name: string) =>
  Object.assign(state, {
    charData: { name },
    charInput: {
      name, skillKey: "s", frameIndex: 0, phase: { attributesKeyFrames: [{ data: base }] },
      skill: { spData: { spType: "INCREASE_WITH_TIME" }, blackboard: [{ key: "atk", value: 0.8, valueStr: null }] },
    },
  });
const setEngine = (engineState: unknown) => Object.assign(state, { engineState });

beforeEach(() => {
  vi.spyOn(console, "warn").mockImplementation(() => {});
  // 公式的伤害那一份（`globalAnalysisResult`）里有要等触发的，面板表不该去读，这里不给
  Object.assign(state, { panelAnalysis: { base: CalculatorHelper.createAdditionContext(), skill: CalculatorHelper.createAdditionContext() } });
  setEngine(engine("unsupported"));
});

test("引擎有面板：局内面板用没开技能的，技能面板用刚开技能的，最多两位小数；其余各项、局外面板不变，没有说明文字", () => {
  pick("赫德雷");
  const before = { out_game: html("out_game"), in_game: html("in_game"), skill: html("skill") };
  setEngine(engine("ok", ok));
  const [inGame, skill] = [html("in_game"), html("skill")];
  expect(four(inGame)).toEqual(["1260", "480.25", "2000", "109"]);
  expect(four(skill)).toEqual(["3456.79", "512", "2345", "130.5"]);
  expect(rest(inGame)).not.toContain(undefined);
  expect([rest(inGame), rest(skill)]).toEqual([rest(before.in_game), rest(before.skill)]);
  expect(html("out_game")).toBe(before.out_game);
  expect(inGame + skill + before.out_game + before.in_game + before.skill).not.toMatch(/<p>|公式|引擎/);
});

test("公式脚本写了技能加成，这个技能却不加攻击力的（银灰 1、2，丰川祥子）：技能面板照常显示，不会整页出错", () => {
  for (const name of ["银灰", "丰川祥子"]) {
    pick(name);
    (state.charInput as { skill: { blackboard: unknown[] } }).skill.blackboard = [{ key: "atk_scale", value: 1.7, valueStr: null }];
    expect(four(html("skill")), name).toEqual(["1000", "400", "2000", "100"]);
  }
});

test("四方绘料：阻挡数 +5 上局内、技能两页；其余各项不变", () => {
  pick("赫德雷");
  setEngine(engine("ok", ok));
  const before = [html("in_game"), html("skill")];
  const relic = {
    id: "rogue_5_relic_cardg_1", name: "四方绘料", usage: "", layer: 1, userActive: true,
    buffs: [{ key: "global_buff_normal", blackboard: [
      { key: "key", value: 0, valueStr: "rogue_5_attri_up_count_deploy" },
      ...["max_hp", "def", "block_cnt"].map((key, i) => ({ key, value: [0.5, 0.5, 5][i], valueStr: null })),
    ] }],
  };
  const at = (phase: "base" | "skill") => CalculatorHelper.analyzeRelics({ relics: panelRelics([relic] as never, phase) } as never);
  Object.assign(state, { panelAnalysis: { base: at("base"), skill: at("skill") } });
  for (const [i, mode] of (["in_game", "skill"] as const).entries()) {
    expect(shown(before[i], "阻挡数")).toBe("2");
    expect(rest(html(mode))).toEqual(rest(before[i]).map((value, j) => (REST[j] === "阻挡数" ? "7" : value)));
  }
});

test("局内面板、技能面板各用各的加成：刚部署完才有、开技能时已经没有的，只上局内面板，局外面板也不算", () => {
  pick("赫德雷");
  const { base: context } = state.panelAnalysis as { base: BuffContext };
  context.relic_rune_add.atk.addChild(new NumericLiteralNode(50, "局外的"));
  context.in_game_buff_add.atk.addChild(new NumericLiteralNode(100, "局内的"));
  expect((["in_game", "skill", "out_game"] as const).map((mode) => shown(html(mode), "攻击力"))).toEqual(["1150", "1000", "1000"]);
});

test("特性管着的阻挡数：解放者没开技能时是 0，执旗手开着技能时是 0；别的分支不动", () => {
  const block = (subProfessionId: string) => {
    pick("没有脚本的干员");
    Object.assign(state.charData as object, { subProfessionId });
    return (["out_game", "in_game", "skill"] as const).map((mode) => shown(html(mode), "阻挡数"));
  };
  expect(block("lord")).toEqual(["2", "2", "2"]);
  expect(block("librator")).toEqual(["2", "0", "2"]);
  expect(block("bearer")).toEqual(["2", "2", "0"]);
});

test("点开数字是公式的算式，和引擎差的数补在最外面，加起来就是表里的数", () => {
  pick("赫德雷");
  const formula = expressions("in_game");
  expect(formula).toEqual(["1000[基础攻击力]", "400[基础防御力]", "2000[基础生命上限]", "100[基础攻击速度]"]);
  setEngine(engine("ok", ok));
  // 1260.004 显示成 1260，所以补 260，不是 260.004。生命一样，不补
  expect(expressions("in_game")).toEqual([`(${formula[0]}+260[天赋、技能])`, `(${formula[1]}+80.25[天赋、技能])`, formula[2], `(${formula[3]}+9[天赋、技能])`]);
  // 引擎的更小，补的是负数
  setEngine(engine("ok", { ...ok, shown: { ...panel, base: { ...panel.base, atk: 899.996, attackSpeed: 92.5 } } }));
  expect([0, 3].map((i) => expressions("in_game")[i])).toEqual([`(${formula[0]}+-100[天赋、技能])`, `(${formula[3]}+-7.5[天赋、技能])`]);
  // 局外面板不用引擎的，不补
  expect(expressions("out_game")).toEqual(formula);
});

test("公式脚本自己写了技能加成的（银灰），只补剩下的差", () => {
  pick("银灰");
  setEngine(engine("ok", ok));
  expect(expressions("skill")[0]).toBe("((1000[基础攻击力]*1.8[局内直接乘算])+1656.79[天赋、技能])");
});

test("只差取整的不补：引擎把局外的数取整，公式没有，差多少跟着局内的倍率放大。真有加成的照补", () => {
  // 银灰 3 带 +26% 攻击力的藏品：859 × 1.26 = 1082.34，引擎取整成 1082，乘上局内的 3.27 就差了 1.11
  pick("银灰");
  const { phase, skill } = state.charInput as { phase: { attributesKeyFrames: object[] }; skill: { blackboard: object[] } };
  phase.attributesKeyFrames = [{ data: { ...base, atk: 859 } }];
  skill.blackboard = [{ key: "atk", value: 2.27, valueStr: null }];
  for (const context of Object.values(state.panelAnalysis as Record<string, BuffContext>)) context.relic_rune_mul.atk.addChild(new NumericLiteralNode(0.26, "藏品"));
  const at = (mode: "in_game" | "skill", atk: number) => {
    const phaseKey = mode === "skill" ? "skill" : "base";
    setEngine(engine("ok", { ...ok, shown: { ...panel, [phaseKey]: { ...panel[phaseKey], atk } } }));
    return expressions(mode)[0];
  };
  const outGame = "(859[基础攻击力]*1.26[局外乘算])";
  const skillFormula = `(${outGame}*3.27[局内直接乘算])`;
  expect(at("skill", 1082 * 3.27)).toBe(skillFormula);
  expect(at("in_game", 1082)).toBe(outGame);
  // 天赋加 12%，公式没有算
  expect(at("skill", 1082 * 3.39)).toBe(`(${skillFormula}+128.73[天赋、技能])`);
  expect(at("in_game", 1082 * 1.12)).toBe(`(${outGame}+129.5[天赋、技能])`);
  // 倍率是 1 时，差到 1 就不是取整了
  expect(at("in_game", 1081.34)).toBe(`(${outGame}+-1[天赋、技能])`);
});

test("重新计算时沿用上一次的，不闪回公式的数", () => {
  pick("赫德雷");
  setEngine(engine("computing", ok));
  expect(four(html("in_game"))[0]).toBe("1260");
  expect(four(html("skill"))[0]).toBe("3456.79");
});

test("换了干员或技能，新的还没算出来：四项占位，不摆上一个的，也不先摆公式的；其余各项照常", () => {
  const other = { ...ok, skillId: "上一个的技能" };
  pick("赫德雷");
  const formula = rest(html("in_game"));
  // 「ok」是刚换、请求还没发出去的那一刻
  for (const engineState of [engine("waiting"), engine("computing"), engine("computing", other), engine("ok", other)]) {
    setEngine(engineState);
    for (const mode of ["in_game", "skill"] as const) {
      const page = html(mode);
      expect(four(page), `${engineState.status} ${mode}`).toEqual(["…", "…", "…", "…"]);
      expect(rest(page)).toEqual(formula);
    }
    expect(four(html("out_game"))).toEqual(["1000", "400", "2000", "100"]);
  }
});

test("引擎给不出来：显示公式的数。公式脚本写了技能加成的（银灰），技能面板上算了", () => {
  const states = [
    engine("unsupported"), engine("catalogError", null, "连不上"), engine("error", null, "连不上"), engine("outdated"),
    // 引擎答不了；旧版本的后端没有 `shown`，只有算伤害用的 `panel`，不能拿来充数
    engine("ok", refused), engine("ok", { ...ok, shown: undefined }),
    // 上一次就没有的，重新计算时照旧，不来回换
    engine("computing", refused), engine("computing", null, "连不上"),
  ];
  for (const [name, skillAtk] of [["赫德雷", "1000"], ["没有脚本的干员", "1000"], ["银灰", "1800"]]) {
    pick(name);
    for (const engineState of states) {
      setEngine(engineState);
      expect(four(html("in_game")), `${name} ${engineState.status}`).toEqual(["1000", "400", "2000", "100"]);
      expect(four(html("skill")), `${name} ${engineState.status}`).toEqual([skillAtk, "400", "2000", "100"]);
    }
  }
});
