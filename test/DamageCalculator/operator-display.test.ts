/**
 * 干员配置那几个控件：没解锁的技能、带不了的模组置灰，等级框显示当前等级和范围；主题开关和技能摘要；只有旧公式看的几项什么时候才摆。
 * 只渲染成静态的 HTML，下拉用替身；状态用真实的 store 动作摆，点击在页面上核对。
 */
import { createElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeAll, expect, test, vi } from "vitest";
import { createCalculator } from "./engine/harness";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
let selects: Record<string, Any> = {};
let render: () => string;
let store: () => Any;
let pick: (name: string) => void;
beforeAll(async () => {
  await createCalculator();
  const { useDamageCalculatorStore: real } = await import("~/stores/damageCalculatorStore");
  const { useGameDataStore } = await import("~/stores/gameDataStore");
  const { skill_table, uniequip_table } = useGameDataStore.getState() as Any;
  store = real.getState as Any;
  pick = (name) => store().setActiveCharName(name, skill_table, uniequip_table);
  pick("银灰");
  // 静态渲染时 zustand 给的是初始状态，换成当前的
  const useDamageCalculatorStore = Object.assign((select: (s: Any) => unknown = (s) => s) => select(store()), { getState: store });
  vi.doMock("~/stores/damageCalculatorStore", () => ({ useDamageCalculatorStore }));
  vi.doMock("~/modules/Tool/components/ToolSelect", () => ({ default: (props: Any) => ((selects[props["aria-label"]] = props), null) }));
  // 模组的下拉平时不渲染，这里摆出来
  const Children = ({ children }: { children: ReactNode }) => children;
  vi.doMock("@heroui/react", () => ({ Tooltip: Children, Popover: Children, PopoverTrigger: Children, PopoverContent: Children }));
  for (const path of ["~/components/Character/Operator/OperatorAvatar", "~/components/Character/CustomIcon"]) vi.doMock(path, () => ({ default: () => null }));
  vi.doMock("~/modules/Tool/DamageCalculator/OperatorSection/OperatorModifier", () => ({ default: () => null }));
  const usePanelItems = () => ({});
  vi.doMock("~/modules/Tool/DamageCalculator/OperatorSection/OperatorAttributes", () => ({ default: () => null, PanelNumber: () => null, usePanelItems }));
  vi.resetModules();
  // 几个计算器模块互相引用，要先从入口进
  await import("~/modules/Tool/DamageCalculator/calculator");
  const { default: OperatorConfig } = await import("~/modules/Tool/DamageCalculator/OperatorSection/OperatorConfig");
  render = () => {
    selects = {};
    return renderToStaticMarkup(createElement(OperatorConfig));
  };
}, 60_000);

const textOf = (html: string) => html.replace(/<[^>]+>/g, "|").replace(/\|+/g, "|");
const level = (html: string) => /<input[^>]*aria-label="等级"[^>]*>/.exec(html)![0];
/** 模组下拉：收起时写什么，每一项能不能点、选没选中 */
const equip = (html: string) => ({
  closed: textOf(/<button[^>]*aria-label="模组"[^>]*>(.*?)<\/button>/.exec(html)![1]).split("|")[0],
  options: [...html.matchAll(/<button([^>]*aria-pressed="(?:true|false)"[^>]*)>(未装配|Lv\.\d)<\/button>/g)].map(([, attributes, text]) => `${text}${attributes.includes('aria-pressed="true"') ? "*" : ""}${/ disabled/.test(attributes) ? "×" : ""}`),
});

test("满练：都能选，没有置灰的", () => {
  const html = render();
  for (const label of ["精英化", "技能等级"]) expect(selects[label].isDisabled, label).toBeFalsy();
  expect(selects["技能"].disabledKeys).toEqual([]);
  expect(equip(html)).toEqual({ closed: "X · Lv.3", options: ["未装配", "Lv.1", "Lv.2", "Lv.3*"] });
  expect(level(html)).toMatch(/title="可填 1～90".* value="90"/);
});

