/**
 * 手填加成的四个框：显示 store 里当前干员的值，换干员跟着变；改一个只换那一个，超出范围的夹住。
 * 只渲染成静态的 HTML，边填边生效的那一段用替身（见 `use-live-text.test.ts`）；真实的输入在页面上核对。
 */
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, expect, test, vi } from "vitest";

let commits: ((text: string) => void)[] = [];
let state: Record<string, unknown> = {};
const useDamageCalculatorStore = Object.assign((select: (s: unknown) => unknown) => select(state), { getState: () => state });
vi.doMock("~/stores/damageCalculatorStore", () => ({ useDamageCalculatorStore }));
vi.doMock("~/modules/Tool/components/ToolSelect", () => ({ default: () => null }));
vi.doMock("~/modules/Tool/DamageCalculator/use-live-text", () => ({
  useLiveText: (value: number, onCommit: (text: string) => void) => (commits.push(onCommit), { text: String(value), setText: () => {}, flush: () => {}, leave: () => {} }),
}));
const { default: OperatorModifier } = await import("~/modules/Tool/DamageCalculator/OperatorSection/OperatorModifier");

const setCharsModifier = vi.fn();
const show = (charName: string, values?: [atkOutPercent: number, atkInPercent: number, atkFinal: number, atkSpd: number]) => {
  const [atkOutPercent, atkInPercent, atkFinal, atkSpd] = values ?? [];
  state = { activeCharName: charName, charInput: values && { attributeModifier: { atkOutPercent, atkInPercent, atkFinal, atkSpd } }, setCharsModifier };
  commits = [];
  const html = renderToStaticMarkup(createElement(OperatorModifier));
  return { values: [...html.matchAll(/<input[^>]* value="([^"]*)"/g)].map(([, value]) => value), canReset: !/<button[^>]* disabled/.test(html) };
};
beforeEach(() => setCharsModifier.mockReset());

test("显示的是当前干员在 store 里的值；都是 0 的没有什么可恢复", () => {
  expect(show("甲", [50, 20, -300, 15])).toEqual({ values: ["50", "20", "-300", "15"], canReset: true });
  expect(show("乙", [0, 0, 0, 0])).toEqual({ values: ["0", "0", "0", "0"], canReset: false });
  // 干员数据还没到
  expect(show("")).toEqual({ values: ["0", "0", "0", "0"], canReset: false });
});

test("改一个只换那一个，别的照 store 里现在的；超出范围的夹住", () => {
  show("甲", [50, 20, -300, 15]);
  commits[1]("99999999");
  expect(setCharsModifier).toHaveBeenLastCalledWith("甲", { atkOutPercent: 50, atkInPercent: 10000, atkFinal: -300, atkSpd: 15 });
  // 渲染以后别的框已经改过了
  state = { ...state, charInput: { attributeModifier: { atkOutPercent: 7, atkInPercent: 0, atkFinal: 0, atkSpd: 0 } } };
  commits[3]("-12");
  expect(setCharsModifier).toHaveBeenLastCalledWith("甲", { atkOutPercent: 7, atkInPercent: 0, atkFinal: 0, atkSpd: -12 });
});
