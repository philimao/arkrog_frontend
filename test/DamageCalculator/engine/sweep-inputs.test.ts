/**
 * 生成「真实页面拼得出来的」请求体（非回归测试），交给后端过一遍校验、再实际算一遍。生成平时跳过，设 SWEEP_FILE 才跑：
 *
 *   SWEEP_FILE=<输出.jsonl> DATA_PATH=<解包仓库> corepack pnpm exec vitest run test/DamageCalculator/engine/sweep-inputs.test.ts
 *
 * - 每行 `{ label, body }`：`label` 说清楚是什么配置，`body` 是会发出去的请求体原文（`toRequestBody` 的结果）。
 *   摆不出来的配置写进 `<输出>.failures.json`。输出很大，不要放进仓库。
 * - 只用 store 的动作摆，和在界面上点是同一条路；主题机制照 `CalcCenter` 的 `topicSpecItems` 取，场景选项用 `resolveScenario`。
 * - 离线数据包里的藏品是裁剪过的，全量的藏品、通宝从解包仓库读（和 `relic-coverage.report.test.ts` 同一个约定）。
 *   关卡只有 `data/engine-validation/backend-levels.json` 里的那些。
 * - SWEEP_TOPICS=rogue_4,rogue_5 只跑其中几个主题。
 *
 * 怎么用、怎么看结果，见后端仓库的 `engine-client.md` 第 6.4 节。
 */
import fs from "node:fs";
import path from "node:path";
import { expect, test } from "vitest";
import type { EngineCatalog, EngineInput, ScenarioValue } from "~/modules/Tool/DamageCalculator/engine-api/types";
import type { ITopicSpecItem } from "~/modules/Tool/DamageCalculator/TopicSpecSection/TopicSpecSelector";
import type { EnemyData, RelicDataExt, RelicWrapper } from "~/types/gameData";
import { clampManual, MANUAL_LIMITS, parseCharModifier, parseCopperLayer } from "~/modules/Tool/DamageCalculator/manual-input";
import { getRelicCondition } from "~/modules/Tool/DamageCalculator/relics/conditions";
import { copperLayerLimit, relicLayerLimit } from "~/modules/Tool/DamageCalculator/relics/layer-limit";
import catalogJson from "../data/engine-catalog.json";
import { createCalculator } from "./harness";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any; // 解包数据是外部 JSON

const FILE = process.env.SWEEP_FILE;
const TABLE = path.join(process.env.DATA_PATH ?? "", "zh_CN/gamedata/excel/roguelike_topic_table.json");
const catalog = catalogJson as unknown as EngineCatalog;

/** 每个主题摆在哪一关、打谁。只能选离线数据包里有的关卡，尽量挑靠后、属性高的 */
const PLACES: Record<string, { stage: string; enemy: string }> = {
  rogue_1: { stage: "ro1_e_3_1", enemy: "enemy_1111_ucommd_2" },
  rogue_2: { stage: "ro2_b_10", enemy: "enemy_2008_flking" },
  rogue_3: { stage: "ro3_e_5_8", enemy: "enemy_1264_durgrd_2" },
  rogue_4: { stage: "ro4_b_4", enemy: "enemy_2080_skzlwy" },
  rogue_5: { stage: "ro5_b_4", enemy: "enemy_2118_dylbhm" },
  rogue_6: { stage: "ro6_e_4_1", enemy: "enemy_10151_nspace_2" },
};
const TOPICS = (process.env.SWEEP_TOPICS ?? Object.keys(PLACES).join()).split(",");

/** 藏品、主题机制、手填这几组用的干员：六种职业、带召唤物的、三种回技力方式都有。其余干员只跑基本配置 */
const OPERATORS: [name: string, skill: string][] = [
  ["银灰", "skchr_svrash_3"],
  ["空弦", "skchr_archet_3"],
  ["逻各斯", "skchr_logos_3"],
  ["电弧", "skchr_radian_3"],
  ["司霆惊蛰", "skchr_leizi2_1"],
  ["麒麟R夜刀", "skchr_yato2_1"],
  ["Mon3tr", "skchr_monstr_3"],
];

/**
 * 「敌人数上限的组合」打谁：木桩、高防的、高法抗的。都在 `PLACES` 选的关卡里，所以分在两个主题
 */
const HEAVY_ENEMIES: Record<string, { id?: string; dummyEnemy?: boolean }[]> = {
  rogue_1: [{ id: "enemy_1016_diaman" }],
  rogue_3: [{ dummyEnemy: true }, { id: "enemy_1264_durgrd_2" }],
};
/** 手填的攻速。总攻速封顶 600，填 600 就到顶了 */
const HEAVY_ATTACK_SPEEDS = ["0", "100", "600"];
/** 另加的每秒技力回复。+5 页面摆不出来（没有手填框，全部藏品合起来不到 +2），是故意留的余量，直接写进输入 */
const HEAVY_SP_RECOVERIES = [0, 5];

