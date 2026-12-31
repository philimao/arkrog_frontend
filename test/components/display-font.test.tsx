import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter } from "react-router";
import { expect, test, vi } from "vitest";
import SelectorBanner from "~/modules/RelicFree/Selector/SelectorBanner";
import { fitNumeral } from "~/modules/Tool/DamageCalculator/layout/parts";
import type { RogueKey, TopicData } from "~/types/gameData";

// parts 还导出浏览器下拉框，计算字宽不需要挂载它。
vi.mock("~/modules/Tool/components/ToolSelect", () => ({ default: () => null }));

const topic = (id: RogueKey, name_en = ""): TopicData => ({ id, name: id, name_en, lineText: "", startTime: 0 });

function renderBanner(currentTopic: TopicData) {
  const topics = {
    rogue_1: topic("rogue_1"),
    rogue_2: topic("rogue_2"),
    rogue_3: topic("rogue_3"),
    rogue_4: topic("rogue_4"),
    rogue_5: topic("rogue_5"),
    rogue_6: topic("rogue_6"),
    [currentTopic.id]: currentTopic,
  };
  return renderToStaticMarkup(
    <MemoryRouter>
      <SelectorBanner topics={topics} currentTopic={currentTopic} />
    </MemoryRouter>,
  );
}

test("银凇标题的 O 和下钩在同一文本节点，数据仍保留原字", () => {
  const original = "EXPEDITIONER'S JǪKLUMARKAR";
  const silver = Object.freeze(topic("rogue_3", original));
  const html = renderBanner(silver);
  expect(html).toContain("</span> <span>JO\u0328KLUMARKAR</span>");
  expect(html.normalize("NFC")).toContain("<span>JǪKLUMARKAR</span>");
  expect(silver.name_en).toBe(original);
  expect(renderBanner(topic("rogue_3", original.normalize("NFD")))).toBe(html);
});

test("其他主题保留原字，未分组的标题不套用六主题样式", () => {
  const html = renderBanner(topic("rogue_4", "SARKAZ'S JǪKLUMARKAR"));
  expect(html).toContain("</span> <span>JǪKLUMARKAR</span>");
  expect(renderBanner(topic("rogue_3", "NEW TITLE"))).not.toContain("yyj-topic-title");
});

test("长数字的容器留出实际字宽和字距，窄数字优先保留字号", () => {
  const size = (text: string) => parseFloat((fitNumeral(text) as { "--fit": string })["--fit"]);
  // 七个 4、两个千分位逗号和九个字符的字距。
  const em = 7 * 0.638 + 2 * 0.2725 + 9 * 0.022;
  expect(size("4,444,444") * em).toBeLessThanOrEqual(100);
  expect(size("1,111,111")).toBeGreaterThan(size("4,444,444"));
});
