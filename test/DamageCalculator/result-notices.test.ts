/** 「未计入」和「计算假设」：说的是哪一样、原因怎么缩短、重复的怎么并 */
import { describe, expect, test } from "vitest";
import { assumptionsOf, trimReason, uncountedOf, uncountedPicks } from "~/modules/Tool/DamageCalculator/OperatorSection/result-notices";
import type { EnginePublicResult } from "~/modules/Tool/DamageCalculator/engine-api/types";

const notice = (scope: string, id: string, message = "某个原因") => ({ scope, id, message });

describe("原因去掉结尾的「没有算进结果」", () => {
  test.each([
    // 自己成一个分句的，整个分句去掉
    ["触发闪避后的几秒里才有，没有算进结果", "触发闪避后的几秒里才有"],
    ["模组的「术法充盈」没有做：法术伤害会随命中次数提高，没有算进结果", "模组的「术法充盈」没有做：法术伤害会随命中次数提高"],
    ["数据里没有可计算的效果，它的作用没有算进结果", "数据里没有可计算的效果"],
    // 藏品的理由多半是这个样子
    ["按术师人数提高的法术伤害没有算进结果", "按术师人数提高的法术伤害"],
    ["有一部分效果没有算进结果", "有一部分效果"],
    ["引擎里的敌人不会死，这一条没有算", "引擎里的敌人不会死"],
    ["上面那一条最多叠几层，同样没有算", "上面那一条最多叠几层"],
    // 整句只有一个分句的，剩下的就是没有算的那一项
    ["模组对召唤物的加成没有算进结果", "模组对召唤物的加成"],
    ["技能期间部署风雪之眼造成的伤害没有算", "技能期间部署风雪之眼造成的伤害"],
    // 去掉就不成句的，原样留着
    ["它会让干员不能使用技能；它加的攻击力和攻速也没有算进结果", "它会让干员不能使用技能；它加的攻击力和攻速也没有算进结果"],
    ["晕眩没有模拟，晕眩期间的更高倍率没有算进去", "晕眩没有模拟，晕眩期间的更高倍率没有算进去"],
    ["只算剩下的会算反，所以整件没有算进去", "只算剩下的会算反，所以整件没有算进去"],
    ["这两项都没有算进结果", "这两项都没有算进结果"],
    ["没有算进结果", "没有算进结果"],
    // 没有这几个字的不动
    ["技能可充能多次，引擎只算一次", "技能可充能多次，引擎只算一次"],
  ])("%s", (message, reason) => {
    expect(trimReason(message)).toBe(reason);
  });
});

