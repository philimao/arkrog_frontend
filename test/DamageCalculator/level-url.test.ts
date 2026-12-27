/**
 * 关卡数据从哪个地址取：后端给了版本号就带上，给不出来就退回不带版本的。地址错了，看过的关卡会一直停在旧数据上。
 */
import { expect, test, vi } from "vitest";

const LEVEL = "Obt/Roguelike/RO4/LevelReplacers/level_rogue4_4-3_r2";
const FILE = "obt&&roguelike&&ro4&&levelreplacers&&level_rogue4_4-3_r2";

/** 重新打开页面，`version` 是版本接口的响应。返回这次发出去的请求。每次都重新加载模块，机器忙的时候要好几秒 */
async function open(version: () => unknown) {
  const urls: string[] = [];
  const level = () => ({ enemies: [], runes: [] });
  vi.resetModules();
  vi.doMock("~/utils/tools", async (original) => ({
    ...(await original<object>()),
    _get: async (url: string) => (urls.push(url), url === "/gamedata/version" ? version() : level()),
  }));
  const { loadLevelData } = await import("~/stores/damageCalculator/calcUtils/gameDataUtils");
  return { urls, loadLevelData };
}

test("后端给了版本号：带在路径里；换多少关都只问一次版本", { timeout: 60_000 }, async () => {
  const { urls, loadLevelData } = await open(() => ({ bundle: "a", bundleExt: "b", level: "1a2b3c4d5e6f" }));
  await Promise.all([loadLevelData(LEVEL), loadLevelData("obt/roguelike/ro1/level_rogue1_1-1")]);
  expect(await loadLevelData(LEVEL)).toEqual({ enemies: [], runes: [] });
  const url = `/gamedata/level/v/1a2b3c4d5e6f/${FILE}`;
  expect(urls).toEqual(["/gamedata/version", url, "/gamedata/level/v/1a2b3c4d5e6f/obt&&roguelike&&ro1&&level_rogue1_1-1", url]);
});

test("老后端没有这一项、后端算不出来、版本接口出错：退回不带版本的地址，关卡照样打得开", { timeout: 60_000 }, async () => {
  vi.spyOn(console, "warn").mockImplementation(() => {});
  const cases = [
    () => ({ bundle: "a", bundleExt: "b" }),
    () => ({ bundle: "a", bundleExt: "b", level: null }),
    () => {
      throw new Error("网络断了");
    },
  ];
  for (const version of cases) {
    const { urls, loadLevelData } = await open(version);
    expect(await loadLevelData(LEVEL)).toEqual({ enemies: [], runes: [] });
    expect(urls).toEqual(["/gamedata/version", `/gamedata/level/${FILE}`]);
  }
});
