"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useCallback, useEffect, useRef, useState } from "react";
import ArcadeButton from "@/lib/components/ArcadeButton";
import ArcadeCard from "@/lib/components/ArcadeCard";
import ArcadeCritterAvatar from "@/lib/components/ArcadeCritterAvatar";
import ArcadeLobbyBackdrop from "@/lib/components/ArcadeLobbyBackdrop";
import GameSubHeader from "@/lib/components/GameSubHeader";
import { saveStudentSession } from "@/lib/game/studentSession";

const PIN_LENGTH = 6;

function sanitizePinParam(raw: string | null): string {
  return (raw ?? "").replace(/\D/g, "").slice(0, PIN_LENGTH);
}

function JoinGameContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const initialPin = sanitizePinParam(searchParams.get("pin") ?? searchParams.get("code"));

  const [step, setStep] = useState<"pin" | "username">("pin");
  const [digits, setDigits] = useState<string[]>(() =>
    Array.from({ length: PIN_LENGTH }, (_, i) => initialPin[i] ?? "")
  );
  const [username, setUsername] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [shakeCount, setShakeCount] = useState(0);
  const [loading, setLoading] = useState(() => initialPin.length === PIN_LENGTH);

  const cellRefs = useRef<Array<HTMLInputElement | null>>([]);
  const nameInputRef = useRef<HTMLInputElement | null>(null);
  const autoCheckedPinRef = useRef<string | null>(null);

  const pin = digits.join("");
  const trimmedName = username.trim();

  const triggerError = useCallback((message: string) => {
    setError(message);
    setShakeCount((c) => c + 1);
  }, []);

  useEffect(() => {
    if (initialPin.length !== PIN_LENGTH || autoCheckedPinRef.current === initialPin) {
      return;
    }
    let active = true;

    fetch("/api/games/join", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ pin: initialPin }),
    })
      .then(async (res) => {
        const data = await res.json();
        if (!active) return;
        autoCheckedPinRef.current = initialPin;
        if (!res.ok) {
          triggerError(data.error ?? "Game not found.");
          cellRefs.current[PIN_LENGTH - 1]?.focus();
          cellRefs.current[PIN_LENGTH - 1]?.select();
          return;
        }
        setStep("username");
        setTimeout(() => nameInputRef.current?.focus(), 40);
      })
      .catch(() => {
        if (active) {
          autoCheckedPinRef.current = initialPin;
          triggerError("Network error. Please try again.");
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [initialPin, triggerError]);

  const verifyPin = useCallback(
    async (candidatePin: string) => {
      if (candidatePin.length !== PIN_LENGTH) {
        triggerError("The game PIN must be 6 digits.");
        return;
      }
      setError(null);
      setLoading(true);
      try {
        const res = await fetch("/api/games/join", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ pin: candidatePin }),
        });
        const data = await res.json();
        if (!res.ok) {
          triggerError(data.error ?? "Game not found.");
          cellRefs.current[PIN_LENGTH - 1]?.focus();
          cellRefs.current[PIN_LENGTH - 1]?.select();
          return;
        }
        setStep("username");
        setTimeout(() => nameInputRef.current?.focus(), 40);
      } catch {
        triggerError("Network error. Please try again.");
      } finally {
        setLoading(false);
      }
    },
    [triggerError]
  );

  function handleDigitChange(index: number, raw: string) {
    const cleaned = raw.replace(/\D/g, "");
    setError(null);

    if (!cleaned) {
      setDigits((prev) => prev.map((d, i) => (i === index ? "" : d)));
      return;
    }

    const next = [...digits];
    let cursor = index;
    for (const ch of cleaned) {
      if (cursor >= PIN_LENGTH) break;
      next[cursor] = ch;
      cursor += 1;
    }
    setDigits(next);

    if (cursor < PIN_LENGTH) {
      cellRefs.current[cursor]?.focus();
    } else {
      cellRefs.current[PIN_LENGTH - 1]?.blur();
    }

    const assembled = next.join("");
    if (assembled.length === PIN_LENGTH && next.every((d) => d.length === 1)) {
      void verifyPin(assembled);
    }
  }

  function handleDigitKeyDown(index: number, e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === "Backspace") {
      if (digits[index]) {
        e.preventDefault();
        setDigits((prev) => prev.map((d, i) => (i === index ? "" : d)));
        setError(null);
      } else if (index > 0) {
        e.preventDefault();
        setDigits((prev) => prev.map((d, i) => (i === index - 1 ? "" : d)));
        cellRefs.current[index - 1]?.focus();
        setError(null);
      }
    } else if (e.key === "ArrowLeft" && index > 0) {
      e.preventDefault();
      cellRefs.current[index - 1]?.focus();
    } else if (e.key === "ArrowRight" && index < PIN_LENGTH - 1) {
      e.preventDefault();
      cellRefs.current[index + 1]?.focus();
    }
  }

  function handlePinPaste(e: React.ClipboardEvent<HTMLInputElement>) {
    const pasted = e.clipboardData.getData("text").replace(/\D/g, "").slice(0, PIN_LENGTH);
    if (!pasted) return;
    e.preventDefault();
    const next = Array.from({ length: PIN_LENGTH }, (_, i) => pasted[i] ?? "");
    setDigits(next);
    setError(null);
    if (pasted.length === PIN_LENGTH) {
      void verifyPin(pasted);
    } else {
      cellRefs.current[Math.min(pasted.length, PIN_LENGTH - 1)]?.focus();
    }
  }

  async function handleJoin(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (trimmedName.length < 2 || trimmedName.length > 24) {
      triggerError("Username must be between 2 and 24 characters.");
      return;
    }
    setLoading(true);
    try {
      const res = await fetch("/api/games/join", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ pin, username: trimmedName }),
      });
      const data = await res.json();
      if (!res.ok) {
        triggerError(data.error ?? "Could not join game.");
        nameInputRef.current?.focus();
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
      triggerError("Network error. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="relative flex min-h-screen flex-col overflow-hidden bg-base-200 px-4 py-6">
      <ArcadeLobbyBackdrop />

      <div className="relative z-10 flex flex-1 flex-col">
        <GameSubHeader
          backHref="/"
          rightSlot={
            step === "username" ? (
              <button
                type="button"
                className="rounded-box border-2 border-base-300 border-b-4 bg-base-100 px-3 py-1.5 font-mono text-sm font-black tracking-widest transition hover:border-primary"
                onClick={() => {
                  setStep("pin");
                  setError(null);
                  setTimeout(() => cellRefs.current[PIN_LENGTH - 1]?.focus(), 30);
                }}
              >
                PIN: {pin.slice(0, 3)} {pin.slice(3)} ✎
              </button>
            ) : undefined
          }
        />

        <div className="flex flex-1 flex-col items-center justify-center py-8">
          <div className="flex w-full max-w-md flex-col items-center gap-6">
            <div className="text-center">
              <h1 className="text-4xl font-black tracking-tight sm:text-5xl">Join Game</h1>
              <p className="mt-2 text-base font-medium opacity-75">
                {step === "pin"
                  ? "Type the 6-digit PIN on your teacher's screen."
                  : "Pick your nickname to jump into the lobby!"}
              </p>
            </div>

            <div
              key={shakeCount > 0 ? `shake-${shakeCount}` : "card"}
              className={`w-full ${shakeCount > 0 ? "animate-arcade-shake" : ""}`}
            >
              <ArcadeCard
                accentColor={step === "pin" ? "bg-primary" : "bg-secondary"}
                className="w-full"
                bodyClassName="p-6 sm:p-8"
              >
                {step === "pin" ? (
                  <form
                    key="pin-step"
                    onSubmit={(e) => {
                      e.preventDefault();
                      void verifyPin(pin);
                    }}
                    noValidate
                    className="animate-arcade-step-in flex flex-col gap-5"
                  >
                    <fieldset className="fieldset">
                      <label
                        htmlFor="pin-digit-0"
                        className="fieldset-legend text-sm font-extrabold tracking-wider uppercase"
                      >
                        Game PIN
                      </label>
                      <div
                        className="grid grid-cols-[repeat(3,minmax(0,1fr))_auto_repeat(3,minmax(0,1fr))] items-center gap-1.5 sm:gap-2"
                        onPaste={handlePinPaste}
                      >
                        {digits.map((digit, index) => (
                          <div key={index} className="contents">
                            {index === 3 && (
                              <span
                                aria-hidden="true"
                                className="select-none px-0.5 text-center font-mono text-xl font-black opacity-35"
                              >
                                -
                              </span>
                            )}
                            <input
                              id={`pin-digit-${index}`}
                              ref={(el) => {
                                cellRefs.current[index] = el;
                              }}
                              type="text"
                              inputMode="numeric"
                              autoComplete={index === 0 ? "one-time-code" : "off"}
                              aria-label={`PIN digit ${index + 1} of 6`}
                              aria-invalid={Boolean(error)}
                              maxLength={PIN_LENGTH}
                              value={digit}
                              disabled={loading}
                              autoFocus={index === 0}
                              onChange={(e) => handleDigitChange(index, e.target.value)}
                              onKeyDown={(e) => handleDigitKeyDown(index, e)}
                              onFocus={(e) => e.currentTarget.select()}
                              className={`h-14 w-full rounded-box border-2 border-b-4 bg-base-100 text-center font-mono text-2xl font-black transition-all outline-none sm:h-16 sm:text-3xl ${
                                error
                                  ? "border-error focus:border-error"
                                  : digit
                                    ? "border-primary"
                                    : "border-base-300 focus:border-primary"
                              }`}
                            />
                          </div>
                        ))}
                      </div>
                    </fieldset>

                    {error && (
                      <p role="alert" className="text-center font-bold text-error">
                        {error}
                      </p>
                    )}

                    <ArcadeButton
                      type="submit"
                      variant="primary"
                      size="lg"
                      block
                      disabled={loading || pin.length !== PIN_LENGTH}
                    >
                      {loading ? "Checking PIN…" : "Next →"}
                    </ArcadeButton>
                  </form>
                ) : (
                  <form
                    key="name-step"
                    onSubmit={handleJoin}
                    noValidate
                    className="animate-arcade-step-in flex flex-col gap-5"
                  >
                    <div className="flex flex-col items-center gap-2">
                      {initialPin.length === PIN_LENGTH && pin === initialPin && (
                        <span className="badge badge-secondary badge-sm font-extrabold tracking-wider uppercase">
                          PIN Matched ✓
                        </span>
                      )}
                      <ArcadeCritterAvatar
                        name={trimmedName || "Player"}
                        gameCode={pin}
                        sizeClassName="size-20"
                      />
                      <span className="text-sm font-extrabold opacity-70">
                        {trimmedName || "Your avatar"}
                      </span>
                    </div>

                    <fieldset className="fieldset">
                      <label
                        htmlFor="nickname"
                        className="fieldset-legend text-sm font-extrabold tracking-wider uppercase"
                      >
                        Nickname
                      </label>
                      <input
                        id="nickname"
                        ref={nameInputRef}
                        className={`input input-lg h-14 w-full border-2 border-b-4 text-center text-xl font-bold ${
                          error ? "input-error" : "border-base-300 focus:border-primary"
                        }`}
                        placeholder="Your nickname"
                        maxLength={24}
                        value={username}
                        disabled={loading}
                        aria-invalid={Boolean(error)}
                        onChange={(e) => {
                          setUsername(e.target.value);
                          if (error) setError(null);
                        }}
                      />
                    </fieldset>

                    {error && (
                      <p role="alert" className="text-center font-bold text-error">
                        {error}
                      </p>
                    )}

                    <ArcadeButton
                      type="submit"
                      variant="primary"
                      size="lg"
                      block
                      disabled={loading || trimmedName.length < 2}
                    >
                      {loading ? "Joining…" : "Enter Game!"}
                    </ArcadeButton>

                    <button
                      type="button"
                      className="btn btn-ghost btn-sm font-bold"
                      onClick={() => {
                        setStep("pin");
                        setError(null);
                        setTimeout(() => cellRefs.current[PIN_LENGTH - 1]?.focus(), 30);
                      }}
                    >
                      ← Change PIN
                    </button>
                  </form>
                )}
              </ArcadeCard>
            </div>
          </div>
        </div>
      </div>
    </main>
  );
}

export default function JoinGamePage() {
  return (
    <Suspense
      fallback={
        <main className="flex min-h-screen items-center justify-center bg-base-200">
          <span className="loading loading-lg loading-spinner" />
        </main>
      }
    >
      <JoinGameContent />
    </Suspense>
  );
}
