/**
 * 藏品卡片、小图标和它的悬停提示、「干员当前生命」上写了什么字：只有名字、游戏自己的说明，和控件、标签上的几个字，没有解释的句子
 * （docs/03-relic-adaptation-guide.md 第 5.7 节）。只渲染成静态的 HTML，点击在页面上核对。
 */
import { createElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeAll, expect, test, vi } from "vitest";
import { layerLabel, shownLayerCap } from "~/modules/Tool/DamageCalculator/relics/layer-limit";
import type { RelicDataExt, RelicWrapper } from "~/types/gameData";
import fixture from "./data/relic-routing.json";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
type Relic = RelicDataExt & RelicWrapper;

let useTopic: (topic: string, selected?: string[]) => Relic[];
let card: (relic: Relic) => string;
let icon: (relic: Relic) => { tooltip: string; tile: string };
let ownWords: (relic: Relic) => string[];
let hpOption: () => string;

/** 去掉标签，只留字。输入框里的数在属性里，不算 */
const textOf = (html: string) => html.replace(/<[^>]*>/g, "");

beforeAll(async () => {
  for (const k of ["log", "group", "groupCollapsed", "groupEnd"] as const) vi.spyOn(console, k).mockImplementation(() => {});
  let state: Any;
  vi.doMock("~/stores/damageCalculatorStore", () => ({ useDamageCalculatorStore: (select: (s: Any) => unknown = (s) => s) => select(state) }));
  // 悬停提示平时不渲染，这里和图标一起摆出来
  const Tooltip = ({ content, children }: { content: ReactNode; children: ReactNode }) => [createElement("section", { key: 0 }, content), children];
  vi.doMock("@heroui/react", () => ({ Tooltip, Form: ({ children }: { children: ReactNode }) => children }));
  vi.resetModules();
  // 几个计算器模块互相引用，要先从入口进
  await import("~/modules/Tool/DamageCalculator/calculator");
  const { getRelicsData, getRelicWrappers } = await import("~/stores/damageCalculator/calcUtils/relicUtils");
  const { getDisabledRelicIds } = await import("~/modules/Tool/DamageCalculator/relics/availability");
  const { getRelicCondition } = await import("~/modules/Tool/DamageCalculator/relics/conditions");
  const { getRelicNotes } = await import("~/modules/Tool/DamageCalculator/relics/notes");
  const { default: RelicsContainer } = await import("~/modules/Tool/DamageCalculator/RelicSection/RelicsContainer");
  const { default: RelicItem } = await import("~/modules/Tool/DamageCalculator/RelicSection/RelicItem");
  const { default: OperatorHpOption } = await import("~/modules/Tool/DamageCalculator/RelicSection/OperatorHpOption");
  hpOption = () => renderToStaticMarkup(createElement(OperatorHpOption));

  useTopic = (topic, relics = []) => {
    const own = Object.fromEntries(
      Object.entries(fixture.relics).flatMap(([id, relic]) => (relic.topic === topic ? [[id, { ...relic, type: "RELIC", pinyin: "x", rarity: "RARE" }]] : [])),
    );
    const data = getRelicsData({ [topic]: own } as Any, { [topic]: own } as Any, topic as Any);
    const wrappers = getRelicWrappers(data);
    const all = Object.keys(data).map((id) => ({ ...data[id], ...wrappers[id] }));
    for (const id of getDisabledRelicIds(all)) wrappers[id].disabled = true;
    state = { rogueInput: { topic, [topic]: { relics } }, relicDataMap: { [topic]: data }, relicWrapperMap: { [topic]: wrappers } };
    return Object.keys(data).map((id) => ({ ...data[id], ...wrappers[id] }));
  };
  card = ({ id }) => {
    const { topic } = state.rogueInput;
    const html = renderToStaticMarkup(createElement(RelicsContainer, { relicsWrappers: state.relicWrapperMap[topic], showIds: [id] }));
    // 图后面的才是这张卡片的字，前面是列表的标题
    return html.slice(html.indexOf("/>", html.indexOf("lazy-image")) + 2);
  };
  icon = (relic) => {
    const html = renderToStaticMarkup(createElement(RelicItem, { relicWrapper: state.relicWrapperMap[state.rogueInput.topic][relic.id] }));
    const [tooltip, tile] = html.split("</section>");
    return { tooltip, tile };
  };
  ownWords = (relic) => {
    if (relic.disabled) return [];
    const condition = getRelicCondition(relic);
    const cap = shownLayerCap(relic);
    return [
      ...getRelicNotes(relic).map((note) => `未计入${note}`),
      ...(condition ? [condition.label] : []),
      ...(relic.hasLayer ? [`${layerLabel(relic)}${cap === undefined ? "" : `/ ${cap}`}`] : []),
    ];
  };
}, 60_000);