test("精英 0：没解锁的技能置灰并说明，模组带不了、写「未装配」", () => {
  store().setPhaseLevel("0");
  const html = render();
  const skill = selects["技能"];
  expect(skill.disabledKeys).toEqual(["skchr_svrash_2", "skchr_svrash_3"]);
  expect(skill.array.map(skill.getDescription)).toEqual([undefined, "当前练度没有解锁", "当前练度没有解锁"]);
  expect(selects["技能等级"].array).toHaveLength(4);
  expect(equip(html)).toEqual({ closed: "未装配", options: ["未装配*", "Lv.1×", "Lv.2×", "Lv.3×"] });
  expect(html).toContain("当前练度没有解锁");
  expect(level(html)).toMatch(/title="可填 1～50".* value="50"/);
  store().setPhaseLevel("2");
});

test("第三行展示技能和模组，萨卡兹与界园改放主题开关，没有输出条件时不另起一行", async () => {
  const switches = (html: string) => [...html.matchAll(/role="switch" aria-checked="(\w+)" aria-label="([^"]+)"/g)].map(([, on, label]) => `${label} ${on}`);
  await store().setRogueKey("rogue_6");
  expect(switches(render())).toEqual([]);
  expect(textOf(render())).toMatch(/初始 \|\d+\| \|消耗 \|\d+\| .*X-雪境羽兽护理套组/);
  await store().setRogueKey("rogue_4");
  expect(switches(render())).toEqual(["思维负荷混乱 false"]);
  store().setRogueThoughtLoad("CONFUSION");
  expect(switches(render())).toEqual(["思维负荷混乱 true"]);
  await store().setRogueKey("rogue_5");
  store().setDygmnyTile(true);
  expect(switches(render())).toEqual(["伺烛客 false", "在化境地块上 true"]);
  expect(textOf(render())).not.toContain("初始 |");
  store().setDygmnyTile(false);
});

test("主题开关占用第三行时，完整摘要跟在输出条件右边，测量空间前保持隐藏", async () => {
  const option = { key: "enemyCount", kind: "count", label: "敌人数量", min: 1, max: 6, default: 1 };
  const skill = { id: store().charInput.skillKey, scenarioOptions: [option] };
  store().setEngineCatalog({ schemaVersion: 0, operators: [{ id: "x", name: "银灰", tokenIds: [], skills: [skill] }], noDamageSkills: {} });
  try {
    for (const topic of ["rogue_4", "rogue_5"]) {
      await store().setRogueKey(topic);
      const html = render();
      expect(html).toMatch(/aria-label="输出条件".*visibility:hidden.*初始 .*消耗 .*X-雪境羽兽护理套组/);
      expect(html).toContain('aria-label="技能与模组说明"');
    }
  } finally {
    store().setEngineCatalog(null);
  }
});

test("只有旧公式看的几项：引擎接入了当前技能就不摆，没有接入、或者取不到引擎的清单时照旧", () => {
  const catalog = (name: string, id: string) => ({ schemaVersion: 0, operators: [{ id: "x", name, tokenIds: [], skills: [{ id, scenarioOptions: [] }] }], noDamageSkills: {} });
  const cases = [["维什戴尔", "skchr_wisdel_3", "攻击主目标"], ["司霆惊蛰", "skchr_leizi2_3", "单次攻击电流判定数"], ["寒芒克洛丝", "skchr_kroos2_2", "攻击空中单位"]];
  for (const [name, skillId, label] of cases) {
    pick(name);
    expect(store().charInput.skillKey).toBe(skillId);
    const shown = (known: Any, status: string) => {
      store().setEngineCatalog(known);
      store().setEngineState({ status, result: null, error: null });
      return render().includes(label);
    };
    expect([shown(catalog(name, skillId), "ok"), shown(catalog(name, "别的技能"), "unsupported"), shown(null, "waiting"), shown(null, "catalogError")], name).toEqual([false, true, false, true]);
  }
  store().setEngineCatalog(null);
  store().setEngineState({ status: "waiting", result: null, error: null });
});
