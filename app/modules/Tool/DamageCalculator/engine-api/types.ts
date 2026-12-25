/**
 * 逐帧引擎的对外格式：界面怎么把一次计算描述给引擎，引擎还给界面什么。
 *
 * 全部是纯数据：能 `JSON.stringify`，不含函数和类实例。
 * 这里只说明每个字段是什么、单位是什么；引擎怎么用它们不写在这里。
 * 时间以帧计的，1 秒是 30 帧。
 *
 * 前端仓库和后端仓库各有一份，内容完全相同，以后端仓库的那份为准：要改先改后端的，再整个文件复制到前端。
 */

/**
 * 对外格式的版本号，输入、结果、清单共用。两边不同时算不出结果，页面会要求刷新，所以只在破坏性变更时加一：
 * 删掉或改名字段、改变字段的含义或类型、加必填的输入字段。
 * 清单里加场景选项、结果里加可选字段、多一种伤害类型都不加；读的一方遇到不认识的字段要无视
 */
export const ENGINE_API_VERSION = 13;

/** 黑板：键 → 数值。只有字符串值的条目（选择器之类）不进引擎 */
export type Blackboard = Record<string, number>;

/** 一条说明：没支持的效果、被忽略的效果、用到的假设 */
export interface EngineNotice {
  /** 来自哪里：skill / talent / trait / equip / relic / topic / stageRune / enemySpec / operator / timing / sim / scenario */
  scope: string;
  /** 具体是哪一个：技能 id、藏品名、黑板键等 */
  id: string;
  /** 给用户看的一句话 */
  message: string;
}

/* ---------- 输入 ---------- */

export interface TalentInput {
  /** 数据里的 prefabKey，用来认是哪个天赋 */
  prefabKey: string;
  blackboard: Blackboard;
}

/** 藏品、难度、关卡词条、手填项带来的常驻加成。干员自己的天赋和技能不在这里 */
export interface EngineModifiers {
  /** 局外加成 */
  outer: {
    /** 关卡词条 `char_attribute_mul`：直接倍率（0.5 = 减半），一条词条一项 */
    runeMul: { atk: number[]; def: number[]; maxHp: number[] };
    /** 藏品、局外成长等的固定加值之和 */
    add: { atk: number; def: number; maxHp: number };
    /** 藏品、局外成长等的百分比之和，增量（0.43 = +43%） */
    mul: { atk: number; def: number; maxHp: number };
  };
  /** 局内固定加值之和 */
  atkAdd: number;
  /** 局内乘算之和，增量（0.4 = +40%） */
  atkMul: number;
  /** 局内最终加算，固定值 */
  atkFinalAdd: number;
  /** 局内最终乘算，倍率 */
  atkFinalMul: number;
  /** 局内固定加值之和 */
  defAdd: number;
  /** 局内乘算之和，增量 */
  defMul: number;
  /** 局内乘算之和，增量 */
  maxHpMul: number;
  /** 局内攻速加值之和。局外的已经并进 `base.attackSpeed` */
  attackSpeedAdd: number;
  /** 每秒技力回复的加值之和 */
  spRecoveryPerSecAdd: number;
  /** 各类伤害的增伤倍率（易伤、职业增伤） */
  damageScale: { phy: number; mag: number; pure: number };
}

/** 干员得到的常驻加成 */
export interface EngineOperatorModifiers extends EngineModifiers {
  /**
   * 藏品、词条等一共加了多少攻速：局外的固定加值 + 局内的加值，不含干员自己的潜能、模组、天赋、技能。
   * 局外那部分已经并进 `operator.base.attackSpeed`、局内那部分就是 `attackSpeedAdd`，**这个字段不参与计算**，只用来判断要不要给出提示
   */
  relicAttackSpeedAdd: number;
}

/** 召唤物（后端的 `token_table`）：按干员当前的精英阶段和等级选好的面板 */
export interface EngineTokenInput {
  name: string;
  /**
   * 白值，不含局外加成（那些在 `modifiers.outer`）。`attackSpeed` 例外，已经并进藏品的固定攻速加值。
   * `baseAttackTime` 的单位是秒，`spRecoveryPerSec` 是每秒回复的技力
   */
  base: { atk: number; baseAttackTime: number; attackSpeed: number; spRecoveryPerSec: number };
  /** 场上最多几只 */
  maxDeployCount: number;
  /** 召唤物得到的藏品、词条加成，和干员自己的分开 */
  modifiers: EngineModifiers;
  /** 召唤物自己的技能，取和干员技能相同的等级；没有技能时为 null */
  skill: { id: string; spCost: number; initSp: number; blackboard: Blackboard } | null;
}

/** 界面上处于激活状态的一项干员特殊配置 */
export interface EngineCharSpec {
  /** 配置名 */
  label: string;
  /** 选中的选项 */
  key: string;
}

