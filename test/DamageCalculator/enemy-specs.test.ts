/**
 * 敌人词条：每个选项加多少，用哪种控件，上面写了什么字；年代之刺、饮泣之刺跟着难度走。
 * 只渲染成静态的 HTML，三种控件用替身；状态用真实的 store 动作摆，点击在页面上核对。
 */
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeAll, describe, expect, test, vi } from "vitest";
import type { EnemySpecConfig } from "~/modules/Tool/DamageCalculator/EnemySection/EnemySpecSelector";
import { createCalculator } from "./engine/harness";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
type Select = EnemySpecConfig["selects"][number];
interface Control {
  kind: "下拉" | "分段" | "步进";
  label: string;
  value: string;
  pick: (key: string) => void;
}

let store: () => Any;
let configs: Record<string, EnemySpecConfig>;
let mark: Select;
let controls: Control[] = [];
let render: () => { tags: string[]; controls: string[] };
/** 换上这个敌人。数据借一只普通的，换掉 id 和名字 */
let face: (topic: string, grade: number, id: string) => Promise<void>;

beforeAll(async () => {
  await createCalculator();
  const { useDamageCalculatorStore: real } = await import("~/stores/damageCalculatorStore");
  store = real.getState as Any;
  // 静态渲染时 zustand 给的是初始状态，换成当前的
  vi.doMock("~/stores/damageCalculatorStore", () => ({ useDamageCalculatorStore: (select: (s: Any) => unknown = (s) => s) => select(store()) }));
  vi.doMock("~/modules/Tool/components/ToolSelect", () => ({
    default: ({ "aria-label": label, selectedKeys: [value], onChange }: Any) => (controls.push({ kind: "下拉", label, value, pick: (key) => onChange({ target: { value: key } }) }), null),
  }));
  vi.doMock("~/components/ui/SegmentedControl", () => ({
    SegmentedControl: ({ label, value, onChange }: Any) => (controls.push({ kind: "分段", label, value, pick: onChange }), null),
  }));
  vi.doMock("~/components/ui/Stepper", () => ({
    Stepper: ({ label, value, onChange }: Any) => (controls.push({ kind: "步进", label, value: String(value), pick: (key) => onChange(Number(key)) }), null),
  }));
  vi.resetModules();
  await import("~/modules/Tool/DamageCalculator/calculator");
  const { default: Selector, EnemySpecConfigs, FixedSpecTags, Rogue4SkzdwxSelect } = await import("~/modules/Tool/DamageCalculator/EnemySection/EnemySpecSelector");
  configs = EnemySpecConfigs;
  mark = Rogue4SkzdwxSelect;
  render = () => {
    controls = [];
    renderToStaticMarkup(createElement(Selector));
    return {
      tags: [...renderToStaticMarkup(createElement(FixedSpecTags)).matchAll(/<span[^>]*>([^<]*)<\/span>/g)].map(([, text]) => text),
      controls: controls.map(({ kind, label }) => `${kind} ${label}`),
    };
  };
  face = async (topic, grade, id) => {
    if (store().rogueInput.topic !== topic) await store().setRogueKey(topic);
    store().setRogueDifficulty(grade);
    const base = Object.values(store().levels as Record<string, Any>).find((level) => level?.enemies?.length > 1).enemies[1];
    store().setEnemyData({ ...base, id, name: { m_defined: true, m_value: EnemySpecConfigs[id]?.name ?? id } });
  };
}, 60_000);

/** 每个选项的字，和它写进各个槽位的数 */
const gains = ({ options, apply }: Select) =>
  options.map(({ label, key }) => [label, ...apply(String(key)).blackboard.map(({ value }) => Math.round(value * 1e6) / 1e6)]);

test("每个选项加多少。只改字的时候，这张表里的数不该动", () => {
  const table = Object.fromEntries(Object.values(configs).map(({ id, selects }) => [id, selects.map((select) => [select.label, gains(select)])]));
  const reborn = [["重生造物", [["物法减伤 90%", 0.9]]]];
  const growth = [["脱离视野", [["0 秒", 1, 1], ["7.5 秒", 2, 1.2], ["15 秒", 3, 1.4], ["22.5 秒", 4, 1.6], ["30 秒", 5, 1.8]]]];
  expect(table).toEqual({
    enemy_2105_dyrnge: [["起飞", [["否", 0], ["是", -1500]]]],
    enemy_2106_dyremy: [
      ["源石锭", [["0", 1, 1], ["3", 1.15, 1.15], ["6", 1.3, 1.3], ["9", 1.45, 1.45], ["12", 1.6, 1.6], ["15", 1.75, 1.75], ["18", 1.9, 1.9], ["21", 2.05, 2.05], ["24", 2.2, 2.2], ["27", 2.35, 2.35], ["30 以上", 2.5, 2.5]]],
    ],
    enemy_10066_ftxjl: growth,
    enemy_10066_ftxjl_2: growth,
    enemy_2081_skztxs: [["与特蕾西娅的距离", [["≤1.0 减伤 90%", 0.9], ["≤1.5 减伤 75%", 0.75], ["≤2.5 减伤 60%", 0.6], ["≤3.5 减伤 50%", 0.5], [">3.5 减伤 35%", 0.35]]]],
    enemy_2098_skzftx: [["本关固定减伤", [["物法减伤 50%", 0.5]]]],
    enemy_2080_skzlwy: [["攻击能量", [["3 颗 减伤 90%", 0.9], ["2 颗 减伤 60%", 0.6], ["1 颗 减伤 30%", 0.3], ["0 颗", 0]]]],
    enemy_2082_skzdd: [["距离", [["≥2.0 减伤 80%", 0.8], ["<2.0", 0]]]],
    enemy_2089_skzjkl: [["尼卢火", [["0 个", 0], ["1 个 减伤 20%", 0.2], ["2 个 减伤 36%", 0.36], ["3 个 减伤 49%", 0.49], ["4 个 减伤 59%", 0.59], ["5 个 减伤 67%", 0.67]]]],
    enemy_2092_skzamy: [["形态", [["第一 减伤 50%", 0.5], ["第二", 0]]]],
    enemy_2085_skzjxd: [["护盾朝向", [["干员 减伤 80%", 0.8], ["其他", 0]]]],
    enemy_1220_dzoms: reborn,
    enemy_1220_dzoms_2: reborn,
    enemy_1221_dzomg: reborn,
    enemy_1221_dzomg_2: reborn,
  });
  expect([mark.label, gains(mark)]).toEqual(["年代印痕", [["无", 0], ["减伤 50%", 0.5]]]);
});

