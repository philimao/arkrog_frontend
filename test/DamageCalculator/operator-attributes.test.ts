/**
 * 干员区的「技能面板」：引擎有技能期面板时四项用引擎的数；没有时用公式脚本的，脚本没有写技能加成就说明。
 * 只渲染成静态的 HTML，store 用替身；算式、干员脚本是真的。
 */
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, expect, test, vi } from "vitest";

const state: Record<string, unknown> = {};
vi.doMock("~/stores/damageCalculatorStore", () => ({
  useDamageCalculatorStore: (select: (s: unknown) => unknown = (s) => s) => select(state),
}));
const Children = ({ children }: { children?: unknown }) => children;
vi.doMock("@heroui/react", () => ({ Chip: Children, Popover: Children, PopoverTrigger: Children, PopoverContent: () => null, Tooltip: Children }));
// 几个计算器模块互相引用，要先从入口进
const { CalculatorHelper } = await import("~/modules/Tool/DamageCalculator/calculator");
const { default: OperatorAttributes } = await import("~/modules/Tool/DamageCalculator/OperatorSection/OperatorAttributes");

const base = {
  maxHp: 2000, atk: 1000, def: 400, magicResistance: 0, cost: 20, blockCnt: 2, attackSpeed: 100, baseAttackTime: 1.3, respawnTime: 70,
  hpRecoveryPerSec: 0, spRecoveryPerSec: 1,
};
const panel = { base: { atk: 1, def: 1, maxHp: 1, attackSpeed: 1 }, skill: { atk: 3456.789, def: 512.0000000001, maxHp: 2345, attackSpeed: 130.5 } };
const engine = (status: string, result: unknown = null) => ({ status, result, error: null });
const ok = { status: "ok", skillId: "s", panel };

const html = (mode: "out_game" | "in_game" | "skill") => renderToStaticMarkup(createElement(OperatorAttributes, { mode }));
/** 一项显示的数 */
const shown = (page: string, label: string) => new RegExp(`<span>${label}</span><div[^>]*>(?:<span[^>]*>)?([^<]*)<`).exec(page)?.[1];
const four = (page: string) => ["攻击力", "防御", "最大生命值", "攻击速度"].map((label) => shown(page, label));
const FROM_ENGINE = "攻击力、防御、生命、攻速来自逐帧引擎，是技能期里加成全部生效时的数（会慢慢叠上去的，刚开技能时更低）。";
const REST = "其余各项是公式估算的。";
const REST_NO_BONUS = "其余各项是公式估算的，没有算技能加成。";
const NO_BONUS = "这一页是公式估算的，没有算技能加成。";

/** 技能黑板里都写着 +80% 攻击力；会不会用上看干员的脚本 */
const pick = (name: string) =>
  Object.assign(state, {
    charData: { name },
    charInput: {
      name, skillKey: "s", frameIndex: 0, phase: { attributesKeyFrames: [{ data: base }] },
      skill: { spData: { spType: "INCREASE_WITH_TIME" }, blackboard: [{ key: "atk", value: 0.8, valueStr: null }] },
    },
  });

beforeEach(() => {
  vi.spyOn(console, "warn").mockImplementation(() => {});
  Object.assign(state, { globalAnalysisResult: CalculatorHelper.createAdditionContext(), engineState: engine("waiting") });
});

test("引擎有技能期面板：四项用引擎的数，取整到两位，写明来历；别的项、别的页签不变", () => {
  pick("赫德雷");
  const [before, inGame, outGame] = [html("skill"), html("in_game"), html("out_game")];
  Object.assign(state, { engineState: engine("ok", ok) });
  const page = html("skill");
  expect(four(page)).toEqual(["3456.79", "512", "2345", "130.50"]);
  // 赫德雷的公式脚本没有写技能加成：其余各项要说明没有算
  expect(page).toContain(`<p>${FROM_ENGINE}${REST_NO_BONUS}</p>`);
  expect(page).not.toContain(NO_BONUS);
  for (const label of ["法术抗性", "费用", "阻挡数", "攻击间隔", "再部署", "每秒技力回复"]) {
    expect(shown(page, label), label).toBeDefined();
    expect(shown(page, label), label).toBe(shown(before, label));
  }
  expect([html("in_game"), html("out_game")]).toEqual([inGame, outGame]);
});

test("引擎有技能期面板，公式脚本也写了技能加成（银灰）：其余各项只说是公式估算的", () => {
  pick("银灰");
  Object.assign(state, { engineState: engine("ok", ok) });
  const page = html("skill");
  expect(four(page)).toEqual(["3456.79", "512", "2345", "130.50"]);
  expect(page).toContain(`<p>${FROM_ENGINE}${REST}</p>`);
});

test("重新计算时沿用上一次的引擎面板", () => {
  pick("赫德雷");
  Object.assign(state, { engineState: engine("computing", ok) });
  expect(four(html("skill"))[0]).toBe("3456.79");
});

test("没有引擎面板，公式脚本写了技能加成（银灰）：显示公式的数，不加说明", () => {
  pick("银灰");
  const page = html("skill");
  expect(four(page)).toEqual(["1800", "400", "2000", "100"]);
  expect(four(html("in_game"))[0]).toBe("1000");
  expect(page).not.toContain("<p>");
});

test("没有引擎面板，公式脚本没有写技能加成：显示公式的数，写明没有算", () => {
  const none = [engine("waiting"), engine("computing"), engine("unsupported"), engine("catalogError"), engine("error"), engine("outdated"),
    // 引擎答不了；旧版本的后端没有这个字段
    engine("ok", { ...ok, status: "unsupported", panel: null }), engine("ok", { ...ok, panel: undefined })];
  // 有伤害脚本但没有写 applySkill 的，和没有脚本的
  for (const name of ["赫德雷", "没有脚本的干员"]) {
    pick(name);
    for (const engineState of none) {
      Object.assign(state, { engineState });
      const page = html("skill");
      expect(four(page), engineState.status).toEqual(["1000", "400", "2000", "100"]);
      expect(page).toContain(`<p>${NO_BONUS}</p>`);
      expect(html("in_game")).not.toContain("<p>");
    }
  }
});