export interface EngineOperatorInput {
  /** `char_xxx`，不用中文名 */
  id: string;
  /** 精英化阶段（0～2） */
  phase: number;
  /** 当前阶段的等级 */
  level: number;
  /**
   * 白值：基础 + 信赖 + 潜能 + 模组固定加值，不含局外加成（那些在 `modifiers.outer`）。
   * `attackSpeed` 例外，已经并进藏品的固定攻速加值
   */
  base: {
    atk: number;
    def: number;
    maxHp: number;
    /** 秒 */
    baseAttackTime: number;
    attackSpeed: number;
    /** 每秒回复的技力 */
    spRecoveryPerSec: number;
    /** 阻挡数：基础 + 模组固定加值。技能期间的变化在技能黑板里，藏品给的没有算进来 */
    blockCnt: number;
  };
  /** 当前练度、模组下的特性黑板 */
  trait: Blackboard;
  /** 当前练度、潜能、模组下生效的天赋（含模组追加的隐藏天赋） */
  talents: TalentInput[];
  skill: {
    id: string;
    /** 解包原值：INCREASE_WITH_TIME / INCREASE_WHEN_ATTACK / … */
    spType: string;
    spCost: number;
    initSp: number;
    /** 每次回复得到的点数 */
    spIncrement: number;
    maxCharge: number;
    /** 解包里的持续时间（秒）；不是限时技能时为 0 或 -1 */
    durationSec: number;
    /** 解包原值：NONE / AMMO */
    durationType: string;
    blackboard: Blackboard;
  };
  /** 模组；没有装模组时为 null */
  equip: { id: string; level: number } | null;
  /** 界面上激活的干员特殊配置，按界面上的顺序 */
  charSpecs: EngineCharSpec[];
  /** 召唤物 id → 数据，要带哪几种见清单的 `tokenIds`。后端没有下发的那一种，这里没有那个键 */
  tokens?: Record<string, EngineTokenInput>;
}

export interface EngineEnemyInput {
  id: string;
  /** 最终防御：各种加成都已经算进去 */
  def: number;
  /** 最终法抗：各种加成都已经算进去 */
  magicResistance: number;
  /** 物理和法术的减伤，0～1 */
  damageReduction: number;
  levelType: "NORMAL" | "ELITE" | "BOSS";
  /** 免疫晕眩 */
  stunImmune: boolean;
  /** 空中单位 */
  flying: boolean;
}

/** 场景选项的值 */
export type ScenarioValue = boolean | number | string;

/**
 * 概率判定怎么掷。
 * - `expected`：能按概率折算的取期望值，其余的抽样取平均
 * - `sampled`：全部抽样，跑多个种子取平均
 * - `seeded`：全部抽样，只跑一个种子
 * - `success` / `fail`：每次判定都成 / 都不成
 */
export interface EngineDice {
  mode: "expected" | "sampled" | "seeded" | "success" | "fail";
  /** 种子的名字。不写用引擎的默认值 */
  seed?: string;
  /** 要跑多个种子时跑几个。不写用引擎的默认值 */
  seeds?: number;
}

export interface EngineInput {
  /** `ENGINE_API_VERSION` */
  schemaVersion: number;
  /** 解包数据版本，原样写进结果 */
  dataVersion: string;
  sim: {
    /** 模拟到这一帧之前为止 */
    maxFrames: number;
    /** 干员在第几帧部署 */
    deployFrame: number;
    /** 不写用引擎的默认值 */
    dice?: EngineDice;
  };
  operator: EngineOperatorInput;
  modifiers: EngineOperatorModifiers;
  enemy: EngineEnemyInput;
  /** 战场假设，界面上可调：选项的键 → 值。这个技能有哪些选项、能取什么值，见清单的 `scenarioOptions`。清单里没有的键不会采用 */
  scenario: Record<string, ScenarioValue>;
  /** 生成输入时已经发现的未支持项、忽略项和假设，原样并进结果 */
  notices: { unsupported: EngineNotice[]; ignored: EngineNotice[]; assumptions: EngineNotice[] };
}

/* ---------- 结果 ---------- */

export type SegmentName = "attack" | "skill";

/** 一段时间里的合计 */
export interface SegmentSummary {
  /** 这一段多长，单位是帧。取平均时可以带小数 */
  frames: number;
  /** 造成伤害的次数。取期望或平均时可以带小数 */
  hits: number;
  /** 总伤害 */
  total: number;
  /** 总伤害按类型分：伤害类型 → 数值。认识的有 `phy` 物理、`mag` 法术、`pure` 真实、`element` 元素，以后可能有别的 */
  byType: Record<string, number>;
  /** 每秒伤害 */
  dps: number;
}

/** 稳态范围内的一种单击 */
export interface EnginePublicHitKind {
  segment: SegmentName;
  /** 伤害类型，和 `SegmentSummary.byType` 的键相同 */
  type: string;
  /** 一击的伤害 */
  value: number;
}