/** 扫哪几种练度：精英化阶段和等级，等级不写就是这个阶段的满级 */
const TRAININGS: { phase: number; level?: number }[] = [{ phase: 0 }, { phase: 1 }, { phase: 2, level: 1 }, { phase: 2 }];

/** 用户可能往输入框里填的东西。真正进 store 的是 `manual-input.ts` 夹过的数 */
const TYPED = ["1000", "99999", "1000000", "1e9", "1e300", "1e999", "Infinity", "-50", "-1000", "-99999", "-1000000", "-1e300", "-Infinity", "0.123456789", "abc", ""];

/** 服务端查的是合计的几个数。第 8 组往两头推的就是它们 */
const TOTALS: Record<string, (input: EngineInput) => number> = {
  局外攻击力: ({ modifiers }) => modifiers.outer.mul.atk,
  局外防御: ({ modifiers }) => modifiers.outer.mul.def,
  局外生命: ({ modifiers }) => modifiers.outer.mul.maxHp,
  局外固定防御: ({ modifiers }) => modifiers.outer.add.def,
  局外固定攻击力: ({ modifiers }) => modifiers.outer.add.atk,
  局内攻击力: ({ modifiers }) => modifiers.atkMul,
  局内生命: ({ modifiers }) => modifiers.maxHpMul,
  攻速: ({ modifiers }) => modifiers.relicAttackSpeedAdd,
  技力回复: ({ modifiers }) => modifiers.spRecoveryPerSecAdd,
  物理增伤: ({ modifiers }) => modifiers.damageScale.phy,
  法术增伤: ({ modifiers }) => modifiers.damageScale.mag,
  敌人防御: ({ enemy }) => enemy.def,
  召唤物攻击力: ({ operator }) => Object.values(operator.tokens ?? {})[0]?.modifiers.outer.mul.atk ?? 0,
  召唤物生命: ({ operator }) => Object.values(operator.tokens ?? {})[0]?.modifiers.outer.mul.maxHp ?? 0,
};

