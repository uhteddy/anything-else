"use client";

import { useRouter } from "next/navigation";
import { useCallback, useRef, useState } from "react";
import ArcadeCritterAvatar from "@/lib/components/ArcadeCritterAvatar";
import { saveStudentSession } from "@/lib/game/studentSession";

const PIN_LENGTH = 6;

export default function JoinGameFlow() {
  const router = useRouter();
  const [step, setStep] = useState<"pin" | "username">("pin");
  const [digits, setDigits] = useState<string[]>(Array(PIN_LENGTH).fill(""));
  const [username, setUsername] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [shakeCount, setShakeCount] = useState(0);
  const [loading, setLoading] = useState(false);

  const cellRefs = useRef<Array<HTMLInputElement | null>>([]);
  const nameInputRef = useRef<HTMLInputElement | null>(null);

  const pin = digits.join("");

  const triggerError = useCallback((message: string) => {
    setError(message);
    setShakeCount((c) => c + 1);
  }, []);

  const verifyPin = useCallback(
    async (candidatePin: string) => {
      if (candidatePin.length !== PIN_LENGTH) {
        triggerError("Enter all 6 digits from your instructor's screen.");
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
          triggerError(data.error ?? "No active game found for that PIN.");
          cellRefs.current[PIN_LENGTH - 1]?.focus();
          cellRefs.current[PIN_LENGTH - 1]?.select();
          return;
        }
        setStep("username");
        setTimeout(() => nameInputRef.current?.focus(), 60);
      } catch {
        triggerError("Connection hiccup — please try again.");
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

    // Support pasting or fast autofill into any cell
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
    const clean = username.trim();
    if (clean.length < 2 || clean.length > 24) {
      triggerError("Pick a nickname between 2 and 24 characters.");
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
      triggerError("Connection hiccup — please try again.");
    } finally {
      setLoading(false);
    }
  }

  const trimmedName = username.trim();

  return (
    <div
      key={shakeCount > 0 ? `card-${shakeCount}` : "card"}
      className={`w-full max-w-md rounded-3xl border border-slate-900/10 bg-white/90 p-6 shadow-[0_24px_60px_-24px_rgba(15,23,42,0.22)] backdrop-blur-md sm:p-8 ${
        shakeCount > 0 ? "animate-pin-shake" : "animate-studio-enter-delay"
      }`}
    >
      {/* Step indicator */}
      <div className="mb-6 flex items-center justify-between text-xs font-semibold tracking-wider text-slate-500 uppercase">
        <div className="flex items-center gap-2">
          <span
            className={`inline-flex size-5 items-center justify-center rounded-full text-[11px] font-bold transition-colors ${
              step === "pin"
                ? "bg-slate-900 text-white"
                : "bg-emerald-500 text-white"
            }`}
          >
            {step === "pin" ? "1" : "✓"}
          </span>
          <span className={step === "pin" ? "text-slate-900" : "text-emerald-700"}>
            Game PIN
          </span>
          <span className="text-slate-300">/</span>
          <span
            className={`inline-flex size-5 items-center justify-center rounded-full text-[11px] font-bold transition-colors ${
              step === "username"
                ? "bg-slate-900 text-white"
                : "bg-slate-200 text-slate-500"
            }`}
          >
            2
          </span>
          <span className={step === "username" ? "text-slate-900" : "text-slate-400"}>
            Nickname
          </span>
        </div>

        {step === "username" && (
          <button
            type="button"
            className="cursor-pointer rounded-full bg-slate-100 px-2.5 py-1 font-mono text-[11px] font-semibold tracking-widest text-slate-700 transition hover:bg-slate-200"
            onClick={() => {
              setStep("pin");
              setError(null);
              setTimeout(() => cellRefs.current[PIN_LENGTH - 1]?.focus(), 30);
            }}
          >
            {pin.slice(0, 3)}·{pin.slice(3)} ✎
          </button>
        )}
      </div>

      {step === "pin" ? (
        <form
          key="step-pin"
          onSubmit={(e) => {
            e.preventDefault();
            void verifyPin(pin);
          }}
          noValidate
          className="animate-studio-enter flex flex-col gap-5"
        >
          <div className="flex flex-col gap-1">
            <label
              htmlFor="pin-digit-0"
              className="text-base font-bold tracking-tight text-slate-900"
            >
              Enter 6-digit classroom PIN
            </label>
            <p className="text-sm text-slate-500">
              Advances automatically as soon as the last digit lands.
            </p>
          </div>

          <div
            className="grid grid-cols-[repeat(3,minmax(0,1fr))_auto_repeat(3,minmax(0,1fr))] items-center gap-1.5 sm:gap-2"
            onPaste={handlePinPaste}
          >
            {digits.map((digit, index) => (
              <div key={index} className="contents">
                {index === 3 && (
                  <span
                    aria-hidden="true"
                    className="select-none px-0.5 text-center font-mono text-lg font-semibold text-slate-300"
                  >
                    –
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
                  className={`h-14 w-full rounded-2xl border-2 bg-slate-50/80 text-center font-mono text-2xl font-bold text-slate-900 transition-all outline-none sm:h-16 sm:text-3xl ${
                    digit ? "animate-pin-pop border-slate-900 bg-white shadow-xs" : "border-slate-200"
                  } ${
                    error
                      ? "border-rose-400 bg-rose-50/50 focus:border-rose-500 focus:ring-4 focus:ring-rose-500/15"
                      : "focus:border-slate-900 focus:bg-white focus:ring-4 focus:ring-slate-900/10"
                  }`}
                />
              </div>
            ))}
          </div>

          {error && (
            <p
              role="alert"
              className="rounded-xl bg-rose-50 px-3.5 py-2.5 text-sm font-semibold text-rose-600"
            >
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={loading || pin.length !== PIN_LENGTH}
            className="flex h-13 w-full cursor-pointer items-center justify-center gap-2 rounded-2xl bg-slate-900 px-5 text-base font-bold text-white shadow-sm transition-all hover:bg-slate-800 active:scale-[0.99] disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-400"
          >
            {loading ? (
              <>
                <span className="loading loading-xs loading-spinner" />
                <span>Finding lobby…</span>
              </>
            ) : (
              <span>Continue →</span>
            )}
          </button>
        </form>
      ) : (
        <form
          key="step-username"
          onSubmit={handleJoin}
          noValidate
          className="animate-studio-enter flex flex-col gap-5"
        >
          <div className="flex items-center gap-4 rounded-2xl border border-slate-900/8 bg-slate-50/80 p-3.5">
            <ArcadeCritterAvatar
              name={trimmedName || "Player"}
              gameCode={pin}
              sizeClassName="size-14 shrink-0"
              className="border border-slate-900/10 shadow-xs"
            />
            <div className="min-w-0 flex-1">
              <p className="text-xs font-semibold tracking-wider text-emerald-700 uppercase">
                Lobby Ready
              </p>
              <p className="truncate text-lg font-bold text-slate-900">
                {trimmedName || "Your nickname"}
              </p>
            </div>
          </div>

          <div className="flex flex-col gap-1.5">
            <div className="flex items-center justify-between">
              <label
                htmlFor="nickname"
                className="text-sm font-bold text-slate-900"
              >
                Choose a classroom nickname
              </label>
              <span className="font-mono text-xs text-slate-400">
                {trimmedName.length}/24
              </span>
            </div>
            <input
              id="nickname"
              ref={nameInputRef}
              type="text"
              autoComplete="nickname"
              placeholder="e.g. Ada, Nova, ByteRider"
              maxLength={24}
              value={username}
              disabled={loading}
              aria-invalid={Boolean(error)}
              onChange={(e) => {
                setUsername(e.target.value);
                if (error) setError(null);
              }}
              className={`h-13 w-full rounded-2xl border-2 bg-slate-50/80 px-4 text-lg font-semibold text-slate-900 transition-all outline-none placeholder:font-normal placeholder:text-slate-400 ${
                error
                  ? "border-rose-400 bg-rose-50/50 focus:border-rose-500 focus:ring-4 focus:ring-rose-500/15"
                  : "border-slate-200 focus:border-slate-900 focus:bg-white focus:ring-4 focus:ring-slate-900/10"
              }`}
            />
          </div>

          {error && (
            <p
              role="alert"
              className="rounded-xl bg-rose-50 px-3.5 py-2.5 text-sm font-semibold text-rose-600"
            >
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={loading || trimmedName.length < 2}
            className="flex h-13 w-full cursor-pointer items-center justify-center gap-2 rounded-2xl bg-slate-900 px-5 text-base font-bold text-white shadow-sm transition-all hover:bg-slate-800 active:scale-[0.99] disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-400"
          >
            {loading ? (
              <>
                <span className="loading loading-xs loading-spinner" />
                <span>Entering lobby…</span>
              </>
            ) : (
              <span>Enter Lobby →</span>
            )}
          </button>
        </form>
      )}
    </div>
  );
}
