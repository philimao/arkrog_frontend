/**
 * 用真实的 store 动作（选主题、关卡、敌人、干员、模组、藏品）摆出一种情形，再经适配层生成引擎输入。
 * 离线：后端下发的游戏数据读 `data/engine-validation/` 的快照。
 */
import fs from "node:fs";
import path from "node:path";
import { expect, vi } from "vitest";
import { ENGINE_API_VERSION, type EngineCatalog, type EngineInput } from "~/modules/Tool/DamageCalculator/engine-api/types";
import type { AdapterState } from "~/modules/Tool/DamageCalculator/engine-client/adapter";
import { operatorAttributes } from "~/stores/damageCalculator/calcUtils/charUtils";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any; // 夹具与解包数据都是外部 JSON

const DATA = path.resolve("test/DamageCalculator/data");
const readJson = (p: string): Any => JSON.parse(fs.readFileSync(p, "utf8"));

/** 一种摆法：哪名干员、哪个技能、哪一关、哪个敌人、带哪些藏品 */
export interface CalculatorSample {
  operator: {
    id: string;
    name: string;
    phase: number;
    level: number;
    skillId: string;
    skillLevel: number;
    potential: number;
    module: { id: string; level: number } | null;
    blocking: boolean;
  };
  stage: { topic: string; id: string };
  enemy: { id: string; level: number };
  relics: string[];
  /** 叠了不止一层的藏品：id → 层数 */
  relicLayers?: Record<string, number>;
  /** 不写就用没有任何难度倍率的一档 */
  difficulty: { grade: number; layer: number } | null;
  /** 概率判定强制成全成还是全不成；不强制就不写 */
  dice?: "success" | "fail";
}

/** `data/adapter-samples.json` 里的摆法，按中文描述取 */
export function loadSample(name: string): CalculatorSample {
  const sample = readJson(path.join(DATA, "adapter-samples.json"))[name];
  if (!sample) throw new Error(`adapter-samples.json 里没有「${name}」`);
  return sample;
}

/**
 * 后端清单接口返回的 `data`，这里只用来查「这名干员要带哪些召唤物」。什么时候要更新，见后端仓库的 `engine-client.md` 第 6.3 节。
 */
export function loadCatalog(): EngineCatalog {
  const catalog: EngineCatalog = readJson(path.join(DATA, "engine-catalog.json"));
  if (catalog.schemaVersion !== ENGINE_API_VERSION)
    throw new Error(`engine-catalog.json 的格式版本是 ${catalog.schemaVersion}，现在是 ${ENGINE_API_VERSION}：从后端仓库重新复制`);
  return catalog;
}

/** 要拦住请求的用例设它：等它返回了才给数据，抛错就是取不到。用完记得清掉 */
export const network: { before?: (url: string) => void | Promise<void> } = {};

/** 各主题没有任何难度倍率的一档 */
const NEUTRAL: Record<string, number> = { rogue_1: 0, rogue_2: 0, rogue_3: 0, rogue_4: 3, rogue_5: 3, rogue_6: 4 };

export interface BuildOptions {
  /** 换掉后端下发的召唤物数据；`null` 表示后端没有这张表 */
  tokenTable?: Any;
  scenario?: EngineInput["scenario"];
  sim?: EngineInput["sim"];
  extraRelics?: Any[];
  topicItems?: Any[];
  levelRunes?: Any[];
  /** 把敌人换成界面初始的木桩：`enemyData` 为空，`enemyBase` 是木桩 */
  dummyEnemy?: boolean;
  /** 干员特殊配置改选别的：配置的名字 → 选哪一项。没写的保持 store 里的样子 */
  charSpec?: Record<string, string>;
  /** 页面上的两个开关：是伺烛客、站在化境地块上 */
  place?: { candleHolder?: boolean; dygmnyTile?: boolean };
}

/** 只有 store 里才有、引擎输入里没有的几项事实。都是纯数据，能原样写进 JSON */
export interface StoreFacts {
  /** 近战位还是远程位：`MELEE`、`RANGED` */
  position: string;
  /** 干员的再部署时间（秒） */
  respawnTime: number;
  /** 敌人的基础攻击间隔（秒）、攻击力、生命上限 */
  enemy: { baseAttackTime: number; atk: number; maxHp: number };
  /** 干员特殊配置现在各选了哪一项 */
  charSpecs: { label: string; key: string; active: boolean }[];
}