export interface EnginePublicSummary {
  /** 稳态取法：最后一个完整循环 / 后一半循环平均 / 整段 */
  mode: "last" | "mean" | "whole";
  /** 稳态循环：普攻期、技能期、两者合计。模拟长度里没有完整循环时为 null */
  steady: { attack: SegmentSummary; skill: SegmentSummary; cycle: SegmentSummary } | null;
  /**
   * 选了几个敌人时才有：每个敌人各挨多少，和 `steady` 同一段时间，加起来等于 `steady`（那是几个合计）。
   * 先后就是编号，第一个是一直被瞄准的那个。只有一个敌人、没有稳态时没有这个字段，旧版本的后端也没有
   */
  enemies?: Record<"attack" | "skill" | "cycle", SegmentSummary>[];
  /** 技能整局放不出来，等于只打普攻：只有 `steady.attack` 有意义 */
  idle: boolean;
  /** 部署即放、整局只放一次的技能：只有 `steady.skill` 有意义 */
  once: boolean;
  /** 稳态取的是包含好几次技能的「大循环」时不为 null；`skills` 是里面有几次技能 */
  bigCycle: { skills: number } | null;
  hitKinds: EnginePublicHitKind[];
}

/** 影响结果的概率是怎么掷的 */
export interface EnginePublicDice {
  /** 实际跑了几个种子 */
  seeds: number;
  /** 各个种子的循环 DPS 里最小和最大的。没有稳态时为 null */
  cycleDps: { min: number; max: number } | null;
}

/** 一个阶段的面板，各种加成都已经算进去 */
export interface EnginePublicPanel {
  atk: number;
  def: number;
  maxHp: number;
  attackSpeed: number;
}

/** 引擎还给界面的结果 */
export interface EnginePublicResult {
  /** `ENGINE_API_VERSION` */
  schemaVersion: number;
  /** 输入里的 `dataVersion` */
  dataVersion: string;
  /** unsupported：干员或技能没有接入，或输入有缺，没有算 */
  status: "ok" | "unsupported";
  operatorId: string;
  skillId: string;
  /** 引擎答不支持时的原因，有结果时为 null。旧版本的后端没有这个字段 */
  reason?: EngineNotice | null;
  /** 没有算时为 null */
  summary: EnginePublicSummary | null;
  /**
   * 干员自己的面板，不含召唤物的。没有算时为 null，旧版本的后端没有这个字段。
   * `base` 是技能没开的时候；`skill` 是技能加成全部生效、能叠的叠满时的，刚开技能时实际可能更低。
   * 司霆惊蛰例外，取最后一次技能结束前的实际数值
   */
  panel?: { base: EnginePublicPanel; skill: EnginePublicPanel } | null;
  /** 没有影响结果的概率时为 null */
  dice: EnginePublicDice | null;
  /** 没有算进结果的效果 */
  unsupported: EngineNotice[];
  /** 本次计算用到的假设 */
  assumptions: EngineNotice[];
  /** 时间是估计值的那几项 */
  estimated: EngineNotice[];
}

/* ---------- 清单 ---------- */

interface ScenarioOptionBase {
  /** `EngineInput.scenario` 里的键 */
  key: string;
  /** 界面上显示的名字 */
  label: string;
  /** 小字说明 */
  description?: string;
}

/** 一个场景选项：叫什么、能取什么值、默认取什么。界面照它渲染，不认识的 `kind` 不显示、也不发 */
export type ScenarioOption =
  /** 是或否。默认值可以随干员是近战位还是远程位而不同 */
  | (ScenarioOptionBase & { kind: "boolean"; default: boolean | { melee: boolean; ranged: boolean } })
  /** 几个里选一个 */
  | (ScenarioOptionBase & {
      kind: "choice";
      choices: { value: string; label: string; description?: string }[];
      default: string;
    })
  /** 整数，`min` 到 `max`，两头都能取 */
  | (ScenarioOptionBase & { kind: "count"; min: number; max: number; default: number });

/** 一个接入了引擎的技能 */
export interface EngineCatalogSkill {
  id: string;
  /** 会改变这个技能结果的场景选项，界面只摆这些，按这个顺序 */
  scenarioOptions: ScenarioOption[];
}

/** 一名接入了引擎的干员 */
export interface EngineCatalogOperator {
  /** `char_xxx` */
  id: string;
  name: string;
  /** 接入了的技能 */
  skills: EngineCatalogSkill[];
  /** 生成输入时要带上哪几种召唤物的数据 */
  tokenIds: string[];
}

/** 引擎能算什么 */
export interface EngineCatalog {
  /** `ENGINE_API_VERSION` */
  schemaVersion: number;
  operators: EngineCatalogOperator[];
  /** 不造成伤害、不用算的技能：技能 id → 给用户看的说明 */
  noDamageSkills: Record<string, string>;
}
