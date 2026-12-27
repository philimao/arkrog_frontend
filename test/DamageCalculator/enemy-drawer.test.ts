/**
 * 敌人抽屉：列出来的是不是当前关卡的敌人，点了以后和在「敌人」区块里点是不是一样，机制怎么显示、什么时候不显示。
 * 只渲染成静态的 HTML，抽屉的外壳用替身；状态用真实的 store 动作摆，开关、键盘、滚动在页面上核对。
 */
import { createElement, type ReactElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeAll, beforeEach, expect, test, vi } from "vitest";
import type { EnemyAbility } from "~/types/gameData";
import { createCalculator, loadSample, type Calculator } from "./engine/harness";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;

let calculator: Calculator;
let store: () => Any;
let snapshot: () => Any;
/** 抽屉里的内容：标题、中间、底下 */
let drawer: () => { title: string; body: string; footer: string };
/** 「敌人」区块 */
let section: () => string;
/** 格子上的一个个敌人 */
let cells: () => { name: string; selected: boolean; click: () => void }[];
/** 抽屉登记的副作用 */
let effects: (() => unknown)[] = [];
const scrolled = vi.fn();

const text = (html: string) => html.replace(/<[^>]*>/g, "");
const names = (html: string) => [...html.matchAll(/<button type="button" aria-pressed="[^"]*"[^>]*>(.*?)<\/button>/g)].map(([, inner]) => text(inner));

beforeAll(async () => {
  calculator = await createCalculator();
  const { useDamageCalculatorStore: real } = await import("~/stores/damageCalculatorStore");
  const { snapshotTopic } = await import("~/stores/damageCalculator/calcUtils/savedTopic");
  store = real.getState as Any;
  snapshot = () => JSON.parse(JSON.stringify(snapshotTopic(store())));
  // 静态渲染时 zustand 给的是初始状态，换成当前的
  vi.doMock("~/stores/damageCalculatorStore", () => ({ useDamageCalculatorStore: (select: (s: Any) => unknown = (s) => s) => select(store()) }));
  // 静态渲染不跑副作用，也没有真的元素：副作用记下来自己跑，元素给个替身，它的 scrollIntoView 和新版浏览器一样返回 Promise
  vi.doMock("react", async (original) => ({
    ...(await original<object>()),
    useEffect: (run: () => unknown) => void effects.push(run),
    useRef: (initial: unknown) => ({ current: initial ?? { scrollIntoView: (...args: unknown[]) => (scrolled(...args), Promise.resolve()) } }),
  }));
  let shell: Any;
  vi.doMock("~/components/ui/Drawer", () => ({ Drawer: (props: Any) => ((shell = props), null) }));
  vi.doMock("~/modules/Tool/components/ExpressionDisplay", () => ({ default: ({ expression }: Any) => expression.calculate() }));
  vi.doMock("~/components/Character/Enemy/EnemyAvatar", () => ({ default: ({ displayName }: Any) => displayName }));
  for (const path of ["~/modules/Tool/components/ToolSelect", "~/modules/Tool/components/ToolButton", "~/modules/Tool/DamageCalculator/EnemySection/EnemyDisplay"])
    vi.doMock(path, async (original) => ({ ...(path.endsWith("EnemyDisplay") ? await original<object>() : {}), default: () => null }));
  vi.resetModules();
  // 几个计算器模块互相引用，要先从入口进
  await import("~/modules/Tool/DamageCalculator/calculator");
  const { default: EnemyDrawer } = await import("~/modules/Tool/DamageCalculator/EnemySection/EnemyDrawer");
  const { default: EnemyGrid } = await import("~/modules/Tool/DamageCalculator/EnemySection/EnemyGrid");
  const { default: StageSelector } = await import("~/modules/Tool/DamageCalculator/EnemySection/StageSelector");
  drawer = () => {
    effects = [];
    renderToStaticMarkup(createElement(EnemyDrawer, { open: true, onClose: vi.fn() }));
    const [title, body, footer] = [shell.title, shell.children, shell.footer].map((part) => renderToStaticMarkup(createElement("div", null, part)));
    return { title, body, footer };
  };
  section = () => renderToStaticMarkup(createElement(StageSelector));
  cells = () =>
    ((EnemyGrid({}) as ReactElement<Any>).props.children as ReactElement<Any>[]).map(({ props }) => ({
      name: props.children.props.displayName,
      selected: props["aria-pressed"],
      click: props.onClick,
    }));
}, 60_000);

beforeEach(async () => {
  await calculator.prepare(loadSample("银灰三技能打高普尼克"));
});

const setAbilities = (abilityList?: EnemyAbility[]) => store().setEnemyData({ ...store().enemyData, abilityList });

test("只列当前关卡的敌人，木桩也在；换了关卡跟着换；「敌人」区块里是同一组格子", async () => {
  const listed = () => names(drawer().footer);
  const inLevel = () => store().levelData.enemies.map((enemy: Any) => enemy.displayName?.m_value || enemy.name.m_value);
  // 年代印痕只在关卡文件里有，玩家见不到，不列
  expect(inLevel()).toContain("年代印痕");
  expect(listed()).toEqual(inLevel().filter((name: string) => name !== "年代印痕"));
  expect(listed()[0]).toBe("木桩");
  expect(names(section())).toEqual(listed());

  const before = listed();
  await store().setRogueKey("rogue_6");
  await store().setRogueStageId("ro6_n_1_1");
  expect(listed()).toEqual(inLevel());
  expect(listed()).not.toEqual(before);
  expect(names(section())).toEqual(listed());
});

test("点了立刻生效：敌人、面板、词条、存下来的选择，和直接换成它一样；标题和选中的格子跟着变", () => {
  const state = () => JSON.parse(JSON.stringify([store().enemyData, store().enemyBase, store().enemySpec, store().enemyConfig, snapshot()]));
  for (const { name, click } of cells()) {
    click();
    const clicked = state();
    expect(cells().filter(({ selected }) => selected).map((cell) => cell.name)).toEqual([name]);
    expect(text(drawer().title)).toContain(name);
    // 换成别的再换回来，中间不留下东西
    const enemy = store().levelData.enemies.find(({ id }: Any) => id === store().enemyData.id);
    store().setEnemyData(store().levelData.enemies.at(-1));
    store().setEnemyData(enemy);
    expect(clicked).toEqual(state());
    expect(snapshot().enemyName).toBe(enemy.id);
  }
});

test("没有机制的整块不显示：以前缓存的关卡数据没有这一项，图鉴里没写的是空的", () => {
  expect(store().enemyData).not.toHaveProperty("abilityList");
  const without = drawer().body;
  setAbilities([]);
  expect(drawer().body).toBe(without);
  setAbilities([{ text: "无法移动", textFormat: "NORMAL" }]);
  expect(drawer().body.length).toBeGreaterThan(without.length);
});

test("机制照原文显示：标记去掉、里面的字加粗，原文自己的尖括号和换行留着，能沉默的带标签，小标题单独一行", () => {
  setAbilities([
    { text: "第一形态", textFormat: "TITLE" },
    { text: "攻击会<$ba.stun>晕眩</>目标，优先攻击<乌萨斯平民>", textFormat: "SILENCE" },
    { text: "<@eb.key>指令</>下达时：\r\n攻击力提升", textFormat: "NORMAL" },
  ]);
  const { body } = drawer();
  expect(body).toContain("攻击会<strong>晕眩</strong>目标，优先攻击&lt;乌萨斯平民&gt;</div><span");
  expect(body).toContain("<strong>指令</strong>下达时：\r\n攻击力提升");
  expect(body).not.toMatch(/ba\.stun|eb\.key|&lt;\/&gt;/);
  expect(body.match(/可沉默/g)).toHaveLength(1);
  expect(body).toMatch(/<div class="[^"]*">第一形态<\/div>/);
});

test("机制只用来看：带不带它，发给后端的都一样", () => {
  const before = calculator.build();
  setAbilities([{ text: "无法移动", textFormat: "NORMAL" }]);
  expect(calculator.build()).toEqual(before);
});

test("换敌人时滚回顶部，不把 scrollIntoView 的返回值当清理函数交给 React", () => {
  drawer();
  expect(effects.map((run) => run())).toEqual([undefined]);
  expect(scrolled).toHaveBeenCalledOnce();
});
