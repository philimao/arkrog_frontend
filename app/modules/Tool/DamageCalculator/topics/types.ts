import type { RelicBuff, RogueTopic } from "~/types/gameData";

/**
 * 主题配置：一个肉鸽主题在伤害计算器里需要手工维护的全部「数据」。
 *
 * 这里只放数据，不放计算顺序。解释这些数据的代码在：
 * - 难度：`topics/difficulty.ts` 的 `applyTopicDifficulty`（由 `CalculatorHelper.analyzeRogueDifficulty` 调用）
 * - 导航：`EnemySection/enemyUtils.ts` 的 `getNavOfZone`、`getDefaultLayerForZone`、`getDefaultLayerForStage`
 *
 * 每个数字的来源写在各主题文件的注释里；汇总见 `docs/11-topic-config.md`。
 */
export interface TopicConfig {
  key: RogueTopic;
  /** 关卡 id 的前缀，如 `ro1` */
  stagePrefix: string;
  difficulty: TopicDifficultyConfig;
  /** 局外成长（科技树类）对我方面板的加成档位，第一档固定是「未点亮」 */
  techTree: TechTreeTier[];
  navigation: TopicNavigationConfig;
  /**
   * 主题机制（幻觉、回响、坍缩范式这类由用户按当局情况勾选的效果）。
   * 写了它的主题用通用的选择面板（`TopicSpecSection/components/GenericTopicSelector.tsx`）；
   * rogue_4 / 5 / 6 有各自专门的面板，不走这里。
   */
  mechanics?: TopicMechanicGroup[];
}

/**
 * 主题机制的一个分组，对应选择面板里的一节。
 * 面板上除了解包原文，只有下面这几样短的；什么时候会出现、怎么来的之类写在注释里，不给用户看（docs/03-relic-adaptation-guide.md 第 5.7 节）
 */
export interface TopicMechanicGroup {
  id: string;
  title: string;
  /** 会影响结果、但这一组里没有列出来的几种，接在标题下的「未计入」标签后面 */
  uncounted?: string;
  /** 组内最多同时选几个；不写不限。超出时挤掉最早选的。能选几个的，标题旁显示「已选 / 上限」 */
  max?: number;
  items: TopicMechanicItem[];
}

export interface TopicMechanicItem {
  id: string;
  name: string;
  /** 效果原文（解包文案，去掉富文本标记） */
  description: string;
  /** 解包文案没写的数值，只写数 */
  note?: string;
  /** 文案里有、但没有算进去的几样，接在「未计入」标签后面 */
  uncounted?: string;
  /** 选上是按什么情况算的，文案里看不出来时才写。放在名字旁的问号里 */
  hint?: string;
  /**
   * 交给藏品黑板的效果，写法与解包里的藏品 buff 相同：
   * - 我方：`key` 用 `char_attribute_mul`（百分比，0.5 = +50%）或 `char_attribute_add`（加值）；
   * - 敌方：`key` 用 `enemy_attribute_mul`，数值是倍率（1.1 = ×1.1），攻速、法抗是加值；
   *   可带 `selector.enemy_level_type`（NORMAL / ELITE / BOSS，一条 buff 只能写一个）、`tag`（敌人种类）。
   * 空数组表示只展示、不参与计算。
   */
  buffs: RelicBuff[];
  /** 从哪个难度起才会出现；低于它时不可选 */
  minDifficulty?: number;
}

export interface TechTreeTier {
  /**
   * 查表键，也是存进 `rogueInput[topic].tech` 的值。
   * 必须能被 `parseFloat(label).toString()` 还原（写成 `"1.20"` 会查不到）。
   */
  label: string;
  /** 下拉里显示的文案；不写就显示 `label` */
  name?: string;
  /** 三项各自的倍率（1.2 = +20%） */
  buff: { atk: number; def: number; max_hp: number };
}

export interface TopicDifficultyConfig {
  /** 难度名（不含等级），如「正式调查」。用在面板公式的来源说明里 */
  name: string;
  /** 最高难度等级 N；下拉提供 N0 ~ N{max} */
  max: number;
  /**
   * 每进入新的一层，敌人攻击力 / 生命值的增幅（百分数，下标 = 难度等级）。
   * 第 L 层的倍率是 (1 + x%)^L。没有逐层增幅的主题写 null。
   */
  perLayer: {
    atk: number[];
    maxHp: number[];
    /** 参与计算的最高层，也是层数下拉的上限。超过它的层按它算 */
    maxLayer: number;
  } | null;
  /** 不吃逐层增幅的敌人 id */
  perLayerExclude?: string[];
  /** 难度词条，按书写顺序依次写入 */
  rules: DifficultyRule[];
}

/** 词条的作用对象 */
export type DifficultyRuleTarget =
  /** 全体敌人（没选敌人时也会写入） */
  | "ALL"
  /** 精英敌人 */
  | "ELITE"
  /** 领袖敌人 */
  | "BOSS"
  /** 精英与领袖敌人 */
  | "ELITE_BOSS"
  /** 指定 id 的敌人 */
  | { ids: string[] }
  /** 我方全体干员 */
  | "OPERATOR";