test("字是短的，减伤写的数和算的一致；面板算式里标的来源就是标题", () => {
  for (const { label, options, apply } of [...Object.values(configs).flatMap(({ selects }) => selects), mark]) {
    expect(label).toMatch(/^[^，。（）]{2,8}$/);
    for (const option of options) {
      const { label: source, blackboard } = apply(String(option.key));
      expect(source).toBe(label);
      const reduced = blackboard.find(({ bbKey }) => bbKey === "enemy_damage_resistance")?.value;
      expect(/减伤 (\d+)%/.exec(option.label)?.[1], option.label).toBe(reduced ? String(Math.round(reduced * 100)) : undefined);
    }
  }
});

describe("用哪种控件", () => {
  test("短选项并排摆开，多的、长的用下拉，只有一项的写成标签", async () => {
    const shown: Record<string, unknown> = {};
    for (const id of Object.keys(configs)) {
      await face("rogue_5", 15, id);
      const { tags, controls: used } = render();
      shown[id] = [...tags, ...used];
    }
    expect(shown).toEqual({
      enemy_2105_dyrnge: ["分段 起飞"],
      enemy_2106_dyremy: ["步进 源石锭"],
      enemy_10066_ftxjl: ["分段 脱离视野"],
      enemy_10066_ftxjl_2: ["分段 脱离视野"],
      enemy_2081_skztxs: ["下拉 与特蕾西娅的距离"],
      enemy_2098_skzftx: ["物法减伤 50%"],
      enemy_2080_skzlwy: ["步进 攻击能量"],
      enemy_2082_skzdd: ["分段 距离"],
      enemy_2089_skzjkl: ["步进 尼卢火"],
      enemy_2092_skzamy: ["分段 形态"],
      enemy_2085_skzjxd: ["分段 护盾朝向"],
      enemy_1220_dzoms: ["物法减伤 90%"],
      enemy_1220_dzoms_2: ["物法减伤 90%"],
      enemy_1221_dzomg: ["物法减伤 90%"],
      enemy_1221_dzomg_2: ["物法减伤 90%"],
    });
  });

  test("选了就写进 store，两条词条互不影响；默认是第一项", async () => {
    const picked = () => store().enemySpec.value.map(({ label, key }: Any) => [label, key]);
    await face("rogue_4", 15, "enemy_2080_skzlwy");
    expect(render().controls).toEqual(["步进 攻击能量", "分段 年代印痕"]);
    expect(controls.map(({ value }) => value)).toEqual(["3", "0"]);
    controls[1].pick("0.5");
    controls[0].pick("1");
    expect(picked()).toEqual([["攻击能量", "0.3"], ["年代印痕", "0.5"]]);
    render();
    expect(controls.map(({ value }) => value)).toEqual(["1", "0.5"]);
  });

  test("数量按档位选，写入原本的键值，攻击能量按颗数而非比例输入", async () => {
    for (const id of ["enemy_2106_dyremy", "enemy_2089_skzjkl", "enemy_2080_skzlwy"]) {
      await face("rogue_5", 15, id);
      const { options } = configs[id].selects[0];
      const counts = options.map(({ count }) => count!).sort((a, b) => a - b);
      expect(counts).toEqual(counts.map((_, i) => i * (id === "enemy_2106_dyremy" ? 3 : 1)));
      for (const { count, key } of options) {
        render();
        controls[0].pick(String(count));
        expect(store().enemySpec.value[0].key).toBe(String(key));
      }
    }
  });

  test("年代印痕只在萨卡兹 N14 起有；年代之刺、饮泣之刺一定在里面，不用选", async () => {
    await face("rogue_4", 13, "enemy_2002_bearmi");
    expect(render()).toEqual({ tags: [], controls: [] });
    store().setRogueDifficulty(14);
    expect(render()).toEqual({ tags: [], controls: ["分段 年代印痕"] });
    await face("rogue_5", 15, "enemy_2002_bearmi");
    expect(render()).toEqual({ tags: [], controls: [] });

    const reduced = () => store().enemySpec.value.map(({ blackboard: [{ value }] }: Any) => value);
    for (const id of ["trap_760_skztzs", "enemy_2073_skzrck"]) {
      await face("rogue_4", 15, id);
      expect([render(), reduced()], id).toEqual([{ tags: ["年代印痕 减伤 50%"], controls: [] }, [0.5]]);
      // 选着它改难度
      store().setRogueDifficulty(13);
      expect([render(), reduced()], id).toEqual([{ tags: [], controls: [] }, [0]]);
      store().setRogueDifficulty(14);
      expect([render(), reduced()], id).toEqual([{ tags: ["年代印痕 减伤 50%"], controls: [] }, [0.5]]);
    }
  });
});
