/** 数字输入框里的字：平时跟着 store 走，正在输入时留着输入的字，提交之后又跟着 store */
import { beforeEach, expect, test, vi } from "vitest";

/** 组件里只有一个 `useState`，用一个变量代替，就能模拟重新渲染 */
let cell: unknown;
vi.doMock("react", () => ({ useState: (initial: unknown) => [cell === undefined ? initial : cell, (value: unknown) => void (cell = value)] }));
const { useDraftText } = await import("~/modules/Tool/DamageCalculator/use-draft-text");
const onCommit = vi.fn();
beforeEach(() => {
  cell = undefined;
  onCommit.mockReset();
});

test("store 里的数从别处改了，框里跟着变；没有改过就离开，不写回去", () => {
  expect(useDraftText(3, onCommit).text).toBe("3");
  expect(useDraftText(7, onCommit).text).toBe("7");
  useDraftText(7, onCommit).commit();
  expect(onCommit).not.toHaveBeenCalled();
});

test("输入中的字留着；提交之后显示 store 里夹过的数", () => {
  useDraftText(3, onCommit).setText("999");
  expect(useDraftText(3, onCommit).text).toBe("999");
  useDraftText(3, onCommit).commit();
  expect(onCommit).toHaveBeenCalledExactlyOnceWith("999");
  expect(useDraftText(15, onCommit).text).toBe("15");
});

test("清空也算改过", () => {
  useDraftText(3, onCommit).setText("");
  expect(useDraftText(3, onCommit).text).toBe("");
  useDraftText(3, onCommit).commit();
  expect(onCommit).toHaveBeenCalledExactlyOnceWith("");
});
