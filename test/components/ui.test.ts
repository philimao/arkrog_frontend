/**
 * `app/components/ui/` 里的通用小组件，和标题组件里的切换。
 * 只渲染成静态的 HTML，看语义对不对（单选、按钮、展开状态）；真实的点击和键盘在页面上核对。
 */
import { createElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, test, vi } from "vitest";

type TooltipProps = { content: string; isOpen: boolean; children: ReactNode };
const tooltips: TooltipProps[] = [];
vi.doMock("@heroui/react", () => ({ Tooltip: (props: TooltipProps) => (tooltips.push(props), props.children) }));
const { SegmentedControl } = await import("~/components/ui/SegmentedControl");
const { Tag } = await import("~/components/ui/Tag");
const { HelpTip } = await import("~/components/ui/HelpTip");
const { Collapse } = await import("~/components/ui/Collapse");
const { StyledTitle } = await import("~/modules/Tool/components/Shared");

/** 标签的属性，不带样式类名 */
const tagsOf = (html: string, name: string) =>
  [...html.matchAll(new RegExp(`<${name}\\b([^>]*)>`, "g"))].map(([, attributes]) =>
    Object.fromEntries([...attributes.matchAll(/([\w-]+)="([^"]*)"/g)].filter(([, key]) => key !== "class").map(([, key, value]) => [key, value])),
  );

test("分段按钮是一组同名的原生单选框，选中的只有一个；数字选项另有标记，用数字字体", () => {
  const options = [{ value: "asap", label: "够一次就放" }, { value: "2", label: "2" }, { value: "3", label: "3" }];
  const html = renderToStaticMarkup(createElement(SegmentedControl, { options, value: "2", onChange: vi.fn(), label: "怎么放" }));
  expect(tagsOf(html, "div")[0]).toEqual({ role: "radiogroup", "aria-label": "怎么放" });
  const inputs = tagsOf(html, "input");
  expect(inputs.map(({ type, value }) => [type, value])).toEqual([["radio", "asap"], ["radio", "2"], ["radio", "3"]]);
  expect(new Set(inputs.map(({ name }) => name)).size).toBe(1);
  expect(inputs.map((input) => "checked" in input)).toEqual([false, true, false]);
  // 每格的字都在自己的 label 里，点字也能选
  expect(html.match(/<label[^>]*><input[^>]*><span[^>]*>[^<]+<\/span><\/label>/g)).toHaveLength(3);
  expect(tagsOf(html, "span").map((span) => "data-numeric" in span)).toEqual([false, true, true]);
});

test("一页上有两组时，单选框的名字不重样", () => {
  const control = (label: string) => createElement(SegmentedControl, { key: label, options: [{ value: "1", label: "是" }], value: "1", onChange: vi.fn(), label });
  const html = renderToStaticMarkup(createElement("div", null, control("甲"), control("乙")));
  expect(new Set(tagsOf(html, "input").map(({ name }) => name)).size).toBe(2);
});

test("标签：内容和别的属性照传", () => {
  expect(renderToStaticMarkup(createElement(Tag, { tone: "warning", role: "status" }, "计算中"))).toMatch(/^<span role="status" class="[^"]*">计算中<\/span>$/);
});

test("问号：一开始不打开；读屏直接念那句话", () => {
  const html = renderToStaticMarkup(createElement(HelpTip, { text: "周围敌人防御降低" }));
  expect(tooltips.at(-1)).toMatchObject({ content: "周围敌人防御降低", isOpen: false });
  expect(tagsOf(html, "button")).toEqual([{ type: "button", "aria-label": "周围敌人防御降低" }]);
});

test("折叠条：默认收着，不渲染内容；标题指向放内容的那一层", () => {
  const html = renderToStaticMarkup(createElement(Collapse, { title: "计算假设", count: 3, children: "里面的字" }));
  const [button] = tagsOf(html, "button");
  expect(button).toMatchObject({ type: "button", "aria-expanded": "false" });
  expect(html).toContain(`id="${button["aria-controls"]}"`);
  expect(html).toMatch(/计算假设<\/b><span[^>]*>3<\/span>/);
  expect(html).not.toContain("里面的字");
});

test("标题右侧的切换是按钮，写明现在是哪一个；标题后面能跟标签；没有切换的不多出按钮", () => {
  const title = (props: object) =>
    renderToStaticMarkup(createElement(StyledTitle, { children: ["伤害结果", createElement(Tag, { key: "tag" }, "内测")], ...props }));
  const html = title({ modes: ["简洁", "详细"], activeMode: "详细", setActiveMode: vi.fn() });
  expect(html).toMatch(/伤害结果<span[^>]*>内测<\/span>/);
  expect(tagsOf(html, "button")).toEqual([{ type: "button", "aria-pressed": "false" }, { type: "button", "aria-pressed": "true" }]);
  expect(title({})).not.toContain("<button");
});
