/**
 * 赛事表单里给队伍上传头像：选中图片以后只改那支队伍的头像。
 * 组件只渲染成静态的 HTML，拿到上传按钮的 `beforeOpen` 直接调用。
 */
import { createElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, expect, test, vi } from "vitest";
import type { TournamentData } from "~/types/tournamentsData";

type TriggerProps = { beforeOpen: () => boolean };
const triggers: TriggerProps[] = [];
vi.doMock("~/components/COS/UploadCenterTrigger", () => ({
  default: (props: TriggerProps) => (triggers.push(props), null),
}));
vi.doMock("@heroui/react", () => ({
  Tooltip: ({ children }: { children: ReactNode }) => children,
}));
// 只用到几个样式类名，不必带上整张表单
vi.doMock("~/modules/Tournament/components/TournamentForm/index", () => ({
  getInputClassName: () => "",
  labelClassName: "",
  labelWithTooltipClassName: "",
}));
const { default: TournamentTeamsAccordionItem } =
  await import("~/modules/Tournament/components/TournamentForm/TournamentTeamsAccordionItem");
const { withTeamAvatar } =
  await import("~/modules/Tournament/components/TournamentForm/withTeamAvatar");
const { useStorageStore } = await import("~/stores/storageStore");

const team = (name: string) => ({
  name,
  id: name,
  avatar: `${name}.png`,
  members: [],
  leader: "",
  keyMember: "",
});
const form = () =>
  ({
    name: "测试赛事",
    type: "team",
    avatar: "tournament.png",
    teams: [team("A"), team("B"), team("C")],
  }) as unknown as TournamentData;

beforeEach(() => {
  triggers.length = 0;
});

test("给第二支队伍选图：只有它的头像变了，赛事图标和别的队伍不变", () => {
  let data = form();
  const setFormData = vi.fn((update: React.SetStateAction<TournamentData>) => {
    data = typeof update === "function" ? update(data) : update;
  });
  renderToStaticMarkup(
    createElement(TournamentTeamsAccordionItem, {
      formData: data,
      setFormData,
      handleKeyDown: vi.fn(),
      touchedFields: new Set<string>(),
      handleBlur: vi.fn(),
    }),
  );
  expect(triggers).toHaveLength(3);
  expect(triggers[1].beforeOpen()).toBe(true);

  // 打开上传中心以后表单又改过：以选中图片那一刻的数据为准
  data = { ...data, name: "改过的名字" };
  useStorageStore.getState().onUploadedItemClick?.({
    Key: "new.png",
    LastModified: "",
    ETag: "",
    Size: "0",
    Owner: { ID: "" },
    StorageClass: "STANDARD",
    url: "https://example.com/new.png",
  });

  const expected = form();
  expected.name = "改过的名字";
  expected.teams![1].avatar = "https://example.com/new.png";
  expect(setFormData).toHaveBeenCalledTimes(1);
  expect(data).toEqual(expected);
});

test("不改传入的数据；别的队伍还是原来的对象", () => {
  const before = form();
  const after = withTeamAvatar(before, 0, "new.png");
  expect(before).toEqual(form());
  expect(after.teams![0]).toEqual({ ...team("A"), avatar: "new.png" });
  expect(after.teams![1]).toBe(before.teams![1]);
  expect(after.teams![2]).toBe(before.teams![2]);
});

test("没有这支队伍时原样返回", () => {
  const data = form();
  expect(withTeamAvatar(data, 3, "new.png")).toBe(data);
  const noTeams = { ...form(), teams: undefined } as unknown as TournamentData;
  expect(withTeamAvatar(noTeams, 0, "new.png")).toBe(noTeams);
});
