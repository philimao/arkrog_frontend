/**
 * 关卡实际使用哪个关卡文件：内容拓展后的替换文件优先于 levelId。
 */
import { describe, expect, test } from "vitest";
import { getStageFinalLevelId } from "~/stores/damageCalculator/calcUtils/gameDataUtils";

describe("getStageFinalLevelId", () => {
  test("没有替换文件时用 levelId", () => {
    expect(getStageFinalLevelId({ levelId: "Obt/Roguelike/RO3/level_rogue3_4-1", levelReplaceIds: [] })).toBe(
      "Obt/Roguelike/RO3/level_rogue3_4-1",
    );
  });

  test("有替换文件时用最后一项（最新一次内容拓展）", () => {
    expect(
      getStageFinalLevelId({
        levelId: "Obt/Roguelike/RO4/level_rogue4_4-3",
        levelReplaceIds: [
          "Obt/Roguelike/RO4/LevelReplacers/level_rogue4_4-3_r1",
          "Obt/Roguelike/RO4/LevelReplacers/level_rogue4_4-3_r2",
        ],
      }),
    ).toBe("Obt/Roguelike/RO4/LevelReplacers/level_rogue4_4-3_r2");
  });

  test("旧数据里没有这个字段时退回 levelId", () => {
    expect(getStageFinalLevelId({ levelId: "a" } as never)).toBe("a");
  });
});
