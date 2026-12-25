/**
 * 手填加成的四个框：显示 store 里当前干员的值，换干员跟着变；输入中的字提交之后换成夹过的数。
 * 只渲染成静态的 HTML，输入框用替身；真实的输入在页面上核对。
 */
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, expect, test, vi } from "vitest";

type Input = { label: string; value: string; onBlur: () => void };
let inputs: Input[] = [];
const state: Record<string, unknown> = {};
vi.doMock("~/stores/damageCalculatorStore", () => ({ useDamageCalculatorStore: (select: (s: unknown) => unknown) => select(state) }));
vi.doMock("@heroui/react", () => ({ Input: (props: Input) => (inputs.push(props), null) }));
const { default: OperatorModifier } = await import("~/modules/Tool/DamageCalculator/OperatorSection/OperatorModifier");

const setCharsModifier = vi.fn();
const show = (charName: string, atkOutPercent: number, atkInPercent: number, atkFinal: number, atkSpd: number) => {
  Object.assign(state, { activeCharName: charName, charInput: { attributeModifier: { atkOutPercent, atkInPercent, atkFinal, atkSpd } }, setCharsModifier });
  inputs = [];
  renderToStaticMarkup(createElement(OperatorModifier));
  return inputs.map(({ value }) => value);
};
beforeEach(() => setCharsModifier.mockReset());

test("显示的是当前干员在 store 里的值", () => {
  expect(show("甲", 50, 20, -300, 15)).toEqual(["50", "20", "-300", "15"]);
  expect(show("乙", 0, 0, 0, 0)).toEqual(["0", "0", "0", "0"]);
});

test("没有改过就失去焦点：不写 store", () => {
  show("甲", 50, 20, -300, 15);
  inputs[0].onBlur();
  expect(setCharsModifier).not.toHaveBeenCalled();
});

test("干员数据还没到：显示 0", () => {
  Object.assign(state, { activeCharName: "", charInput: undefined });
  inputs = [];
  renderToStaticMarkup(createElement(OperatorModifier));
  expect(inputs.map(({ value }) => value)).toEqual(["0", "0", "0", "0"]);
});
