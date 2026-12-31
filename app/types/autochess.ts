export type AutochessEnemyTypeKey =
  | "FLY"
  | "TIMES"
  | "ELEMENT"
  | "DOT"
  | "INVISIBLE"
  | "REFLECTION"
  | "SPECIAL"
  | "CRITIC"
  | "REBORN";

export interface AutochessOperatorStatus {
  evolvePhase: string;
  charLevel: number;
  skillLevel: number;
  favorPoint: number;
  equipLevel: number;
}

export interface AutochessGarrison {
  garrisonId: string;
  garrisonDesc: string;
  eventType: string;
  eventTypeDesc: string;
}

export interface AutochessOperator {
  chessId: string;
  goldenChessId: string;
  charId: string;
  name: string;
  chessLevel: number;
  status: AutochessOperatorStatus;
  upgradeNum: number;
  bondIds: string[];
  garrisonIds: string[];
  garrisons: AutochessGarrison[];
}

export interface AutochessBond {
  bondId: string;
  isCore?: boolean;
  hideOperatorList?: boolean;
  /** 超出上限时盟约失效，例如独行。 */
  maxActiveCount?: number;
  name: string;
  desc: string;
  activeCount: number;
  isActiveInDeck: boolean;
  activeCondition: string;
  chessIdList: string[];
  operatorNames: string[];
}

export interface AutochessBand {
  bandId: string;
  bandName: string;
  strategy: string;
  sortId: number;
  totalHp: number;
  bandDesc: string;
  effectId: string;
}

export interface AutochessEnemy {
  enemyId: string;
  name: string;
}

export interface AutochessEnemyGroup {
  type: AutochessEnemyTypeKey;
  typeName: string;
  enemies: AutochessEnemy[];
}

export type AutochessEffectType = "ENEMY_GAIN" | "BUFF_GAIN" | "ENEMY";

export interface AutochessEnemyGainEnemyData {
  attributes: Record<string, number>;
  enemyId?: string;
  enemyName?: string;
  levelType?: string;
  enemyTags?: string[];
}

export interface AutochessEnemyGainEffectStub {
  effectId: string;
  effectType: "ENEMY_GAIN";
  effectName: string;
  effectDesc: string;
}

export interface AutochessEnemyGainGroup {
  id: string;
  enemyPrice: number;
  effects: AutochessEnemyGainEffectStub[];
  enemyData: AutochessEnemyGainEnemyData;
}

export interface AutochessEffectInfo {
  effectId: string;
  effectType: AutochessEffectType;
  effectName: string;
  effectDesc: string;
}

export interface AutochessSeason {
  activityId: string;
  versionId: string;
  name: string;
  /** 旧赛季直接存活动明细，新赛季按版本分表。 */
  versioned: boolean;
  revision: string;
  /** 下一次开期或当前期结束的时间（秒）。 */
  validUntil?: number;
}

export interface AutochessWaveEffect {
  waves: number[];
  hp?: number;
  atk?: number;
  speed?: number;
  excluded?: string[];
}

export interface AutochessMode {
  waveEffects?: AutochessWaveEffect[];
  modeId: string;
  name: string;
  modeType: "SINGLE" | "MULTI";
  modeDifficulty: string;
  waves: number[];
  inactiveBondIds?: string[];
  inactiveEnemyIds?: string[];
}

export interface AutochessTransfer {
  bondId: string;
  itemNames: string[];
}

export interface AutochessPayload {
  season?: AutochessSeason;
  modes?: AutochessMode[];
  transfers?: AutochessTransfer[];
  operators: AutochessOperator[];
  operatorsByLevel: Record<string, AutochessOperator[]>;
  operatorsByBond: Record<string, AutochessOperator[]>;
  bonds: AutochessBond[];
  bands: AutochessBand[];
  enemyTypeDict: Partial<Record<AutochessEnemyTypeKey, string>>;
  enemyGroups: AutochessEnemyGroup[];
  effectInfoDataDict: Record<string, AutochessEffectInfo>;
  enemyGains: AutochessEnemyGainGroup[];
}
