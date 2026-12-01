"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import ArcadeButton from "@/lib/components/ArcadeButton";
import ArcadeCard from "@/lib/components/ArcadeCard";
import GameSubHeader from "@/lib/components/GameSubHeader";
import { saveStudentSession } from "@/lib/game/studentSession";

export default function JoinGamePage() {
  const router = useRouter();
  const [step, setStep] = useState<"pin" | "username">("pin");
  const [pin, setPin] = useState("");
  const [username, setUsername] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleCheckPin(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (pin.length !== 6) {
      setError("The game PIN must be 6 digits.");
      return;
    }
    setLoading(true);
    try {
      const res = await fetch("/api/games/join", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ pin }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "Game not found.");
        return;
      }
      setStep("username");
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  async function handleJoin(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const clean = username.trim();
    if (clean.length < 2 || clean.length > 24) {
      setError("Username must be between 2 and 24 characters.");
      return;
    }
    setLoading(true);
    try {
      const res = await fetch("/api/games/join", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ pin, username: clean }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "Could not join game.");
        return;
      }
      saveStudentSession({
        gameId: data.gameId,
        playerId: data.playerId,
        pin: data.pin,
        username: data.username,
        token: data.token,
      });
      router.push(`/join/${data.gameId}`);
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="flex min-h-screen flex-col bg-base-200 px-4 py-6">
      <GameSubHeader backHref="/" />

      <div className="flex flex-1 flex-col items-center justify-center py-8">
        <div className="flex w-full max-w-md flex-col items-center gap-6">
          <div className="text-center">
            <h1 className="text-4xl font-black tracking-tight sm:text-5xl">Join Game</h1>
            <p className="mt-2 text-base font-medium opacity-75">
              {step === "pin"
                ? "Enter the 6-digit PIN on your teacher's screen."
                : `Game PIN ${pin.slice(0, 3)} ${pin.slice(3)} found! Pick your nickname.`}
            </p>
          </div>

          <ArcadeCard className="w-full" bodyClassName="p-6 sm:p-8">
            {step === "pin" ? (
              <form onSubmit={handleCheckPin} noValidate className="flex flex-col gap-5">
                <fieldset className="fieldset">
                  <label
                    htmlFor="pin"
                    className="fieldset-legend text-sm font-extrabold tracking-wider uppercase"
                  >
                    Game PIN
                  </label>
                  <input
                    id="pin"
                    className="input input-lg h-16 w-full border-2 border-base-300 text-center font-mono text-3xl font-black tracking-[0.35em] focus:border-primary"
                    inputMode="numeric"
                    autoComplete="off"
                    placeholder="000000"
                    maxLength={6}
                    value={pin}
                    onChange={(e) => setPin(e.target.value.replace(/\D/g, ""))}
                  />
                </fieldset>
                {error && <p className="font-semibold text-error">{error}</p>}
                <ArcadeButton type="submit" variant="primary" size="lg" block disabled={loading}>
                  {loading ? "Checking…" : "Next →"}
                </ArcadeButton>
              </form>
            ) : (
              <form onSubmit={handleJoin} noValidate className="flex flex-col gap-5">
                <fieldset className="fieldset">
                  <label
                    htmlFor="nickname"
                    className="fieldset-legend text-sm font-extrabold tracking-wider uppercase"
                  >
                    Nickname
                  </label>
                  <input
                    id="nickname"
                    className="input input-lg h-14 w-full border-2 border-base-300 text-center text-xl font-bold focus:border-primary"
                    placeholder="Your nickname"
                    maxLength={24}
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                  />
                </fieldset>
                {error && <p className="font-semibold text-error">{error}</p>}
                <ArcadeButton type="submit" variant="primary" size="lg" block disabled={loading}>
                  {loading ? "Joining…" : "Enter Game!"}
                </ArcadeButton>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={() => {
                    setStep("pin");
                    setError(null);
                  }}
                >
                  ← Change PIN
                </button>
              </form>
            )}
          </ArcadeCard>
        </div>
      </div>
    </main>
  );
}