describe("说的是哪一样", () => {
  const namesOf = (scope: string, id: string) => uncountedOf([notice(scope, id)])[0].names;

  test("藏品、主题机制是名字本身；敌人词条的编号后面还有黑板键，只要前面的", () => {
    expect(namesOf("relic", "《归来》")).toEqual(["《归来》"]);
    expect(namesOf("topic", "背誓")).toEqual(["背誓"]);
    expect(namesOf("enemySpec", "年代印痕.in_game_buff_final_add.enemy_def")).toEqual(["年代印痕"]);
  });

  test("其余的按来源给名字，编号不露出来；干员特殊配置用页面上的配置名", () => {
    const scopes = ["stageRune", "equip", "talent", "trait", "skill", "operator", "scenario", "sim", "timing", "以后的"];
    expect(scopes.map((scope) => namesOf(scope, "10_root.atk")[0])).toEqual(["关卡词条", "模组", "天赋", "特性", "技能", "干员", "场景", "模拟", "出手时间", "其他"]);
    expect(namesOf("operator", "攻击主目标")).toEqual(["攻击主目标"]);
    expect(namesOf("operator", "潜能.ATK")).toEqual(["潜能"]);
  });

  test("天赋、特性、干员里说的是模组改的那一项，叫「模组」「Y 模组」", () => {
    const nameOf = (scope: string, message: string) => uncountedOf([notice(scope, "10_root", message)])[0].names;
    expect(nameOf("trait", "模组「普通攻击命中精英或领袖敌人时获得技力」没有算进结果")).toEqual(["模组"]);
    expect(nameOf("talent", "Y 模组对战栗敌人的增伤没有算进结果")).toEqual(["Y 模组"]);
    expect(nameOf("talent", "天赋一在模组里改过")).toEqual(["天赋"]);
  });

  test("原因相同的并成一条，名字接在一起；同一样有两个原因的列两条", () => {
    const reason = "触发闪避后的几秒里才有，没有算进结果";
    expect(
      uncountedOf([notice("relic", "《归来》", reason), notice("relic", "设计师量尺", reason), notice("talent", "2_1_root.a", "没做"), notice("talent", "2_1_root.b", "没做"), notice("relic", "《归来》", "另一条")]),
    ).toEqual([
      { names: ["《归来》", "设计师量尺"], reason: "触发闪避后的几秒里才有" },
      { names: ["天赋"], reason: "没做" },
      { names: ["《归来》"], reason: "另一条" },
    ]);
  });

  test.each([
    ["stageRune", "0", "关卡词条改了干员的技力消耗，没有算进结果", "改了干员的技力消耗"],
    ["stageRune", "0", "有一部分效果没有算进结果", "有一部分效果"],
    ["stageRune", "0", "环境机制没有算进结果", "环境机制"],
    ["equip", "a.b", "模组对召唤物的加成没有算进结果", "对召唤物的加成"],
    ["equip", "a.b", "模组的这项属性没有算进结果", "这项属性"],
    ["equip", "a.b", "模组：范围里有两名以上敌人才加攻速", "范围里有两名以上敌人才加攻速"],
    ["operator", "潜能.ATK", "潜能的这一项没有算进结果", "这一项"],
    ["skill", "maxCharge", "技能可充能多次，引擎只算一次", "可充能多次，引擎只算一次"],
    ["relic", "《归来》", "《归来》没有算进结果", "没有算进结果"],
    // 名字只是另一个词的开头，不拆
    ["skill", "x", "技能期间部署风雪之眼造成的伤害没有算", "技能期间部署风雪之眼造成的伤害"],
    ["skill", "x", "技能外的伤害没有算", "技能外的伤害"],
    // 天赋、特性、干员里说的是模组的，名字就叫模组
    ["talent", "x", "模组「术法充盈」随命中次数提高的法术伤害没有算进结果", "「术法充盈」随命中次数提高的法术伤害"],
    ["talent", "x", "Y 模组对战栗敌人的增伤（只影响开头十几秒）没有算进结果", "对战栗敌人的增伤（只影响开头十几秒）"],
    ["operator", "10_root", "Y 模组第一次打中被阻挡敌人时的晕眩，和晕眩期间的更高倍率，没有算进结果", "第一次打中被阻挡敌人时的晕眩，和晕眩期间的更高倍率"],
    ["operator", "x", "模组 2 级起「技能期间远程攻击不再降低攻击力」（技能期仍按八折算）没有算进结果", "2 级起「技能期间远程攻击不再降低攻击力」（技能期仍按八折算）"],
  ])("原因开头又是名字的去掉：%s %s %s", (scope, id, message, reason) => {
    expect(uncountedOf([notice(scope, id, message)])[0].reason).toBe(reason);
  });
});

test("简洁版只列用户自己选的：藏品、主题机制、敌人词条、关卡，名字不重复", () => {
  const all = [notice("relic", "《归来》", "一"), notice("relic", "《归来》", "二"), notice("talent", "x"), notice("equip", "x"), notice("operator", "攻击主目标"), notice("stageRune", "a"), notice("stageRune", "b"), notice("topic", "背誓"), notice("enemySpec", "年代印痕.x")];
  expect(uncountedPicks(all)).toEqual(["《归来》", "关卡词条", "背誓", "年代印痕"]);
  expect(uncountedPicks([notice("talent", "x")])).toEqual([]);
});

test("计算假设：连同时间是估计值的，每句只留一次", () => {
  const result = { assumptions: [notice("sim", "a", "站桩"), notice("sim", "b", "满了就放"), notice("sim", "c", "站桩")], estimated: [notice("timing", "timing", "时间是估计的"), notice("timing", "timing", "时间是估计的")] };
  expect(assumptionsOf(result as unknown as EnginePublicResult)).toEqual(["站桩", "满了就放", "时间是估计的"]);
});
