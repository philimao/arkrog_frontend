import type { TournamentData } from "~/types/tournamentsData";

/** 换掉第 index 支队伍的头像，不改动传入的数据；没有这支队伍时原样返回。 */
export function withTeamAvatar(
  data: TournamentData,
  index: number,
  avatar: string,
): TournamentData {
  if (!data.teams?.[index]) return data;
  return {
    ...data,
    teams: data.teams.map((team, i) =>
      i === index ? { ...team, avatar } : team,
    ),
  };
}
