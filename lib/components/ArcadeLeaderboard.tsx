import ArcadeCard from "@/lib/components/ArcadeCard";
import ArcadeCritterAvatar from "@/lib/components/ArcadeCritterAvatar";
import { getGroupColorMeta } from "@/lib/game/constants";
import type { GameGroupRow, GamePlayerRow, GroupAnswerRow } from "@/lib/game/types";

export type LiveLeaderboardRow = {
  group: GameGroupRow;
  members: GamePlayerRow[];
  roundPoints: number;
};

export function buildLeaderboardRows(
  groups: GameGroupRow[],
  players: GamePlayerRow[],
  answers: GroupAnswerRow[],
  questionIndex: number
): LiveLeaderboardRow[] {
  return groups
    .map((group) => {
      const members = players.filter((p) => p.group_id === group.id);
      const roundAnswer = answers.find(
        (a) => a.group_id === group.id && a.question_index === questionIndex
      );
      return {
        group,
        members,
        roundPoints: roundAnswer?.points ?? 0,
      };
    })
    .sort((a, b) => b.group.total_points - a.group.total_points);
}

type ArcadeLeaderboardProps = {
  rows: LiveLeaderboardRow[];
  gameCode: string;
  highlightGroupId?: string | null;
  title?: string;
  showRoundPoints?: boolean;
};

export default function ArcadeLeaderboard({
  rows,
  gameCode,
  highlightGroupId,
  title = "Group Leaderboard",
  showRoundPoints = true,
}: ArcadeLeaderboardProps) {
  return (
    <ArcadeCard className="w-full" bodyClassName="gap-4 p-6 sm:p-8">
      <h2 className="card-title text-2xl font-black">{title}</h2>

      <ol className="flex flex-col gap-3">
        {rows.map((row, idx) => {
          const meta = getGroupColorMeta(row.group.color);
          const isPlayerGroup = row.group.id === highlightGroupId;
          return (
            <li
              key={row.group.id}
              className={`flex flex-col justify-between gap-3 rounded-box border-2 border-b-4 p-4 sm:flex-row sm:items-center ${
                isPlayerGroup
                  ? `${meta.borderClass} ${meta.bgClass}`
                  : "border-base-300 bg-base-200/60"
              }`}
            >
              <div className="flex items-center gap-3">
                <span className="flex size-9 shrink-0 items-center justify-center rounded-box border-2 border-base-300 bg-base-100 font-mono text-lg font-black">
                  #{idx + 1}
                </span>

                <div>
                  <div className="flex items-center gap-2">
                    <span className={`badge badge-sm border font-black ${meta.badgeClass}`}>
                      {meta.name}
                    </span>
                    <span className="text-lg font-black">{meta.label}</span>
                    {isPlayerGroup && (
                      <span className="badge badge-sm badge-neutral font-bold">Your Group</span>
                    )}
                  </div>
                  {row.members.length > 0 && (
                    <div className="mt-1 flex flex-wrap items-center gap-1.5">
                      {row.members.map((member) => (
                        <span
                          key={member.id}
                          className="inline-flex items-center gap-1 rounded-box border border-base-300 bg-base-100 px-2 py-0.5 text-xs font-bold"
                        >
                          <ArcadeCritterAvatar
                            name={member.username}
                            gameCode={gameCode}
                            sizeClassName="size-4"
                            className="border-0"
                          />
                          {member.username}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              <div className="flex items-center justify-between gap-4 sm:justify-end">
                {showRoundPoints && (
                  <span className="badge badge-outline font-mono font-bold">
                    +{row.roundPoints} pts
                  </span>
                )}
                <span className="font-mono text-2xl font-black">
                  {row.group.total_points.toLocaleString()} pts
                </span>
              </div>
            </li>
          );
        })}
      </ol>
    </ArcadeCard>
  );
}