/**
 * 词条写入的槽位，格式为「乘区.槽」。各乘区的数值约定不同，所以必须显式写，不能自动推断：
 *
 * | 乘区 | 运算 | value 怎么填 |
 * |---|---|---|
 * | `in_game_buff_final_mul.enemy_*` | 连乘 | 倍率（1.2 = ×1.2） |
 * | `relic_rune_mul.enemy_atk/def/max_hp`、`relic_rune_mul.atk/def/max_hp` | 以 1 为基数相加 | 增量（0.2 = +20%），会与同槽的藏品效果加算 |
 * | `relic_rune_mul.enemy_damage_resistance` | 取最大值 | 减伤比例（0.1 = 减伤 10%） |
 * | `in_game_buff_add.*` | 相加 | 加值（10 = +10） |
 */
export type DifficultyRuleSlot =
  | "in_game_buff_final_mul.enemy_atk"
  | "in_game_buff_final_mul.enemy_def"
  | "in_game_buff_final_mul.enemy_max_hp"
  | "in_game_buff_final_mul.enemy_move_speed"
  | "relic_rune_mul.enemy_atk"
  | "relic_rune_mul.enemy_def"
  | "relic_rune_mul.enemy_max_hp"
  | "relic_rune_mul.enemy_damage_resistance"
  | "in_game_buff_add.enemy_magic_resistance"
  | "in_game_buff_add.enemy_attack_speed"
  | "relic_rune_mul.atk"
  | "relic_rune_mul.def"
  | "relic_rune_mul.max_hp";

export interface DifficultyRule {
  /** 从哪个难度等级起生效 */
  from: number;
  /** 只在 `from` 这一个等级生效（低难度的「仅限该难度」减益） */
  only?: boolean;
  target: DifficultyRuleTarget;
  /** 不吃这条词条的敌人 id */
  exclude?: string[];
  slot: DifficultyRuleSlot;
  value: number;
  /**
   * 同类词条相加的分组名。
   *
   * 有的主题规定「同类百分比效果叠加计算」（rogue_3）：同一分组、同一槽位的词条先把 value 相加，
   * 再作为一个整体写入。此时 value 一律填**增量**（0.05 = +5%）：连乘槽写入 1 + Σ，减伤槽写入 Σ。
   * 不写分组的词条各自独立写入（即与其它来源叠乘 / 取最大）。
   */
  sumGroup?: string;
  /** 只有选了局外成长（科技树档位 > 1）才生效，用于随难度自动生效的成长节点 */
  requiresTech?: boolean;
  /** 面板公式里显示的来源说明：词条原文。解释器会自动加上「难度名·等级 | 」前缀 */
  label: string;
}

/** 选中某个分区（或关卡）时层数怎么定 */
export type LayerPolicy =
  /** 沿用用户当前选的层 */
  | "keep"
  /** 固定为这一层，写 `layer_N` */
  | `layer_${number}`
  /** 当前层超过上限时回落到上限，否则不变 */
  | { max: `layer_${number}` };

export interface TopicNavigationConfig {
  /**
   * 险路恶敌（`{prefix}_b_{序号}[_变体]`）所在的区域：区域 id → 序号列表。
   * 序号不是层号，解包里也没有这层关系，只能按游戏内实际情况手写。
   * 没有登记的序号不会出现在任何常规层里。
   */
  bossZones: Record<string, number[]>;
  /** 区域名后追加的领袖名：区域 id → 名字 */
  bossSuffix?: Record<string, string>;
  /**
   * 区域的默认层数：区域 id → `layer_N`。
   * 不写时第 i 个常规区域（从 1 数）是第 i 层，第 7 个起是第 i-1 层（第六层的另一个结局区域）。
   */
  zoneLayer?: Record<string, `layer_${number}`>;
  /** 区域在下拉里显示的层号（罗马数字）。不写时按顺序编号；写 null 表示不编号（隐藏层） */
  zoneDisplayLayer?: Record<string, number | null>;
  /** 狭路相逢（`duel`）可以出现的常规区域的序号（从 0 起）。没有这类关卡的主题不写 */
  duelZoneIndexes?: number[];
  /** 主题专属的特殊分区，排在常规层之后 */
  extraZones?: TopicExtraZone[];
  /**
   * 事件类关卡（类型码 `ev`）里属于「诡意行商」的关卡 id。
   * 没列在这里的 `ev` 关归入「不期而遇」。不写表示该主题全部 `ev` 关都算行商（rogue_4/5 的现状）。
   */
  shopStages?: string[];
  /**
   * 个别关卡不按 id 规则归类时，显式指定它属于哪个分区：关卡 id → 分区 id。
   * 登记后这个关卡只出现在指定的分区里。
   */
  stageZone?: Record<string, string>;
  /** 没有固有层数的关卡选中时自动切到的层：关卡 id → `layer_N`。优先级高于分区的层数规则 */
  stageLayer?: Record<string, `layer_${number}`>;
}

export interface TopicExtraZone {
  id: string;
  name: string;
  /** 关卡 id 匹配规则；args 是 id 按 `_` 切开的结果 */
  match: (stageId: string, args: string[]) => boolean;
  /** 选中该分区时的层数 */
  layer: LayerPolicy;
}