export interface Calculator {
  /** 按这种摆法把 store 摆好，返回引擎输入 */
  prepare(sample: CalculatorSample, options?: { scenario?: EngineInput["scenario"]; sim?: EngineInput["sim"] }): Promise<EngineInput>;
  /** 用 store 当前状态生成引擎输入；`extraRelics` 直接塞进选中的藏品里（夹具里没有的藏品用） */
  build(options?: BuildOptions): EngineInput;
  /** 同上，但只给适配层的参数，不过适配层 */
  state(options?: BuildOptions): AdapterState;
  /** 上一次 `prepare` 之后，store 里那几项引擎输入没有的事实 */
  extras(): StoreFacts;
}

export async function createCalculator(): Promise<Calculator> {
  for (const k of ["log", "info", "warn", "debug", "group", "groupCollapsed", "groupEnd", "table"] as const)
    vi.spyOn(console, k).mockImplementation(() => {});

  const bundle = readJson(path.join(DATA, "engine-validation/backend-bundle.json"));
  const levels = readJson(path.join(DATA, "engine-validation/backend-levels.json"));
  const get = async (url: string) => {
    await network.before?.(url);
    if (url === "/gamedata/version") return bundle.version;
    if (url.startsWith("/gamedata/bundle/v/")) return structuredClone(bundle.basic);
    if (url.startsWith("/gamedata/bundle-ext/v/")) return structuredClone(bundle.ext);
    if (levels[url]) return structuredClone(levels[url]);
    throw new Error(`夹具里没有 ${url}`);
  };
  // 之后的动态导入都会用到这两个替身
  vi.doMock("~/utils/tools", async (importOriginal) => ({ ...(await importOriginal<object>()), _get: get }));
  // 敌人词条、主题机制的配置和界面写在同一个 tsx 里，导入会带进组件库，node 环境里取不到 document。这里不渲染，给个空壳就行
  vi.doMock("@heroui/react", () => ({}));

  const { useGameDataStore } = await import("~/stores/gameDataStore");
  const { useDamageCalculatorStore } = await import("~/stores/damageCalculatorStore");
  const { buildEngineInput, findCharId, DEFAULT_SIM } = await import("~/modules/Tool/DamageCalculator/engine-client/adapter");
  const { dummy } = await import("~/stores/damageCalculator/calcConstants");
  const memory = new Map<string, string>();
  const storage = {
    getItem: (k: string) => memory.get(k) ?? null,
    setItem: (k: string, v: string) => void memory.set(k, v),
    removeItem: (k: string) => void memory.delete(k),
  };
  vi.stubGlobal("localStorage", storage);
  vi.stubGlobal("window", Object.assign(globalThis.window ?? {}, { localStorage: storage }));
  await useGameDataStore.getState().fetchGameDataBasic();
  await useGameDataStore.getState().fetchGameDataExt();
  await useDamageCalculatorStore.getState().initStore(useGameDataStore.getState() as Any);
  const store = () => useDamageCalculatorStore.getState();
  const { skill_table, uniequip_table, character_table, token_table } = useGameDataStore.getState() as Any;

  const catalog = loadCatalog();
  const state: Calculator["state"] = ({ scenario, sim, extraRelics = [], topicItems = [], levelRunes, dummyEnemy, charSpec, place, tokenTable = token_table } = {}) => {
    const s = store();
    const { topic } = s.rogueInput;
    const relics = s.rogueInput[topic].relics
      .map((id: string) => s.relicWrapperMap[topic][id])
      .filter((r: Any) => r?.userActive)
      .map((w: Any) => ({ ...s.relicDataMap[topic][w.id], ...w }));
    const charId = findCharId(character_table, s.charData)!;
    for (const label of Object.keys(charSpec ?? {}))
      if (!s.charInput.charSpec.some((spec) => spec.label === label)) throw new Error(`${s.charData.name}没有「${label}」这项特殊配置`);
    return {
      charId,
      charInput: {
        ...s.charInput,
        ...place,
        ...(charSpec && { charSpec: s.charInput.charSpec.map((spec) => ({ ...spec, key: charSpec[spec.label] ?? spec.key })) }),
      },
      charData: s.charData,
      enemyData: dummyEnemy ? (undefined as Any) : s.enemyData,
      enemyBase: dummyEnemy ? dummy : s.enemyBase,
      stageData: s.stageData,
      levelData: levelRunes ? { ...s.levelData, runes: levelRunes } : s.levelData,
      rogueInput: s.rogueInput,
      enemySpec: s.enemySpec,
      relics: [...relics, ...extraRelics],
      topicSpecItems: topicItems,
      dataVersion: bundle.version.bundleExt,
      tokenTable: tokenTable ?? undefined,
      skillTable: skill_table,
      // 和界面一样，要带哪些召唤物看引擎的清单
      tokenIds: catalog.operators.find(({ id }) => id === charId)?.tokenIds ?? [],
      needs: catalog.operators.find(({ id }) => id === charId)?.needs,
      scenario: { blocking: false, enemyControlled: false, ...scenario },
      sim,
    };
  };
  const build: Calculator["build"] = (options) => buildEngineInput(state(options));

  const prepare: Calculator["prepare"] = async ({ operator: op, stage, enemy, relics, relicLayers = {}, difficulty, dice }, options) => {
    // setRogueKey 会把难度和局外成长重置成默认值，中性档必须在它之后设
    await store().setRogueKey(stage.topic as Any);
    store().setRogueDifficulty(difficulty?.grade ?? NEUTRAL[stage.topic]);
    store().setRogueTech("1");
    await store().setRogueStageId(stage.id);
    store().setRogueLayer(`layer_${difficulty?.layer ?? 1}`);
    expect(store().stageId).toBe(stage.id);
    const enemyData = store().levelData.enemies.find((e) => e.id === enemy.id && e.level === enemy.level);
    expect(enemyData, `${stage.id} 里没有 ${enemy.id}`).toBeTruthy();
    store().setEnemyData(enemyData!);

    store().setActiveCharName(op.name, skill_table, uniequip_table);
    store().setPhaseLevel(String(op.phase));
    store().setLevel(op.level);
    store().setPotential(String(op.potential));
    store().setSkillKey(op.skillId);
    store().setSkillLevel(String(op.skillLevel - 1));
    const { charInput } = store();
    // 摆法里写了用不了的（没解锁的技能、超出范围的等级），store 会换掉，这里就对不上
    expect(charInput).toMatchObject({ phaseLevel: op.phase, level: op.level, skillKey: op.skillId, skillLevel: op.skillLevel - 1, potential: op.potential });
    if (op.module) {
      store().setUniEquipId(op.module.id);
      store().setUniEquipLevel(String(op.module.level - 1));
    } else {
      // 凛御银灰在这份数据里没有任何模组，连「不装模组」那一项（uniequip_001）也没有，跳过
      const none = charInput.equips.find((e) => e.uniEquipId.startsWith("uniequip_001"));
      if (none) store().setUniEquipId(none.uniEquipId);
      expect(store().charInput.uniEquip).toBeUndefined();
    }
    store().setCharsModifier(op.name, { atkOutPercent: 0, atkInPercent: 0, atkFinal: 0, atkSpd: 0 });

    for (const id of [...store().rogueInput[store().rogueInput.topic].relics]) await store().selectRelic(id);
    for (const id of relics) {
      await store().selectRelic(id);
      // 层数留在 store 里不会自己清掉，每次都重设
      if (store().relicWrapperMap[store().rogueInput.topic][id].hasLayer) store().setRelicLayer(id, String(relicLayers[id] ?? 1));
    }
    expect(store().rogueInput[store().rogueInput.topic].relics).toEqual(relics);
    const sim = options?.sim ?? { ...DEFAULT_SIM };
    return build({ ...options, sim: dice ? { dice: { mode: dice }, ...sim } : options?.sim, scenario: { blocking: op.blocking, ...options?.scenario } });
  };
  const extras: Calculator["extras"] = () => {
    const { charData, charInput, enemyBase } = store();
    const { baseAttackTime, atk, maxHp } = enemyBase.attributes;
    return {
      position: charData.position,
      respawnTime: operatorAttributes(charInput).respawnTime,
      enemy: { baseAttackTime, atk, maxHp },
      charSpecs: charInput.charSpec.map(({ label, key, active }) => ({ label, key, active: !!active })),
    };
  };
  return { prepare, build, state, extras };
}
