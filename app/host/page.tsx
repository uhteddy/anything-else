"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { signOut } from "@/lib/auth";
import ArcadeButton from "@/lib/components/ArcadeButton";
import ArcadeCard from "@/lib/components/ArcadeCard";
import GameSubHeader from "@/lib/components/GameSubHeader";
import type { ActiveGameSummary, QuestionSetSummaryRow } from "@/lib/game/types";

const QUESTION_SET_ACCENT_BARS = ["bg-primary", "bg-secondary", "bg-accent", "bg-info"] as const;

export default function HostDashboard() {
  const router = useRouter();
  const [questionSets, setQuestionSets] = useState<QuestionSetSummaryRow[]>([]);
  const [activeGame, setActiveGame] = useState<ActiveGameSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [startingId, setStartingId] = useState<string | null>(null);
  const [endingActive, setEndingActive] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    Promise.all([fetch("/api/question-sets"), fetch("/api/games")])
      .then(async ([questionSetsRes, gameRes]) => {
        const [questionSetsData, gameData] = await Promise.all([
          questionSetsRes.json(),
          gameRes.json(),
        ]);
        if (!active) return;
        if (questionSetsRes.ok) setQuestionSets(questionSetsData.questionSets);
        else setError(questionSetsData.error ?? "Could not load question sets.");
        if (gameRes.ok) setActiveGame(gameData.game ?? null);
      })
      .catch(() => {
        if (active) setError("Could not load host dashboard.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  async function handleStartGame(questionSetId: string) {
    setError(null);
    setStartingId(questionSetId);
    try {
      const res = await fetch("/api/games", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ questionSetId }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "Failed to create game.");
        return;
      }
      router.push(`/host/game/${data.game.id}`);
    } catch {
      setError("Failed to create game.");
    } finally {
      setStartingId(null);
    }
  }

  async function handleEndActiveGame() {
    if (!activeGame) return;
    setError(null);
    setEndingActive(true);
    try {
      const res = await fetch(`/api/games/${activeGame.id}/action`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ type: "end" }),
      });
      if (!res.ok) {
        const data = await res.json();
        setError(data.error ?? "Failed to end active game.");
        return;
      }
      const endedQuestionSetId = activeGame.questionSetId;
      setActiveGame(null);
      setQuestionSets((prev) =>
        prev.map((q) => (q.id === endedQuestionSetId ? { ...q, isLocked: false } : q))
      );
    } catch {
      setError("Failed to end active game.");
    } finally {
      setEndingActive(false);
    }
  }

  async function handleDelete(questionSetId: string) {
    setError(null);
    try {
      const res = await fetch(`/api/question-sets/${questionSetId}`, { method: "DELETE" });
      if (!res.ok) {
        const data = await res.json();
        setError(data.error ?? "Cannot delete question set.");
        return;
      }
      setQuestionSets((prev) => prev.filter((q) => q.id !== questionSetId));
    } catch {
      setError("Cannot delete question set.");
    }
  }

  async function handleSignOut() {
    await signOut();
    router.push("/");
    router.refresh();
  }

  return (
    <main className="flex min-h-screen flex-col bg-base-200 px-4 py-6">
      <GameSubHeader
        backHref="/"
        rightSlot={
          <div className="flex items-center gap-2">
            <ArcadeButton href="/host/create" variant="secondary">
              + Create Question Set
            </ArcadeButton>
            <ArcadeButton type="button" variant="neutral" onClick={handleSignOut}>
              Sign Out
            </ArcadeButton>
          </div>
        }
      />

      <div className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-8 py-8">
        <section className="flex flex-col gap-2">
          <h1 className="text-4xl font-black tracking-tight sm:text-5xl">Host a Game</h1>
          <p className="text-lg font-medium opacity-75">
            Select a question set to open a live lobby for your class.
          </p>
        </section>

        {activeGame && (
          <ArcadeCard
            accentColor="bg-accent"
            accentSize="sm"
            bodyClassName="flex-col justify-between gap-4 p-5 sm:flex-row sm:items-center"
          >
            <div className="flex flex-col gap-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="badge badge-success font-extrabold">Live Game</span>
                <span className="font-mono text-sm font-black tracking-widest">
                  PIN: {activeGame.pin.slice(0, 3)} {activeGame.pin.slice(3)}
                </span>
                <span className="badge badge-neutral badge-sm font-bold">
                  {activeGame.phase.replace("_", " ")}
                </span>
              </div>
              <p className="text-lg font-black">
                {activeGame.questionSetTitle}{" "}
                <span className="text-sm font-bold opacity-70">
                  · {activeGame.playerCount} {activeGame.playerCount === 1 ? "player" : "players"}
                </span>
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <ArcadeButton href={`/host/game/${activeGame.id}`} variant="primary">
                Resume Game →
              </ArcadeButton>
              <button
                type="button"
                className="btn btn-error btn-outline border-2 font-extrabold"
                disabled={endingActive}
                onClick={() => void handleEndActiveGame()}
              >
                {endingActive ? "Ending…" : "End Game"}
              </button>
            </div>
          </ArcadeCard>
        )}

        {error && <p className="rounded-box bg-error/15 px-4 py-3 font-bold text-error">{error}</p>}

        {loading ? (
          <div className="flex justify-center py-12">
            <span className="loading loading-lg loading-spinner" />
          </div>
        ) : questionSets.length === 0 ? (
          <ArcadeCard accentColor="bg-secondary" bodyClassName="items-center gap-4 p-8 text-center">
            <h2 className="text-2xl font-black">No question sets yet</h2>
            <p className="opacity-75">
              Create your first open-response question set to start hosting live games.
            </p>
            <ArcadeButton href="/host/create" variant="primary">
              + Create Your First Question Set
            </ArcadeButton>
          </ArcadeCard>
        ) : (
          <section className="grid w-full gap-6 md:grid-cols-2 lg:grid-cols-3">
            {questionSets.map((qs, index) => (
              <ArcadeCard
                key={qs.id}
                accentColor={QUESTION_SET_ACCENT_BARS[index % QUESTION_SET_ACCENT_BARS.length]}
                accentSize="sm"
                hoverLift
                bodyClassName="justify-between gap-6 p-6"
              >
                <div className="flex flex-col gap-2">
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="card-title text-2xl font-black">{qs.title}</h2>
                    <span className="badge badge-neutral font-bold">{qs.questionCount} Qs</span>
                  </div>
                  {qs.isLocked && (
                    <span className="badge badge-warning badge-sm font-bold">Live game active</span>
                  )}
                </div>

                <div className="flex flex-col gap-2">
                  <ArcadeButton
                    type="button"
                    variant="primary"
                    block
                    disabled={startingId === qs.id || qs.questionCount === 0}
                    onClick={() => handleStartGame(qs.id)}
                  >
                    {startingId === qs.id
                      ? "Starting…"
                      : activeGame
                        ? "End Current & Start"
                        : "Start Game"}
                  </ArcadeButton>
                  <div className="flex gap-2">
                    <Link
                      href={`/host/question-sets/${qs.id}/edit`}
                      aria-disabled={qs.isLocked}
                      tabIndex={qs.isLocked ? -1 : undefined}
                      className={`btn btn-sm flex-1 border-2 border-base-300 bg-base-100 font-bold ${
                        qs.isLocked ? "pointer-events-none opacity-50" : ""
                      }`.trim()}
                    >
                      Edit
                    </Link>
                    <button
                      type="button"
                      className="btn btn-sm btn-error btn-outline flex-1"
                      disabled={qs.isLocked}
                      onClick={() => handleDelete(qs.id)}
                    >
                      Delete
                    </button>
                  </div>
                </div>
              </ArcadeCard>
            ))}
          </section>
        )}
      </div>
    </main>
  );
}
