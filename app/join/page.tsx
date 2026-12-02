import Link from "next/link";
import JoinGameFlow from "@/lib/components/JoinGameFlow";

export default function JoinGamePage() {
  return (
    <main className="studio-canvas flex min-h-screen flex-col px-4 py-6 text-slate-900 sm:px-8">
      <header className="mx-auto flex w-full max-w-5xl items-center justify-between gap-4">
        <Link
          href="/"
          className="rounded-full border border-slate-900/10 bg-white/80 px-4 py-2 text-sm font-semibold text-slate-700 backdrop-blur-xs transition hover:bg-white hover:text-slate-950"
        >
          ← Home
        </Link>
        <Link
          href="/host"
          className="rounded-full px-3.5 py-2 text-sm font-semibold text-slate-600 transition hover:bg-slate-900/5 hover:text-slate-900"
        >
          Host a Game →
        </Link>
      </header>

      <div className="mx-auto flex w-full max-w-5xl flex-1 flex-col items-center justify-center gap-7 py-10">
        <div className="animate-studio-enter flex max-w-md flex-col items-center gap-2 text-center">
          <h1 className="text-3xl font-extrabold tracking-tight text-slate-950 sm:text-4xl">
            Join a live session
          </h1>
          <p className="text-base text-slate-600">
            Type the 6-digit code shown on your instructor&apos;s screen.
          </p>
        </div>

        <JoinGameFlow />
      </div>
    </main>
  );
}
