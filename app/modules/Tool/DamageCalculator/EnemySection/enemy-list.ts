import { dummy } from "~/stores/damageCalculator/calcConstants";
import type { EnemyData } from "~/types/gameData";

/** 不能打的占位单位 */
const ignoreEnemyNames = ["温迪戈大盾", "年代印痕", "昔日道标", "仅剩的创意", "受符"];
const ignoreEnemyIds = [
  "enemy_1324_wdsdw", //萨卡兹悖谬裂变学徒（虚像）
];

/** 这一关里能选来打的 */
export const listedEnemies = (enemies: EnemyData[]): EnemyData[] =>
  enemies.filter((enemy) => !ignoreEnemyNames.includes(enemy.name.m_value!) && !ignoreEnemyIds.includes(enemy.id));

/** 现在打的是谁。还没选时算的就是木桩 */
export const currentEnemy = (enemyData: EnemyData | undefined, enemies: EnemyData[]): EnemyData | undefined =>
  enemyData ?? enemies.find(({ id }) => id === dummy.id);

/** 被恐卡兹寄生：头像上有小红点，死后会生成恐卡兹 */
export const isParasitized = (enemy: EnemyData): boolean =>
  !!enemy.talentBlackboard?.some(({ key, valueStr }) => key === "parasitic" && valueStr === "true");

/** 从别的敌人复制来的木桩，数据里还留着那个敌人的显示名，不能用 */
export const enemyLabel = (enemy: EnemyData): string => (enemy.id !== dummy.id && enemy.displayName?.m_value) || enemy.name.m_value!;
