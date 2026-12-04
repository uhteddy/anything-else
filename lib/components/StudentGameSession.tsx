"use client";

import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import ArcadeButton from "@/lib/components/ArcadeButton";
import ArcadeCard from "@/lib/components/ArcadeCard";
import ArcadeCritterAvatar from "@/lib/components/ArcadeCritterAvatar";
import ArcadeLeaderboard, { buildLeaderboardRows } from "@/lib/components/ArcadeLeaderboard";
import ArcadeLobbyBackdrop from "@/lib/components/ArcadeLobbyBackdrop";
import GameSubHeader from "@/lib/components/GameSubHeader";
import { getGroupColorMeta } from "@/lib/game/constants";
import {
  clearStudentSession,
  parseStudentSession,
  readRawStudentSession,
  type StoredStudentSession,
} from "@/lib/game/studentSession";
import { useGameSession, useSyncedCountdown } from "@/lib/game/useGameSession";

function subscribeNoop() {
  return () => {};
}

export default function StudentGameSession({ gameId }: { gameId: string }) {
  const rawSession = useSyncExternalStore(
    subscribeNoop,
    () => readRawStudentSession(gameId),
    () => undefined
  );
  const session = useMemo<StoredStudentSession | null | undefined>(() => {
    if (rawSession === undefined) return undefined;
    if (rawSession === null) return null;
    return parseStudentSession(rawSession);
  }, [rawSession]);

  const [drafts, setDrafts] = useState<Record<number, string>>({});
  const [submitErrors, setSubmitErrors] = useState<Record<number, string | null>>({});
  const [submitting, setSubmitting] = useState(false);
  const [rememberedGroupId, setRememberedGroupId] = useState<string | null>(null);

  const { snapshot, serverOffsetMs, error, loading, refresh } = useGameSession(
    gameId,
    session === undefined ? null : (session?.token ?? null)
  );

  const game = snapshot?.game;

  useEffect(() => {
    if (game?.phase === "FINISHED") {
      clearStudentSession(gameId);
    }
  }, [game?.phase, gameId]);
  const remaining = useSyncedCountdown(
    game?.question_opened_at,
    game?.question_time_limit_seconds,
    serverOffsetMs,
    game?.phase === "QUESTION_OPEN"
  );

  if (session === undefined || loading) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-base-200">
        <span className="loading loading-lg loading-spinner" />
      </main>
    );
  }

  if (!session || !snapshot || !game) {
    return (
      <main className="flex min-h-screen flex-col bg-base-200 px-4 py-6">
        <GameSubHeader backHref="/join" backLabel="← Join Game" />
        <div className="flex flex-1 items-center justify-center">
          <ArcadeCard bodyClassName="items-center gap-4 p-8 text-center">
            <p className="font-bold text-error">
              {error ?? "Session expired. Rejoin with your game PIN and nickname."}
            </p>
            <ArcadeButton href="/join" variant="primary">
              Rejoin Game
            </ArcadeButton>
          </ArcadeCard>
        </div>
      </main>
    );
  }

  const { groups, players, answers, totalQuestions } = snapshot;
  const me = players.find((p) => p.id === session.playerId);
  if (me?.group_id && me.group_id !== rememberedGroupId) {
    setRememberedGroupId(me.group_id);
  }

  if (!me && game.phase !== "FINISHED") {
    return (
      <main className="flex min-h-screen flex-col bg-base-200 px-4 py-6">
        <GameSubHeader backHref="/join" backLabel="← Join Game" />
        <div className="flex flex-1 items-center justify-center">
          <ArcadeCard bodyClassName="items-center gap-4 p-8 text-center">
            <p className="font-bold text-error">
              You are no longer in this game. Rejoin with your game PIN and nickname.
            </p>
            <ArcadeButton href="/join" variant="primary">
              Rejoin Game
            </ArcadeButton>
          </ArcadeCard>
        </div>
      </main>
    );
  }

  const effectiveGroupId = me?.group_id ?? rememberedGroupId;
  const myGroup = groups.find((g) => g.id === effectiveGroupId);
  const groupMeta = myGroup ? getGroupColorMeta(myGroup.color) : null;
  const teammates = myGroup ? players.filter((p) => p.group_id === myGroup.id) : [];
  const qIndex = game.current_question_index;
  const draft = drafts[qIndex] ?? "";
  const submitError = submitErrors[qIndex] ?? null;
  const myRoundAnswer = myGroup
    ? answers.find((a) => a.group_id === myGroup.id && a.question_index === qIndex)
    : undefined;
  const leaderboardRows = buildLeaderboardRows(groups, players, answers, qIndex);
  const myRank = myGroup ? leaderboardRows.findIndex((r) => r.group.id === myGroup.id) + 1 : null;

  async function handleSubmitAnswer(e: React.FormEvent) {
    e.preventDefault();
    if (!session || !draft.trim()) return;
    setSubmitErrors((prev) => ({ ...prev, [qIndex]: null }));
    setSubmitting(true);
    try {
      const res = await fetch(`/api/games/${gameId}/answers`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${session.token}`,
        },
        body: JSON.stringify({ answerText: draft }),
      });
      const data = await res.json();
      if (!res.ok) {
        setSubmitErrors((prev) => ({
          ...prev,
          [qIndex]: data.error ?? "Failed to submit answer.",
        }));
        await refresh();
        return;
      }
      await refresh();
    } catch {
      setSubmitErrors((prev) => ({
        ...prev,
        [qIndex]: "Network error. Please try again.",
      }));
    } finally {
      setSubmitting(false);
    }
  }

  const stageBgClass =
    game.phase === "GROUPING" && groupMeta
      ? groupMeta.solidBgClass
      : "bg-base-200 text-base-content";

  return (
    <div
      className={`relative flex min-h-screen flex-col overflow-hidden px-4 py-6 transition-colors duration-200 ${stageBgClass}`}
    >
      {(game.phase === "LOBBY" || game.phase === "FINISHED") && <ArcadeLobbyBackdrop />}

      <div className="relative z-10 flex flex-1 flex-col">
        <GameSubHeader
          backHref="/join"
          backLabel="← Leave"
          rightSlot={
            <div className="flex items-center gap-2 text-base-content">
              {groupMeta && game.phase !== "LOBBY" && game.phase !== "GROUPING" && (
                <span className={`badge badge-lg border-2 font-black ${groupMeta.badgeClass}`}>
                  {groupMeta.label}
                </span>
              )}
              <div className="rounded-box border-2 border-base-300 border-b-4 bg-base-100 px-3 py-1.5 font-mono text-base font-black tracking-widest">
                PIN: {game.pin.slice(0, 3)} {game.pin.slice(3)}
              </div>
            </div>
          }
        />

        {error && (
          <div className="mx-auto mt-4 flex w-full max-w-4xl items-center justify-between gap-3 rounded-box border-2 border-warning/40 bg-base-100 px-4 py-3 text-base-content">
            <span className="font-bold text-error">{error}</span>
            <button
              type="button"
              className="btn btn-sm btn-neutral"
              onClick={() => void refresh()}
            >
              Retry
            </button>
          </div>
        )}

        <div className="mx-auto flex w-full max-w-4xl flex-1 flex-col items-center justify-center gap-8 py-6">
          {/* LOBBY */}
          {game.phase === "LOBBY" && (
            <>
              <ArcadeCard
                className="w-full max-w-sm"
                bodyClassName="items-center gap-3 p-6 text-center"
              >
                <ArcadeCritterAvatar
                  name={session.username}
                  gameCode={game.pin}
                  sizeClassName="size-24"
                />
                <h1 className="text-3xl font-black">{session.username}</h1>
                <div className="flex items-center gap-2 text-sm font-bold opacity-70">
                  <span className="loading loading-sm loading-dots" />
                  <span>Waiting for host to assign groups…</span>
                </div>
              </ArcadeCard>

              <section className="w-full">
                <h2 className="mb-3 text-lg font-black">Players ({players.length})</h2>
                <ul className="grid gap-3 sm:grid-cols-2 md:grid-cols-3">
                  {players.map((p) => (
                    <li
                      key={p.id}
                      className={`flex items-center gap-3 rounded-box border-2 border-b-4 bg-base-100 p-3 ${
                        p.id === session.playerId ? "border-primary" : "border-base-300"
                      }`}
                    >
                      <ArcadeCritterAvatar
                        name={p.username}
                        gameCode={game.pin}
                        sizeClassName="size-10"
                      />
                      <span className="truncate text-base font-bold">{p.username}</span>
                    </li>
                  ))}
                </ul>
              </section>
            </>
          )}

          {/* GROUPING — Full-screen color + accessible text name (Req 4.4.4, 11.4) */}
          {game.phase === "GROUPING" && groupMeta && (
            <div className="flex w-full max-w-2xl flex-col items-center gap-8 text-center">
              <div className="flex flex-col items-center gap-3">
                <h1 className="text-5xl font-black sm:text-7xl">{groupMeta.label}</h1>
                <p className="max-w-md text-xl font-bold opacity-95">
                  Find your teammates! Any group member can submit your group&apos;s answer.
                </p>
              </div>
              <div className="grid w-full gap-4 sm:grid-cols-3">
                {teammates.map((m) => (
                  <div
                    key={m.id}
                    className="flex flex-col items-center gap-3 rounded-box border-2 border-slate-900/20 border-b-8 bg-white p-5 text-slate-900 shadow-lg"
                  >
                    <ArcadeCritterAvatar
                      name={m.username}
                      gameCode={game.pin}
                      sizeClassName="size-16"
                    />
                    <span className="truncate text-lg font-black">
                      {m.username}
                      {m.id === session.playerId ? " (You)" : ""}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* QUESTION OPEN */}
          {game.phase === "QUESTION_OPEN" && groupMeta && (
            <div className="flex w-full max-w-2xl flex-col gap-5">
              <div
                className={`rounded-box border-2 border-slate-900/20 border-b-8 p-6 ${groupMeta.solidBgClass}`}
              >
                <div className="mb-2 flex items-center justify-between">
                  <span className="text-sm font-black opacity-90">
                    Question {qIndex + 1} of {totalQuestions}
                  </span>
                  <span className="rounded-box bg-black/25 px-3 py-1 font-mono text-lg font-black">
                    {remaining}s
                  </span>
                </div>
                <h1 className="text-2xl font-black sm:text-3xl">{game.current_prompt}</h1>
              </div>

              {myRoundAnswer ? (
                <ArcadeCard className="w-full" bodyClassName="items-center gap-4 p-8 text-center">
                  <h2 className="text-2xl font-black">Answer Sent!</h2>
                  <p className="max-w-lg text-lg font-medium opacity-85">
                    “{myRoundAnswer.answer_text}”
                  </p>
                  <div className="flex items-center gap-2 text-sm font-bold opacity-70">
                    <span className="loading loading-sm loading-dots" />
                    <span>Waiting for other groups to finish…</span>
                  </div>
                </ArcadeCard>
              ) : (
                <ArcadeCard className="w-full" bodyClassName="gap-4 p-6">
                  <form onSubmit={handleSubmitAnswer} className="flex flex-col gap-4">
                    <textarea
                      rows={4}
                      value={draft}
                      onChange={(e) =>
                        setDrafts((prev) => ({
                          ...prev,
                          [qIndex]: e.target.value,
                        }))
                      }
                      placeholder="Type your group's answer here…"
                      aria-label="Type your group's answer"
                      className="textarea textarea-lg w-full border-2 border-base-300 text-lg font-medium focus:border-primary"
                    />
                    {submitError && <p className="font-bold text-error">{submitError}</p>}
                    <ArcadeButton
                      type="submit"
                      variant="primary"
                      size="lg"
                      block
                      disabled={submitting || !draft.trim() || remaining === 0}
                    >
                      {submitting ? "Submitting…" : "Submit Group Answer"}
                    </ArcadeButton>
                  </form>
                </ArcadeCard>
              )}
            </div>
          )}

          {/* QUESTION CLOSED */}
          {game.phase === "QUESTION_CLOSED" && (
            <div className="flex w-full max-w-2xl flex-col gap-6">
              <div className="overflow-hidden rounded-box border-2 border-base-300 border-b-8 bg-base-100">
                <div
                  className={`flex flex-wrap items-center justify-between gap-2 px-6 py-4 text-white ${
                    !myRoundAnswer || myRoundAnswer.grading_status !== "GRADED"
                      ? "bg-slate-600"
                      : myRoundAnswer.is_correct
                        ? "bg-emerald-600"
                        : "bg-rose-600"
                  }`}
                >
                  <span className="text-xl font-black">
                    {!myRoundAnswer
                      ? "No Answer Submitted"
                      : myRoundAnswer.grading_status === "PENDING"
                        ? "Grading Answer…"
                        : myRoundAnswer.grading_status === "NEEDS_MANUAL"
                          ? "Instructor is Grading…"
                          : myRoundAnswer.is_correct
                            ? "Correct!"
                            : "Incorrect"}
                  </span>
                  <span className="font-mono text-2xl font-black">
                    +{myRoundAnswer?.points ?? 0} pts
                  </span>
                </div>

                <div className="flex flex-col gap-3 p-6">
                  {myRoundAnswer && (
                    <p className="text-lg font-bold">“{myRoundAnswer.answer_text}”</p>
                  )}
                  <p className="border-t border-base-300 pt-3 text-sm font-medium opacity-80">
                    <span className="font-bold opacity-100">Reference answer: </span>
                    {game.revealed_answer}
                  </p>
                </div>
              </div>
            </div>
          )}

          {/* LEADERBOARD / FINISHED */}
          {(game.phase === "LEADERBOARD" || game.phase === "FINISHED") && (
            <div className="flex w-full flex-col gap-6">
              {game.phase === "FINISHED" && leaderboardRows[0] && (
                <div
                  className={`rounded-box border-2 border-slate-900/20 border-b-8 p-8 text-center ${
                    getGroupColorMeta(leaderboardRows[0].group.color).solidBgClass
                  }`}
                >
                  <h1 className="text-4xl font-black sm:text-5xl">
                    1st Place: {getGroupColorMeta(leaderboardRows[0].group.color).label}!
                  </h1>
                  <p className="mt-1 font-mono text-2xl font-black">
                    {leaderboardRows[0].group.total_points.toLocaleString()} pts
                  </p>
                </div>
              )}

              {myGroup && myRank && (
                <div className="text-center text-lg font-black">
                  Your Group Rank: #{myRank} · {myGroup.total_points.toLocaleString()} pts
                </div>
              )}

              <ArcadeLeaderboard
                rows={leaderboardRows}
                gameCode={game.pin}
                highlightGroupId={myGroup?.id}
                title={game.phase === "FINISHED" ? "Final Standings" : "Leaderboard"}
                showRoundPoints={game.phase !== "FINISHED"}
              />
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
