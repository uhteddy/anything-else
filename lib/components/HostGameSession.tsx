"use client";

import { QRCodeSVG } from "qrcode.react";
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import ArcadeButton from "@/lib/components/ArcadeButton";
import ArcadeCard from "@/lib/components/ArcadeCard";
import ArcadeCritterAvatar from "@/lib/components/ArcadeCritterAvatar";
import ArcadeLeaderboard, { buildLeaderboardRows } from "@/lib/components/ArcadeLeaderboard";
import ArcadeLobbyBackdrop from "@/lib/components/ArcadeLobbyBackdrop";
import GameSubHeader from "@/lib/components/GameSubHeader";
import { getGroupColorMeta } from "@/lib/game/constants";
import { useGameSession, useSyncedCountdown } from "@/lib/game/useGameSession";

function subscribeNoop() {
  return () => {};
}

function getBrowserOrigin() {
  return typeof window === "undefined" ? "" : window.location.origin;
}

export default function HostGameSession({ gameId }: { gameId: string }) {
  const { snapshot, serverOffsetMs, error, loading, refresh } = useGameSession(gameId);
  const [actionError, setActionError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [groupSizeInput, setGroupSizeInput] = useState<number | null>(null);
  const [overridingId, setOverridingId] = useState<string | null>(null);
  const [copiedJoinLink, setCopiedJoinLink] = useState(false);
  const autoClosedQuestionRef = useRef<number | null>(null);
  const origin = useSyncExternalStore(subscribeNoop, getBrowserOrigin, () => "");

  const game = snapshot?.game;
  const remaining = useSyncedCountdown(
    game?.question_opened_at,
    game?.question_time_limit_seconds,
    serverOffsetMs,
    game?.phase === "QUESTION_OPEN"
  );

  const runAction = useCallback(
    async (payload: Record<string, unknown>) => {
      setActionError(null);
      setBusy(true);
      try {
        const res = await fetch(`/api/games/${gameId}/action`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });
        const data = await res.json();
        if (!res.ok) {
          setActionError(data.error ?? "Action failed.");
          return false;
        }
        await refresh();
        return true;
      } catch {
        setActionError("Network error. Please try again.");
        return false;
      } finally {
        setBusy(false);
      }
    },
    [gameId, refresh]
  );

  const gamePhase = game?.phase;
  const currentQuestionIndex = game?.current_question_index;

  // Auto-close question when countdown hits 0
  useEffect(() => {
    if (gamePhase !== "QUESTION_OPEN" || currentQuestionIndex === undefined) return;
    if (remaining === 0 && autoClosedQuestionRef.current !== currentQuestionIndex) {
      autoClosedQuestionRef.current = currentQuestionIndex;
      let active = true;
      void (async () => {
        try {
          const res = await fetch(`/api/games/${gameId}/action`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ type: "close_question" }),
          });
          const data = await res.json();
          if (!active) return;
          if (!res.ok && res.status !== 409) {
            setActionError(data.error ?? "Failed to close question.");
          }
          await refresh();
        } catch {
          if (active) setActionError("Network error while closing question.");
        }
      })();
      return () => {
        active = false;
      };
    }
  }, [remaining, gamePhase, currentQuestionIndex, gameId, refresh]);

  if (loading) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-base-200">
        <span className="loading loading-lg loading-spinner" />
      </main>
    );
  }

  if (!snapshot || !game) {
    return (
      <main className="flex min-h-screen flex-col bg-base-200 px-4 py-6">
        <GameSubHeader backHref="/host" backLabel="← Back to Host" />
        <div className="flex flex-1 items-center justify-center">
          <ArcadeCard bodyClassName="items-center gap-4 p-8 text-center">
            <p className="font-bold text-error">{error ?? "Game not found."}</p>
            <ArcadeButton href="/host" variant="primary">
              Back to Question Sets
            </ArcadeButton>
          </ArcadeCard>
        </div>
      </main>
    );
  }

  const { groups, players, answers, totalQuestions } = snapshot;
  const currentAnswers = answers.filter((a) => a.question_index === game.current_question_index);
  const ungradedCount = currentAnswers.filter((a) => a.grading_status !== "GRADED").length;
  const leaderboardRows = buildLeaderboardRows(
    groups,
    players,
    answers,
    game.current_question_index
  );
  const selectedGroupSize = groupSizeInput ?? game.group_size;
  const displayDomain = origin ? origin.replace(/^https?:\/\//, "") : "";
  const qrJoinUrl = origin ? `${origin}/join?pin=${game.pin}` : "";

  async function handleCopyJoinLink() {
    if (!qrJoinUrl) return;
    try {
      await navigator.clipboard.writeText(qrJoinUrl);
      setCopiedJoinLink(true);
      setTimeout(() => setCopiedJoinLink(false), 2000);
    } catch {
      // Clipboard API unavailable in non-secure contexts
    }
  }

  return (
    <main className="relative flex min-h-screen flex-col overflow-hidden bg-base-200 px-4 py-6">
      {(game.phase === "LOBBY" || game.phase === "FINISHED") && <ArcadeLobbyBackdrop />}

      <div className="relative z-10 flex flex-1 flex-col">
        <GameSubHeader
          backHref="/host"
          backLabel="← Question Sets"
          rightSlot={
            <div className="flex items-center gap-2">
              <div className="rounded-box border-2 border-base-300 border-b-4 bg-base-100 px-4 py-2 font-mono text-lg font-black tracking-widest">
                PIN: {game.pin.slice(0, 3)} {game.pin.slice(3)}
              </div>
              {game.phase !== "FINISHED" && (
                <button
                  type="button"
                  className="btn btn-error btn-outline border-2 font-bold"
                  disabled={busy}
                  onClick={() => void runAction({ type: "end" })}
                >
                  End Game
                </button>
              )}
            </div>
          }
        />

        {error && (
          <div className="mx-auto mt-4 flex w-full max-w-5xl items-center justify-between gap-3 rounded-box border-2 border-warning/40 bg-base-100 px-4 py-3 text-base-content">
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

        {actionError && (
          <div className="mx-auto mt-4 w-full max-w-5xl rounded-box bg-error/15 px-4 py-3 font-bold text-error">
            {actionError}
          </div>
        )}

        <div className="mx-auto flex w-full max-w-5xl flex-1 flex-col items-center justify-center gap-8 py-6">
          {/* LOBBY */}
          {game.phase === "LOBBY" && (
            <>
              <div className="grid w-full gap-6 lg:grid-cols-[1.35fr_0.85fr]">
                {/* Primary Arcade Lobby Card: Domain + /join + 6-Tile PIN + Controls */}
                <ArcadeCard
                  accentColor="bg-primary"
                  className="w-full"
                  bodyClassName="justify-between gap-6 p-6 sm:p-8"
                >
                  {/* Domain + /join Marquee */}
                  <div className="flex flex-wrap items-center justify-between gap-3 rounded-box border-2 border-base-300 border-b-4 bg-base-200/70 px-4 py-3.5 sm:px-5">
                    <div className="flex flex-col gap-1 text-left">
                      <span className="badge badge-primary badge-sm font-extrabold tracking-wider uppercase">
                        Join At
                      </span>
                      <p className="break-all font-mono text-xl font-black tracking-tight sm:text-3xl">
                        {displayDomain ? `${displayDomain}/join` : "/join"}
                      </p>
                    </div>
                    {qrJoinUrl && (
                      <ArcadeButton
                        type="button"
                        variant="neutral"
                        onClick={() => void handleCopyJoinLink()}
                      >
                        {copiedJoinLink ? "Copied ✓" : "Copy Link"}
                      </ArcadeButton>
                    )}
                  </div>

                  {/* 6-Tile Arcade Game PIN (mirrors student /join OTP input) */}
                  <div className="flex flex-col items-center gap-3 py-1">
                    <span className="text-xs font-extrabold tracking-widest uppercase opacity-65">
                      Game PIN
                    </span>
                    <div
                      aria-label={`Game PIN ${game.pin}`}
                      className="grid w-full max-w-md grid-cols-[repeat(3,minmax(0,1fr))_auto_repeat(3,minmax(0,1fr))] items-center gap-1.5 sm:gap-2"
                    >
                      {game.pin.split("").map((digit, index) => (
                        <div key={index} className="contents">
                          {index === 3 && (
                            <span
                              aria-hidden="true"
                              className="select-none px-0.5 text-center font-mono text-2xl font-black opacity-35 sm:text-3xl"
                            >
                              -
                            </span>
                          )}
                          <span className="flex h-16 items-center justify-center rounded-box border-2 border-primary/40 border-b-4 bg-base-100 font-mono text-4xl font-black tracking-tight sm:h-20 sm:text-5xl">
                            {digit}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Host Lobby Controls */}
                  <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
                    <select
                      aria-label="Group size"
                      className="select select-lg border-2 border-base-300 border-b-4 bg-base-100 font-mono font-black"
                      value={selectedGroupSize}
                      onChange={(e) => setGroupSizeInput(Number(e.target.value))}
                    >
                      {[2, 3, 4, 5, 6].map((n) => (
                        <option key={n} value={n}>
                          Group size: {n}
                        </option>
                      ))}
                    </select>
                    <ArcadeButton
                      type="button"
                      variant="primary"
                      size="lg"
                      disabled={busy || players.length === 0}
                      onClick={() =>
                        void runAction({ type: "assign_groups", groupSize: selectedGroupSize })
                      }
                    >
                      Assign Groups →
                    </ArcadeButton>
                  </div>
                </ArcadeCard>

                {/* Secondary Arcade Card: Instant-Join QR Code */}
                <ArcadeCard
                  accentColor="bg-secondary"
                  hoverLift
                  className="w-full text-center"
                  bodyClassName="items-center justify-between gap-4 p-6 sm:p-8"
                >
                  <div className="flex flex-col items-center gap-1.5">
                    <span className="badge badge-secondary badge-sm font-extrabold tracking-wider uppercase">
                      Instant Join
                    </span>
                    <h2 className="text-2xl font-black tracking-tight">Scan QR Code</h2>
                  </div>

                  <div className="flex items-center justify-center rounded-box border-2 border-base-300 border-b-4 bg-white p-4">
                    {qrJoinUrl ? (
                      <QRCodeSVG
                        value={qrJoinUrl}
                        size={196}
                        level="M"
                        bgColor="#ffffff"
                        fgColor="#0f172a"
                        title={`QR code to join game ${game.pin}`}
                      />
                    ) : (
                      <div className="size-49 animate-pulse rounded bg-slate-100" />
                    )}
                  </div>

                  <p className="text-sm font-bold opacity-75">
                    Opens <span className="font-mono font-black text-secondary">/join</span> with
                    PIN pre-filled!
                  </p>
                </ArcadeCard>
              </div>

              <section className="w-full">
                <h2 className="mb-3 text-xl font-black">Players ({players.length})</h2>
                <ul className="grid gap-3 sm:grid-cols-2 md:grid-cols-4">
                  {players.map((p) => (
                    <li
                      key={p.id}
                      className="flex items-center justify-between gap-2 rounded-box border-2 border-base-300 border-b-4 bg-base-100 p-3"
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        <ArcadeCritterAvatar
                          name={p.username}
                          gameCode={game.pin}
                          sizeClassName="size-10"
                        />
                        <span className="truncate text-base font-bold">{p.username}</span>
                      </div>
                      <button
                        type="button"
                        className="btn btn-xs btn-ghost text-error"
                        title="Remove student"
                        onClick={() => void runAction({ type: "remove_player", playerId: p.id })}
                      >
                        ✕
                      </button>
                    </li>
                  ))}
                </ul>
              </section>
            </>
          )}

          {/* GROUPING */}
          {game.phase === "GROUPING" && (
            <div className="flex w-full flex-col gap-6">
              <div className="flex flex-wrap items-end justify-between gap-4">
                <div>
                  <h1 className="text-4xl font-black">Groups Assigned</h1>
                  <p className="text-base font-medium opacity-75">
                    Have students find their color group before starting.
                  </p>
                </div>
                <ArcadeButton
                  type="button"
                  variant="primary"
                  size="lg"
                  disabled={busy}
                  onClick={() => void runAction({ type: "start" })}
                >
                  Start Question 1 →
                </ArcadeButton>
              </div>

              <div className="grid gap-6 sm:grid-cols-2">
                {groups.map((group) => {
                  const meta = getGroupColorMeta(group.color);
                  const members = players.filter((p) => p.group_id === group.id);
                  return (
                    <div
                      key={group.id}
                      className={`flex flex-col gap-4 rounded-box border-2 border-slate-900/20 border-b-8 p-6 ${meta.solidBgClass}`}
                    >
                      <h2 className="text-3xl font-black">{meta.label}</h2>
                      <ul className="flex flex-wrap gap-3">
                        {members.map((m) => (
                          <li
                            key={m.id}
                            className="flex items-center gap-2 rounded-box border-2 border-slate-900/20 border-b-4 bg-white px-3 py-2 text-slate-900"
                          >
                            <ArcadeCritterAvatar
                              name={m.username}
                              gameCode={game.pin}
                              sizeClassName="size-9"
                            />
                            <span className="text-base font-black">{m.username}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* QUESTION OPEN */}
          {game.phase === "QUESTION_OPEN" && (
            <div className="flex w-full flex-col gap-6">
              <div className="flex flex-col items-center gap-6 rounded-box border-2 border-base-300 border-b-8 bg-base-100 p-8 text-center sm:p-12">
                <div className="flex w-full items-center justify-between">
                  <span className="badge badge-primary badge-lg font-black">
                    Question {game.current_question_index + 1} / {totalQuestions}
                  </span>
                  <div className="flex items-center gap-3">
                    <span className="rounded-box border-2 border-base-300 bg-base-200 px-4 py-1.5 font-mono text-2xl font-black">
                      {remaining}s
                    </span>
                    <ArcadeButton
                      type="button"
                      variant="secondary"
                      disabled={busy}
                      onClick={() => void runAction({ type: "close_question" })}
                    >
                      Close Early
                    </ArcadeButton>
                  </div>
                </div>
                <h1 className="max-w-3xl text-3xl leading-tight font-black sm:text-5xl">
                  {game.current_prompt}
                </h1>
              </div>

              <div className="grid gap-4 sm:grid-cols-2 md:grid-cols-4">
                {groups.map((group) => {
                  const meta = getGroupColorMeta(group.color);
                  const answered = currentAnswers.some((a) => a.group_id === group.id);
                  return (
                    <div
                      key={group.id}
                      className={`flex items-center justify-between rounded-box border-2 border-slate-900/20 border-b-8 p-4 ${meta.solidBgClass}`}
                    >
                      <span className="text-lg font-black">{meta.label}</span>
                      <span className="rounded-box bg-black/25 px-2.5 py-1 text-xs font-black">
                        {answered ? "Answered ✓" : "Thinking…"}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* QUESTION CLOSED (WITH JEV + MANUAL BACKUP GRADING & OVERRIDE) */}
          {game.phase === "QUESTION_CLOSED" && (
            <div className="flex w-full flex-col gap-6">
              <ArcadeCard className="w-full" bodyClassName="gap-5 p-6 sm:p-8">
                <div className="flex flex-wrap items-start justify-between gap-4 border-b-2 border-base-300 pb-4">
                  <div>
                    <h1 className="text-2xl font-black">
                      Question {game.current_question_index + 1}: {game.current_prompt}
                    </h1>
                    <p className="mt-1 text-base font-medium opacity-85">
                      <span className="font-bold opacity-100">Reference Answer: </span>
                      {game.revealed_answer}
                    </p>
                  </div>

                  <ArcadeButton
                    type="button"
                    variant="primary"
                    disabled={busy || ungradedCount > 0}
                    onClick={() => void runAction({ type: "advance" })}
                  >
                    {ungradedCount > 0
                      ? `Grade ${ungradedCount} Pending Answer${ungradedCount > 1 ? "s" : ""}`
                      : "Show Leaderboard →"}
                  </ArcadeButton>
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  {groups.map((group) => {
                    const meta = getGroupColorMeta(group.color);
                    const ans = currentAnswers.find((a) => a.group_id === group.id);
                    const needsManual = ans?.grading_status === "NEEDS_MANUAL";
                    const showControls = ans && (needsManual || overridingId === ans.id);

                    return (
                      <div
                        key={group.id}
                        className="overflow-hidden rounded-box border-2 border-base-300 border-b-4 bg-base-200/50"
                      >
                        <div
                          className={`flex items-center justify-between px-4 py-2 ${meta.solidBgClass}`}
                        >
                          <span className="font-black">{meta.label}</span>
                          <span className="font-mono text-sm font-black">
                            {!ans
                              ? "No Answer (0 pts)"
                              : ans.grading_status === "PENDING"
                                ? "Jev Grading…"
                                : needsManual
                                  ? "Manual Grade Needed"
                                  : `${ans.is_correct ? "Correct" : "Incorrect"} · +${ans.points} pts`}
                          </span>
                        </div>

                        <div className="flex flex-col gap-3 p-4">
                          <p className="text-base font-medium">
                            {ans ? (
                              `“${ans.answer_text}”`
                            ) : (
                              <span className="opacity-60">No submission recorded.</span>
                            )}
                          </p>

                          {ans && ans.grading_status === "GRADED" && overridingId !== ans.id && (
                            <div className="flex items-center justify-between text-xs opacity-75">
                              <span>
                                Graded by {ans.graded_by} · Accuracy{" "}
                                {Math.round((ans.accuracy_score ?? 0) * 100)}%
                              </span>
                              <button
                                type="button"
                                className="link font-bold"
                                onClick={() => setOverridingId(ans.id)}
                              >
                                Override
                              </button>
                            </div>
                          )}

                          {showControls && (
                            <div className="flex flex-wrap gap-2 border-t border-base-300 pt-3">
                              <button
                                type="button"
                                className="btn btn-sm btn-success"
                                disabled={busy}
                                onClick={async () => {
                                  await runAction({
                                    type: "manual_grade",
                                    answerId: ans.id,
                                    isCorrect: true,
                                    accuracyScore: 1,
                                  });
                                  setOverridingId(null);
                                }}
                              >
                                Correct (100%)
                              </button>
                              <button
                                type="button"
                                className="btn btn-sm btn-warning"
                                disabled={busy}
                                onClick={async () => {
                                  await runAction({
                                    type: "manual_grade",
                                    answerId: ans.id,
                                    isCorrect: true,
                                    accuracyScore: 0.5,
                                  });
                                  setOverridingId(null);
                                }}
                              >
                                Partial (50%)
                              </button>
                              <button
                                type="button"
                                className="btn btn-sm btn-error"
                                disabled={busy}
                                onClick={async () => {
                                  await runAction({
                                    type: "manual_grade",
                                    answerId: ans.id,
                                    isCorrect: false,
                                    accuracyScore: 0,
                                  });
                                  setOverridingId(null);
                                }}
                              >
                                Incorrect (0)
                              </button>
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </ArcadeCard>
            </div>
          )}

          {/* LEADERBOARD */}
          {game.phase === "LEADERBOARD" && (
            <div className="flex w-full flex-col gap-6">
              <div className="flex justify-end">
                <ArcadeButton
                  type="button"
                  variant="primary"
                  size="lg"
                  disabled={busy}
                  onClick={() => void runAction({ type: "advance" })}
                >
                  {game.current_question_index + 1 >= totalQuestions
                    ? "Finish & Show Final Standings →"
                    : `Next Question (${game.current_question_index + 2}/${totalQuestions}) →`}
                </ArcadeButton>
              </div>
              <ArcadeLeaderboard rows={leaderboardRows} gameCode={game.pin} title="Standings" />
            </div>
          )}

          {/* FINISHED */}
          {game.phase === "FINISHED" && (
            <div className="flex w-full flex-col gap-6">
              {leaderboardRows[0] && (
                <div
                  className={`rounded-box border-2 border-slate-900/20 border-b-8 p-8 text-center sm:p-10 ${
                    getGroupColorMeta(leaderboardRows[0].group.color).solidBgClass
                  }`}
                >
                  <h1 className="text-4xl font-black sm:text-6xl">
                    1st Place: {getGroupColorMeta(leaderboardRows[0].group.color).label}!
                  </h1>
                  <p className="mt-2 font-mono text-3xl font-black">
                    {leaderboardRows[0].group.total_points.toLocaleString()} pts
                  </p>
                </div>
              )}
              <ArcadeLeaderboard
                rows={leaderboardRows}
                gameCode={game.pin}
                title="Final Standings"
                showRoundPoints={false}
              />
            </div>
          )}
        </div>
      </div>
    </main>
  );
}