/** 固定种子的随机数（mulberry32） */
function seeded(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function pick<T>(list: T[], count: number, seed: number): T[] {
  const random = seeded(seed);
  return list
    .map((item) => ({ item, order: random() }))
    .sort((a, b) => a.order - b.order)
    .slice(0, count)
    .map(({ item }) => item);
}

// 平时就跑。这几份配置和界面写在一起，界面换了组件、离线导入不了，要等到下次扫描才会发现
test("主题机制、敌人词条的配置，离线能导入", { timeout: 60_000 }, async () => {
  await createCalculator();
  const { getRogue4Disasters } = await import("~/modules/Tool/DamageCalculator/TopicSpecSection/components/Rogue4Selector");
  const { getRogue5Coppers } = await import("~/modules/Tool/DamageCalculator/TopicSpecSection/components/use-rogue5-topic-spec-items");
  const { getRogue6Scraps } = await import("~/modules/Tool/DamageCalculator/TopicSpecSection/components/use-rogue6-topic-spec-items");
  const { EnemySpecConfigs } = await import("~/modules/Tool/DamageCalculator/EnemySection/EnemySpecSelector");
  for (const read of [getRogue4Disasters, getRogue5Coppers, getRogue6Scraps]) expect(read).toBeTypeOf("function");
  expect(Object.keys(EnemySpecConfigs).length).toBeGreaterThan(0);
});

test.skipIf(!FILE)("生成扫描用的请求体", { timeout: 3_600_000 }, async () => {
  expect(fs.existsSync(TABLE), `DATA_PATH 下没有 ${TABLE}：没有全量藏品就扫不全`).toBe(true);
  const calculator = await createCalculator();
  const { useDamageCalculatorStore } = await import("~/stores/damageCalculatorStore");
  const { useGameDataStore } = await import("~/stores/gameDataStore");
  const { initialCalcGameDataState, dummy } = await import("~/stores/damageCalculator/calcConstants");
  const { getStageFinalLevelId } = (await import("~/stores/damageCalculator/calcUtils/gameDataUtils")) as Any;
  const { buildEngineInput } = await import("~/modules/Tool/DamageCalculator/engine-client/adapter");
  const { toRequestBody } = await import("~/modules/Tool/DamageCalculator/engine-client/client");
  const { resolveScenario, scenarioChoices, scenarioOptionsOf } = await import("~/modules/Tool/DamageCalculator/engine-client/scenario");
  const { getTopicConfig, getLayerOptions } = await import("~/modules/Tool/DamageCalculator/topics");
  const { bestOperatorHp } = await import("~/modules/Tool/DamageCalculator/relics/operator-hp");
  const { isMechanicAvailable, toggleMechanic } = await import("~/modules/Tool/DamageCalculator/TopicSpecSection/components/generic-topic-spec-items");
  const { getRogue4Disasters, getRogue4Inspirations } = await import("~/modules/Tool/DamageCalculator/TopicSpecSection/components/Rogue4Selector");
  const { getRogue5Coppers, getRogue5Wraths } = await import("~/modules/Tool/DamageCalculator/TopicSpecSection/components/use-rogue5-topic-spec-items");
  const { getRogue6Scraps, getRogue6Utopias, getRogue6Variations } = await import("~/modules/Tool/DamageCalculator/TopicSpecSection/components/use-rogue6-topic-spec-items");
  const { EnemySpecConfigs, Rogue4SkzdwxSelect } = await import("~/modules/Tool/DamageCalculator/EnemySection/EnemySpecSelector");

  /* ---------- 换成全量的藏品、通宝，再初始化一遍 ---------- */
  const { details } = JSON.parse(fs.readFileSync(TABLE, "utf8")) as Any;
  const each = (map: (detail: Any) => unknown) => Object.fromEntries(Object.entries(details).map(([topic, detail]) => [topic, map(detail)]));
  useGameDataStore.setState({
    relics: each(({ relics }) => relics),
    // 拼音由后端入库时加，这里用不到，占个位
    items: each(({ items }) => Object.fromEntries(Object.entries(items).map(([id, item]) => [id, { ...(item as object), pinyin: "x" }]))),
  } as Any);
  const store = () => useDamageCalculatorStore.getState();
  const gameData = useGameDataStore.getState() as Any;
  await store().initStore(gameData);
  store().setEngineCatalog(catalog);
  const topic = () => store().rogueInput.topic;
  const wrappers = () => store().relicWrapperMap[topic()];

  /* ---------- 输出 ---------- */
  fs.mkdirSync(path.dirname(path.resolve(FILE!)), { recursive: true });
  const out = fs.openSync(FILE!, "w");
  const failures: { label: string; error: string }[] = [];
  const groups: Record<string, number> = {};

  /** 选中并生效的主题机制，和 `CalcCenter` 的 `topicSpecItems` 同一个取法 */
  function topicItems(): ITopicSpecItem[] {
    const s = store();
    const { rogue_4, rogue_5, rogue_6 } = s.rogueInput;
    const from = (items: ITopicSpecItem[], ids: (string | undefined)[]) => ids.map((id) => items.find((item) => item.id === id));
    const items =
      topic() === "rogue_4"
        ? [...from(s.rogue4_inspiration_spec_items, [rogue_4.inspiration]), ...from(s.rogue4_disaster_spec_items, [rogue_4.disaster])]
        : topic() === "rogue_5"
          ? [...from(s.rogue5_wrath_spec_items, rogue_5.wraths), ...from(s.rogue5_copper_spec_items, rogue_5.coppers)]
          : topic() === "rogue_6"
            ? [...from(s.rogue6_utopia_spec_items, rogue_6.utopias), ...from(s.rogue6_scrap_spec_items, rogue_6.scraps)]
            : s.topicSpecItems;
    return items.filter((item) => item?.userActive) as ITopicSpecItem[];
  }

  interface BuildOptions {
    dummyEnemy?: boolean;
    scenario?: Record<string, ScenarioValue>;
    /** 在输入里另加的每秒技力回复，召唤物也加。只有「敌人数上限的组合」用 */
    extraSpRecovery?: number;
  }
  /** store 现在的样子 → 引擎输入，和 `CalcCenter` 拼的一样 */
  function build(options: BuildOptions = {}): EngineInput {
    const s = store();
    const input = buildEngineInput({
      ...calculator.state({ topicItems: topicItems(), dummyEnemy: options.dummyEnemy }),
      ...(options.dummyEnemy ? { enemySpec: undefined } : {}),
      dataVersion: "",
      scenario: options.scenario ?? resolveScenario(scenarioOptionsOf(catalog, s.charInput.skillKey), {}, s.charData.position),
    });
    if (options.extraSpRecovery)
      for (const { modifiers } of [input, ...Object.values(input.operator.tokens ?? {})]) modifiers.spRecoveryPerSecAdd += options.extraSpRecovery;
    return input;
  }
  /** 把 store 现在的样子变成请求体写出去。`label` 的第一段是分组 */
  function emit(label: string[], options: BuildOptions = {}) {
    const s = store();
    const { difficulty, layer, tech } = s.rogueInput[topic()];
    const place = `${topic()} ${s.stageId} N${difficulty} ${layer} 成长${tech} ${options.dummyEnemy ? "木桩" : s.enemyBase.id}`;
    const text = [label[0], place, `${s.charData.name} ${s.charInput.skillKey}`, ...label.slice(1)].join(" | ");
    try {
      fs.writeSync(out, `${JSON.stringify({ label: text, body: toRequestBody(build(options)) })}\n`);
      groups[label[0]] = (groups[label[0]] ?? 0) + 1;
    } catch (error) {
      failures.push({ label: text, error: String(error) });
    }
  }
  /** 摆一步；store 的动作报错就记下来，不影响后面的 */
  async function step(label: string, act: () => unknown): Promise<boolean> {
    try {
      await act();
      return true;
    } catch (error) {
      failures.push({ label: `${topic()} | ${label}`, error: String(error) });
      return false;
    }
  }

  /* ---------- 摆法 ---------- */
  const setOperator = (name: string, skill: string) => {
    store().setActiveCharName(name, gameData.skill_table, gameData.uniequip_table);
    store().setSkillKey(skill);
  };
  type Level = "top" | "default" | "low";
  /** 难度：最高难度最深层、界面默认、最低难度第一层不带局外成长 */
  function setDifficulty(level: Level) {
    const config = getTopicConfig(topic())!;
    const initial = initialCalcGameDataState.rogueInput[topic()];
    store().setRogueDifficulty(level === "low" ? 0 : level === "top" ? config.difficulty.max : initial.difficulty);
    store().setRogueLayer(level === "low" ? "layer_1" : level === "top" ? getLayerOptions(topic()).at(-1)!.id : initial.layer);
    store().setRogueTech(level === "low" ? "1" : initial.tech);
    materialize();
  }
  /** 主题机制的条目由各选择器组件按难度生成并写进 store，这里照样写一遍 */
  function materialize() {
    const { difficulty } = store().rogueInput[topic()];
    if (topic() === "rogue_4") {
      store().setRogue4InspirationSpecItems(getRogue4Inspirations);
      store().setRogue4DisasterSpecItems(() => getRogue4Disasters(difficulty));
    } else if (topic() === "rogue_5") {
      store().setRogue5WrathSpecItems(() => getRogue5Wraths(difficulty));
      const coppers = Object.values<Any>(gameData.relics.rogue_5).filter(({ id }) => id.includes("copper"));
      const items = getRogue5Coppers(coppers.map((copper) => ({ ...gameData.items.rogue_5[copper.id], ...copper })));
      store().setRogue5CopperSpecItems(() => items.map((item) => ({ ...item, description: item.usage, url: "", invert: 0, rows: 2 })));
    } else if (topic() === "rogue_6") {
      store().setRogue6UtopiaSpecItems(() => [...getRogue6Utopias(difficulty), ...getRogue6Variations()]);
      store().setRogue6ScrapSpecItems(() => getRogue6Scraps(gameData.items.rogue_6));
    }
  }
  const setEnemy = (id: string) => {
    const enemy = store().levelData.enemies.find((e: EnemyData) => e.id === id);
    if (!enemy) throw new Error(`${store().stageId} 里没有 ${id}`);
    store().setEnemyData(enemy);
  };

  /* ---------- 藏品 ---------- */
  const relicOf = (id: string): RelicDataExt & RelicWrapper => ({ ...store().relicDataMap[topic()][id], ...wrappers()[id] });
  /** 难度下拉决定显示随难度变化的藏品里的哪一档（`RelicSelector` 的难度筛选） */
  const isShown = (id: string) => {
    if (!wrappers()[`${id}_a`] && !wrappers()[id.replace(/_[a-z0-9]+$/, "_a")]) return true;
    const { difficulty } = store().rogueInput[topic()];
    return difficulty >= 9 ? id.endsWith("_c") : difficulty >= 6 ? id.endsWith("_b") : difficulty >= 3 ? id.endsWith("_a") : id.at(-2) !== "_";
  };
  const resetRelics = async () => {
    await store().setSelectedIds([]);
    for (const { id, hasLayer } of Object.values(initialWrappers[topic()])) if (hasLayer) store().updateRelic(id, "layer", initialWrappers[topic()][id].layer);
    // 没动过勾选项的样子
    for (const { id, conditionOn } of Object.values(wrappers())) if (conditionOn !== undefined) store().updateRelic(id, "conditionOn", undefined as never);
  };
  const initialWrappers = structuredClone(store().relicWrapperMap);
  /** 选中这些藏品，有层数的填满，勾选项全勾上 */
  const wear = async (ids: string[]) => {
    await store().setSelectedIds(ids);
    for (const id of ids) {
      const relic = relicOf(id);
      if (relic.hasLayer) store().setRelicLayer(id, String(relicLayerLimit(relic).max));
      if (getRelicCondition(relic)) store().updateRelic(id, "conditionOn", true);
    }
  };
  const setHp = (hp: "full" | "low") =>
    store().updateRelics(Object.keys(wrappers()).filter((id) => bestOperatorHp(relicOf(id))), "hpState", hp);

  /* ---------- 主题机制 ---------- */
  const clearMechanics = () => {
    store().setTopicSpecItems(() => []);
    store().setRogue4Inspiration(undefined);
    store().setRogue4Disaster(undefined);
    store().setRogue5Wraths([]);
    store().setRogue5Coppers([]);
    store().setRogue6Utopias([]);
    store().setRogue6Scraps([]);
  };
  const usable = (items: ITopicSpecItem[]) => items.filter((item) => !item.disabled);
  /** 界面上只列名字以「厉」「花」「衡」开头的通宝 */
  const shownCoppers = () => usable(store().rogue5_copper_spec_items).filter(({ name }) => /^[厉花衡]/.test(name));
  const fillCoppers = () =>
    store().setRogue5CopperSpecItems((items) =>
      items.map((item) => ({ ...item, ...(item.hasLayer && { layer: copperLayerLimit(item).max }), ...(getRelicCondition(item) && { conditionOn: true }) })),
    );
  /** 这个主题的每一种选法：单独一个，和「能一起选的全部选上」。单选的分组逐个列 */
  function mechanicChoices(): { label: string; select: () => void }[] {
    const s = store();
    if (topic() === "rogue_4") {
      // 灵感、年代各只能选一个，两两组合。这两组界面上没有置灰
      const inspirations = [undefined, ...s.rogue4_inspiration_spec_items];
      const disasters = [undefined, ...s.rogue4_disaster_spec_items];
      return inspirations.flatMap((a) =>
        disasters.map((b) => ({
          label: `灵感 ${a?.name ?? "无"}，年代 ${b?.name ?? "无"}`,
          select: () => {
            store().setRogue4Inspiration(a?.id);
            store().setRogue4Disaster(b?.id);
          },
        })),
      );
    }
    if (topic() === "rogue_5" || topic() === "rogue_6") {
      const [first, second] =
        topic() === "rogue_5"
          ? [usable(s.rogue5_wrath_spec_items), shownCoppers()]
          : [usable(s.rogue6_utopia_spec_items), usable(s.rogue6_scrap_spec_items)];
      const [setFirst, setSecond] = topic() === "rogue_5" ? [s.setRogue5Wraths, s.setRogue5Coppers] : [s.setRogue6Utopias, s.setRogue6Scraps];
      const ids = (items: ITopicSpecItem[]) => items.map(({ id }) => id);
      return [
        ...first.map(({ id, name }) => ({ label: name, select: () => setFirst([id]) })),
        ...second.map(({ id, name }) => ({ label: `${name}（${id}）`, select: () => setSecond([id]) })),
        {
          label: `全部 ${first.length + second.length} 项`,
          select: () => {
            setFirst(ids(first));
            setSecond(ids(second));
          },
        },
      ];
    }
    const groupsOf = (getTopicConfig(topic())?.mechanics ?? []).map((group) => ({
      group,
      items: group.items.filter((item) => item.buffs.length > 0 && isMechanicAvailable(item, s.rogueInput[topic()].difficulty)),
    }));
    const toggle = (index: number, group: (typeof groupsOf)[number]) =>
      store().setTopicSpecItems((items) => toggleMechanic(items, group.group, group.items[index]));
    // 有上限的分组一次点不完：每一轮从不同的位置开始点，后点的挤掉先点的，几轮下来每一项都和别的分组一起出现过
    const rounds = Math.max(...groupsOf.map(({ items }) => items.length));
    return [
      ...groupsOf.flatMap((entry) => entry.items.map((item, i) => ({ label: item.name, select: () => toggle(i, entry) }))),
      ...Array.from({ length: rounds }, (_, round) => ({
        label: `各组点满，第 ${round + 1} 轮`,
        select: () => {
          for (const entry of groupsOf) for (let i = 0; i < entry.items.length; i++) toggle((i + round) % entry.items.length, entry);
        },
      })),
    ];
  }

  /* ---------- 逐个主题 ---------- */
  for (const rogueKey of TOPICS) {
    const { stage, enemy } = PLACES[rogueKey];
    const placed = await step("选主题、关卡、敌人", async () => {
      await store().setRogueKey(rogueKey as Any);
      await store().setRogueStageId(stage);
      setOperator(...OPERATORS[0]);
      setEnemy(enemy);
      setDifficulty("top");
    });
    if (!placed) continue;
    await resetRelics();
    clearMechanics();

    // 1. 基本配置：全部接入的干员、技能 × 三档难度 × 敌人和木桩；每个场景选项的每个取值
    for (const { name, skills } of catalog.operators)
      for (const { id, scenarioOptions } of skills) {
        setOperator(name, id);
        for (const level of ["top", "default", "low"] as const) {
          setDifficulty(level);
          emit(["基本"]);
          emit(["基本"], { dummyEnemy: true });
        }
        setDifficulty("top");
        const defaults = resolveScenario(scenarioOptions, {}, store().charData.position);
        for (const option of scenarioOptions)
          for (const { value } of scenarioChoices(option)) emit(["场景选项", `${option.key}=${value}`], { scenario: { ...defaults, [option.key]: value } });
      }

    // 敌人数上限的组合：敌人数取上限 × 攻速 × 技力回复 × 其余选项的每种搭配。别的几组一次只动一项，这几项乘在一起的另扫一遍
    for (const { id: enemyId, dummyEnemy } of HEAVY_ENEMIES[rogueKey] ?? []) {
      if (enemyId) setEnemy(enemyId);
      for (const { name, skills } of catalog.operators)
        for (const { id, scenarioOptions } of skills) {
          const count = scenarioOptions.find(({ key }) => key === "enemyCount");
          if (!count) continue;
          setOperator(name, id);
          const most = scenarioChoices(count).at(-1)!.value;
          const scenarios = scenarioOptions
            .filter((option) => option !== count)
            .reduce<Record<string, ScenarioValue>[]>(
              (list, option) => list.flatMap((scenario) => scenarioChoices(option).map(({ value }) => ({ ...scenario, [option.key]: value }))),
              [{ [count.key]: most }],
            );
          for (const atkSpd of HEAVY_ATTACK_SPEEDS) {
            store().setCharsModifier(name, parseCharModifier({ atkOutPercent: "0", atkInPercent: "0", atkFinal: "0", atkSpd }));
            for (const extraSpRecovery of HEAVY_SP_RECOVERIES)
              for (const scenario of scenarios) {
                const picked = Object.entries(scenario).map(([key, value]) => `${key}=${value}`);
                emit(["敌人数上限的组合", picked.join(" "), `攻速 +${atkSpd}`, `技力回复 +${extraSpRecovery}`], { dummyEnemy, scenario, extraSpRecovery });
              }
          }
          store().setCharsModifier(name, parseCharModifier({ atkOutPercent: "0", atkInPercent: "0", atkFinal: "0", atkSpd: "0" }));
        }
      setEnemy(enemy);
    }

    // 2. 练度和干员特殊配置和主题无关，只在一个主题里跑。先是几种练度：每次都从满练重新摆，不受上一种影响
    if (rogueKey === "rogue_4")
      for (const { name, skills } of catalog.operators)
        for (const { id } of skills)
          for (const { phase, level } of TRAININGS) {
            setOperator(name, id);
            store().setPhaseLevel(String(phase));
            if (level !== undefined) store().setLevel(level);
            // 这个练度没解锁，store 换成了别的技能
            if (store().charInput.skillKey !== id) continue;
            const { skillLevels, level: actual, uniEquipId } = store().charInput;
            const picked = skillLevels.filter(({ key }, i) => i === 0 || i === skillLevels.length - 1 || (phase >= 1 && key === 6));
            for (const { key, name: skillLevel } of picked) {
              store().setSkillLevel(String(key));
              for (const potential of ["0", "5"]) {
                store().setPotential(potential);
                emit(["练度", `精英${phase} ${actual}级 技能${skillLevel} 潜能${potential} 模组${uniEquipId || "无"}`]);
              }
            }
          }
    if (rogueKey === "rogue_4")
      for (const { name, skills } of catalog.operators)
        for (const { id } of skills) {
          setOperator(name, id);
          const { uniEquipId } = store().charInput;
          for (const potential of ["0", "5"]) {
            store().setPotential(potential);
            for (const equip of store().charInput.equips)
              for (const level of equip.phases ? ["0", "1", "2"] : ["2"]) {
                store().setUniEquipId(equip.uniEquipId);
                store().setUniEquipLevel(level);
                emit(["练度", `潜能${potential} 模组${equip.uniEquipId} 等级${level}`]);
              }
          }
          if (uniEquipId) store().setUniEquipId(uniEquipId);
          store().setUniEquipLevel("2");
          for (const config of store().charSpecConfigs) {
            for (const { key } of config.options) {
              store().setCharSpec(config.label, key, 0 as Any);
              emit(["干员特殊配置", `${config.label}=${key}`]);
            }
            store().setCharSpec(config.label, config.options[0].key, 0 as Any);
          }
        }

    // 3. 这个主题离线能摆的全部关卡、全部敌人，敌人词条逐个取值
    setOperator(...OPERATORS[0]);
    for (const other of Object.values(store().stages[rogueKey as "rogue_1"])) {
      if (!hasLevel(getStageFinalLevelId(other))) continue;
      if (!(await step(`换到关卡 ${other.id}`, () => store().setRogueStageId(other.id)))) continue;
      setDifficulty("top");
      for (const { id } of store().levelData.enemies) {
        setEnemy(id);
        emit(["敌人"]);
        const selects = [...(EnemySpecConfigs[id]?.selects ?? []), ...(rogueKey === "rogue_4" ? [Rogue4SkzdwxSelect] : [])];
        selects.forEach((select, index) => {
          for (const { key, label } of select.options) {
            store().updateEnemySpec(index, select.apply(String(key)));
            emit(["敌人词条", `${select.label}=${label}`]);
          }
          setEnemy(id);
        });
      }
    }
    await step("回到原来的关卡", async () => {
      await store().setRogueStageId(stage);
      setEnemy(enemy);
      setDifficulty("top");
      await resetRelics();
    });

    const all = Object.values(wrappers()).filter(({ disabled }) => !disabled).map(({ id }) => id);
    const shown = all.filter(isShown);
    /** 主题里另外的开关：伺烛客和化境地块、思维负荷。有的藏品只有开了才生效 */
    const setExtras = (on: boolean) => {
      if (rogueKey === "rogue_4") store().setRogueThoughtLoad(on ? "CONFUSION" : "NORMAL");
      if (rogueKey !== "rogue_5") return;
      store().setCandleHolder(on);
      store().setDygmnyTile(on);
    };
    const hasExtras = rogueKey === "rogue_4" || rogueKey === "rogue_5";

    for (const [name, skill] of OPERATORS) {
      setOperator(name, skill);

      // 4. 每件藏品单独带。随难度变化的藏品，低难度的几档也能留到高难度，一起扫
      setExtras(rogueKey === "rogue_5");
      for (const id of all) {
        await resetRelics();
        if (!(await step(`选藏品 ${id}`, () => store().setSelectedIds([id])))) continue;
        const relic = relicOf(id);
        const show = (what?: string) => emit(["单件藏品", `${relic.name}（${id}）`, ...(what ? [what] : [])]);
        if (getRelicCondition(relic))
          for (const on of [true, false]) {
            store().updateRelic(id, "conditionOn", on);
            show(on ? "勾上" : "不勾");
          }
        else if (bestOperatorHp(relic))
          for (const hp of ["full", "low"] as const) {
            setHp(hp);
            show(`干员生命 ${hp}`);
          }
        else show(relic.hasLayer ? `${relic.layer} 层` : undefined);
        // 输入框允许填的两头
        if (relic.hasLayer)
          for (const layer of [relicLayerLimit(relic).max, relicLayerLimit(relic).min]) {
            store().setRelicLayer(id, String(layer));
            show(`${layer} 层`);
          }
      }

      // 5. 一次带很多件，全部填满；再叠上主题机制
      const bundles: [string, string[]][] = [
        ["当前难度列出的全部", shown],
        ["连同低难度几档的全部", all],
        ...[1, 2, 3].map((seed): [string, string[]] => [`随机 30 件，种子 ${seed}`, pick(shown, 30, seed)]),
        ...[1, 2, 3].map((seed): [string, string[]] => [`随机 80 件，种子 ${seed}`, pick(shown, 80, seed)]),
      ];
      const everyMechanic = mechanicChoices().at(-1)!;
      for (const [label, ids] of bundles)
        for (const extras of hasExtras ? [false, true] : [false]) {
          setExtras(extras);
          await resetRelics();
          if (!(await step(`${label}`, () => wear(ids)))) continue;
          for (const hp of ["full", "low"] as const) {
            setHp(hp);
            emit(["很多件藏品", `${label}（${ids.length} 件）`, `干员生命 ${hp}`, ...(extras ? ["主题开关全开"] : [])]);
          }
          emit(["很多件藏品", `${label}（${ids.length} 件）`, "木桩"], { dummyEnemy: true });
          fillCoppers();
          everyMechanic.select();
          emit(["很多件藏品＋主题机制", `${label}（${ids.length} 件）`, everyMechanic.label, ...(extras ? ["主题开关全开"] : [])]);
          clearMechanics();
          materialize();
        }
      await resetRelics();
      setExtras(false);

      // 6. 主题机制
      for (const extras of hasExtras ? [false, true] : [false]) {
        setExtras(extras);
        for (const { label, select } of mechanicChoices()) {
          clearMechanics();
          select();
          emit(["主题机制", label, ...(extras ? ["主题开关全开"] : [])]);
          if (rogueKey !== "rogue_5") continue;
          fillCoppers();
          emit(["主题机制", label, "通宝次数填满", ...(extras ? ["主题开关全开"] : [])]);
          materialize();
        }
      }
      clearMechanics();
      setExtras(false);

      // 7. 手填的数
      const typeModifier = (texts: string[]) => {
        const [atkOutPercent, atkInPercent, atkFinal, atkSpd] = texts;
        store().setCharsModifier(name, parseCharModifier({ atkOutPercent, atkInPercent, atkFinal, atkSpd }));
      };
      const fields = ["局外攻击力%", "局内攻击力%", "最终攻击力", "攻速"];
      for (const text of TYPED) {
        fields.forEach((field, i) => {
          typeModifier(fields.map((_, k) => (k === i ? text : "0")));
          emit(["手填加成", `${field}=${text}`]);
        });
        typeModifier(fields.map(() => text));
        emit(["手填加成", `四项都填 ${text}`]);
        await wear(all);
        emit(["手填加成", `四项都填 ${text}`, "全部藏品"]);
        for (const id of all) if (relicOf(id).hasLayer) store().setRelicLayer(id, text);
        emit(["手填加成", `四项都填 ${text}`, "全部藏品，层数也填它"]);
        typeModifier(["0", "0", "0", "0"]);
        emit(["手填层数", `全部藏品的层数填 ${text}`]);
        await resetRelics();

        if (rogueKey === "rogue_5") {
          store().setRogue5Coppers(shownCoppers().map(({ id }) => id));
          store().setRogue5CopperSpecItems((items) => items.map((item) => (item.hasLayer ? { ...item, layer: parseCopperLayer(text, copperLayerLimit(item)) } : item)));
          emit(["手填层数", `全部通宝的投出次数填 ${text}`]);
          clearMechanics();
          materialize();
        }

        const limits = { def: MANUAL_LIMITS.enemyDef, magicResistance: MANUAL_LIMITS.enemyMagicResistance, damageResistance: { min: 0, max: 1 } };
        for (const attribute of ["def", "magicResistance", "damageResistance"] as const) {
          store().setEnemyBase({ ...dummy, attributes: { ...dummy.attributes, [attribute]: clampManual(parseFloat(text), limits[attribute]) } });
          const s = store();
          const input = buildEngineInput({
            ...calculator.state({ topicItems: [] }),
            enemyBase: s.enemyBase,
            enemySpec: undefined,
            dataVersion: "",
            scenario: resolveScenario(scenarioOptionsOf(catalog, skill), {}, s.charData.position),
          });
          fs.writeSync(out, `${JSON.stringify({ label: `手填木桩 | ${rogueKey} | ${name} ${skill} | ${attribute}=${text}`, body: toRequestBody(input) })}\n`);
          groups["手填木桩"] = (groups["手填木桩"] ?? 0) + 1;
        }
        setEnemy(enemy);
      }

      // 8. 最坏的合计。全部一起带并不是最坏：有的藏品是减的，会抵掉一部分。
      //    逐件（层数、次数都填到界面允许的最大）看它把每个合计往哪边推，再把不往回拉的凑到一起，加上手填的顶格
      setExtras(rogueKey === "rogue_5");
      const totals = () => {
        const input = build();
        return Object.values(TOTALS).map((read) => read(input));
      };
      const zero = totals();
      const relicPush = new Map<string, number[]>();
      for (const id of all) {
        await wear([id]);
        relicPush.set(id, totals().map((value, i) => value - zero[i]));
        await resetRelics();
      }
      const multiple = rogueKey === "rogue_5" || rogueKey === "rogue_6";
      // 能多选的主题最后一项是「全部」，这里要逐个看
      const choices = multiple ? mechanicChoices().slice(0, -1) : mechanicChoices();
      const choicePush = choices.map(({ select }) => {
        clearMechanics();
        fillCoppers();
        select();
        return totals().map((value, i) => value - zero[i]);
      });
      clearMechanics();
      const pickMechanics = (field: number, sign: number) => {
        clearMechanics();
        fillCoppers();
        if (!multiple) {
          const best = choicePush.reduce((a, push, i) => (push[field] * sign > choicePush[a][field] * sign ? i : a), 0);
          choices[best]?.select();
          return;
        }
        const s = store();
        const chosen = new Set(choices.filter((_, i) => choicePush[i][field] * sign >= 0).map(({ label }) => label));
        const [first, second] =
          rogueKey === "rogue_5" ? [usable(s.rogue5_wrath_spec_items), shownCoppers()] : [usable(s.rogue6_utopia_spec_items), usable(s.rogue6_scrap_spec_items)];
        const firstIds = first.filter(({ name }) => chosen.has(name)).map(({ id }) => id);
        const secondIds = second.filter(({ id, name }) => chosen.has(`${name}（${id}）`)).map(({ id }) => id);
        if (rogueKey === "rogue_5") {
          s.setRogue5Wraths(firstIds);
          s.setRogue5Coppers(secondIds);
        } else {
          s.setRogue6Utopias(firstIds);
          s.setRogue6Scraps(secondIds);
        }
      };
      for (const [field, what] of Object.keys(TOTALS).entries())
        for (const sign of [1, -1]) {
          const ids = all.filter((id) => relicPush.get(id)![field] * sign >= 0);
          await wear(ids);
          pickMechanics(field, sign);
          typeModifier(fields.map(() => (sign > 0 ? "1e999" : "-1e999")));
          for (const hp of ["full", "low"] as const) {
            setHp(hp);
            emit(["最坏的合计", `${what}往${sign > 0 ? "大" : "小"}推`, `${ids.length} 件，层数和手填都顶格`, `干员生命 ${hp}`]);
          }
          typeModifier(["0", "0", "0", "0"]);
          await resetRelics();
        }
      clearMechanics();
      materialize();
      setExtras(false);
    }
  }
  fs.closeSync(out);
  fs.writeFileSync(`${FILE}.failures.json`, JSON.stringify(failures, null, 1));
  const total = Object.values(groups).reduce((a, b) => a + b, 0);
  process.stdout.write(`\n[扫描] ${FILE}：共 ${total} 条（${Object.entries(groups).map(([k, n]) => `${k} ${n}`).join("，")}）；摆不出来的 ${failures.length} 条\n`);
});

const LEVELS = path.resolve("test/DamageCalculator/data/engine-validation/backend-levels.json");
let levelUrls: Set<string> | undefined;
/** 离线数据包里有没有这个关卡文件 */
function hasLevel(levelId: string): boolean {
  levelUrls ??= new Set(Object.keys(JSON.parse(fs.readFileSync(LEVELS, "utf8"))));
  return levelUrls.has(`/gamedata/level/${levelId.toLowerCase().replace(/\//g, "&&")}`);
}