test("每一张卡片上只有名字、游戏自己的说明和控件上的字", () => {
  for (const topic of ["rogue_1", "rogue_2", "rogue_3", "rogue_4", "rogue_5", "rogue_6"])
    for (const relic of useTopic(topic)) expect(textOf(card(relic)), relic.id).toBe([relic.name, relic.usage, ...ownWords(relic)].join(""));
});

test("带条件的：一行勾选框加文字，写在说明下面，点文字也能勾", () => {
  const relic = useTopic("rogue_5").find(({ id }) => id === "rogue_5_relic_custog_7")!;
  const html = card(relic);
  expect(html).toMatch(/持续10秒<\/div><label [^>]*><input type="checkbox" [^>]*checked=""\/><span>失衡后 10 秒内<\/span><\/label>/);
  // 小图标没有地方放字：角上一个框，字在悬停提示里
  const { tooltip, tile } = icon(relic);
  expect(textOf(tooltip)).toBe(`${relic.usage}失衡后 10 秒内`);
  expect(textOf(tile)).toBe("");
  expect(tile).toContain('type="checkbox"');
});

test("层数写着上限；没有算进结果的只有标签和是哪一样", () => {
  const relics = useTopic("rogue_5");
  const of = (id: string) => relics.find((relic) => relic.id === id)!;
  expect(ownWords(of("rogue_5_relic_legacy_156"))).toEqual(["层数/ 40"]);
  expect(card(of("rogue_5_relic_legacy_156"))).toMatch(/value="40"/);
  expect(textOf(icon(of("rogue_5_relic_legacy_156")).tile)).toBe("/40");
  expect(ownWords(of("rogue_5_relic_return_25"))).toEqual(["未计入回复生命"]);
  expect(textOf(icon(of("rogue_5_relic_return_25")).tooltip)).toBe(`${of("rogue_5_relic_return_25").usage}未计入回复生命`);
});

test("层数框里填的是人数、件数的，框前面写明填什么；上限只有 1 层的没有层数框，用勾选", () => {
  const words = (topic: string, id: string) => ownWords(useTopic(topic).find((relic) => relic.id === id)!);
  expect(words("rogue_3", "rogue_3_relic_fight_20")).toEqual(["人数"]); // 不灭的火炬
  expect(words("rogue_5", "rogue_5_relic_raidian_1")).toEqual(["数量/ 10"]); // 电弧的掌机
  expect(words("rogue_6", "rogue_6_relic_cargo_2")).toEqual(["零件/ 99"]); // 悲伤的红
  expect(words("rogue_6", "rogue_6_start_4")).toEqual(["新区域"]); // 襁褓九头蛇
  expect(words("rogue_5", "rogue_5_relic_legacy_154")).toEqual(["阻挡着敌人"]); // 手镯轮
  // 后面还跟着上限的，前面最多两个字：窗口 1024px 时卡片只有 181px 宽，再长就伸出去了
  const capped = ["rogue_2", "rogue_3", "rogue_4", "rogue_5", "rogue_6"].flatMap((topic) => useTopic(topic).filter((relic) => relic.hasLayer && shownLayerCap(relic) !== undefined));
  expect(capped.length).toBeGreaterThan(0);
  expect(capped.filter((relic) => layerLabel(relic).length > 2).map(({ name }) => name)).toEqual([]);
  // 默认不勾的，卡片上的框是空的
  const curse = useTopic("rogue_4").find(({ id }) => id === "rogue_4_relic_curse_5")!;
  expect(card(curse)).toMatch(/<input type="checkbox" aria-label="未叙魔王残片：这名干员有负荷"\/><span>这名干员有负荷<\/span>/);
});

test("干员当前生命：选项后面跟着带了的、这时吃得到加成的藏品；没有藏品的选项照样在；都没带就不显示", () => {
  const [tonic, stim] = ["rogue_2_relic_fight_140", "rogue_2_relic_fight_141"];
  /** 每个选项的字，选中的打星号 */
  const options = (relics: string[]) => {
    useTopic("rogue_2", relics);
    return [...hpOption().matchAll(/<button [^>]*aria-pressed="(\w+)"[^>]*>(.*?)<\/button>/g)].map(([, on, html]) => (on === "true" ? "*" : "") + html.replace(/<[^>]*>/g, " ").trim().replace(/ {2,}/g, "|"));
  };
  expect(options([tonic, stim])).toEqual(["*满血|古乔治营养原浆", "30% 生命|紧急活性剂"]);
  expect(options([stim])).toEqual(["满血", "*30% 生命|紧急活性剂"]);
  expect(textOf(hpOption())).toBe("干员当前生命满血30% 生命紧急活性剂");
  expect(options(["rogue_2_relic_fight_122"])).toEqual([]);
  expect(hpOption()).toBe("");
});
