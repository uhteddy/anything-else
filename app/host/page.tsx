"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { signOut } from "@/lib/auth";
import ArcadeButton from "@/lib/components/ArcadeButton";
import ArcadeCard from "@/lib/components/ArcadeCard";
import GameSubHeader from "@/lib/components/GameSubHeader";
import type { QuizSummaryRow } from "@/lib/game/types";

const QUIZ_ACCENT_BARS = ["bg-primary", "bg-secondary", "bg-accent", "bg-info"] as const;

export default function HostDashboard() {
  const router = useRouter();
  const [quizzes, setQuizzes] = useState<QuizSummaryRow[]>([]);
  const [groupSize, setGroupSize] = useState(3);
  const [loading, setLoading] = useState(true);
  const [startingId, setStartingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    fetch("/api/quizzes")
      .then(async (res) => {
        const data = await res.json();
        if (!active) return;
        if (res.ok) setQuizzes(data.quizzes);
        else setError(data.error ?? "Could not load quizzes.");
      })
      .catch(() => {
        if (active) setError("Could not load quizzes.");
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
        body: JSON.stringify({ questionSetId, groupSize }),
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

  async function handleDelete(quizId: string) {
    setError(null);
    try {
      const res = await fetch(`/api/quizzes/${quizId}`, { method: "DELETE" });
      if (!res.ok) {
        const data = await res.json();
        setError(data.error ?? "Cannot delete quiz.");
        return;
      }
      setQuizzes((prev) => prev.filter((q) => q.id !== quizId));
    } catch {
      setError("Cannot delete quiz.");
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
              + Create Quiz
            </ArcadeButton>
            <ArcadeButton type="button" variant="neutral" onClick={handleSignOut}>
              Sign Out
            </ArcadeButton>
          </div>
        }
      />

      <div className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-8 py-8">
        <section className="flex flex-wrap items-end justify-between gap-4">
          <div className="flex flex-col gap-2">
            <h1 className="text-4xl font-black tracking-tight sm:text-5xl">Host a Game</h1>
            <p className="text-lg font-medium opacity-75">
              Select a quiz to open a live lobby for your class.
            </p>
          </div>

          <label className="flex items-center gap-3 rounded-box border-2 border-base-300 bg-base-100 px-4 py-2">
            <span className="text-sm font-extrabold uppercase">Group Size</span>
            <select
              className="select select-sm border-2 border-base-300 font-mono font-black"
              value={groupSize}
              onChange={(e) => setGroupSize(Number(e.target.value))}
            >
              {[2, 3, 4, 5, 6].map((n) => (
                <option key={n} value={n}>
                  {n} students
                </option>
              ))}
            </select>
          </label>
        </section>

        {error && <p className="rounded-box bg-error/15 px-4 py-3 font-bold text-error">{error}</p>}

        {loading ? (
          <div className="flex justify-center py-12">
            <span className="loading loading-lg loading-spinner" />
          </div>
        ) : quizzes.length === 0 ? (
          <ArcadeCard accentColor="bg-secondary" bodyClassName="items-center gap-4 p-8 text-center">
            <h2 className="text-2xl font-black">No quizzes yet</h2>
            <p className="opacity-75">Create your first open-response quiz to start hosting live games.</p>
            <ArcadeButton href="/host/create" variant="primary">
              + Create Your First Quiz
            </ArcadeButton>
          </ArcadeCard>
        ) : (
          <section className="grid w-full gap-6 md:grid-cols-2 lg:grid-cols-3">
            {quizzes.map((quiz, index) => (
              <ArcadeCard
                key={quiz.id}
                accentColor={QUIZ_ACCENT_BARS[index % QUIZ_ACCENT_BARS.length]}
                accentSize="sm"
                hoverLift
                bodyClassName="justify-between gap-6 p-6"
              >
                <div className="flex flex-col gap-2">
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="card-title text-2xl font-black">{quiz.title}</h2>
                    <span className="badge badge-neutral font-bold">{quiz.questionCount} Qs</span>
                  </div>
                  {quiz.isLocked && (
                    <span className="badge badge-warning badge-sm font-bold">Live game active</span>
                  )}
                </div>

                <div className="flex flex-col gap-2">
                  <ArcadeButton
                    type="button"
                    variant="primary"
                    block
                    disabled={startingId === quiz.id || quiz.questionCount === 0}
                    onClick={() => handleStartGame(quiz.id)}
                  >
                    {startingId === quiz.id ? "Starting…" : "Start Game"}
                  </ArcadeButton>
                  <div className="flex gap-2">
                    <Link
                      href={`/host/quizzes/${quiz.id}/edit`}
                      aria-disabled={quiz.isLocked}
                      tabIndex={quiz.isLocked ? -1 : undefined}
                      className={`btn btn-sm flex-1 border-2 border-base-300 bg-base-100 font-bold ${
                        quiz.isLocked ? "pointer-events-none opacity-50" : ""
                      }`.trim()}
                    >
                      Edit
                    </Link>
                    <button
                      type="button"
                      className="btn btn-sm btn-error btn-outline flex-1"
                      disabled={quiz.isLocked}
                      onClick={() => handleDelete(quiz.id)}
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
