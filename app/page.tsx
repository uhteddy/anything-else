import Link from "next/link";
import JoinGameFlow from "@/lib/components/JoinGameFlow";

export default function HomePage() {
  return (
    <main className="studio-canvas flex min-h-screen flex-col px-4 py-6 text-slate-900 sm:px-8">
      <header className="mx-auto flex w-full max-w-5xl items-center justify-between gap-4">
        <Link href="/" className="flex items-center gap-2.5 font-extrabold tracking-tight">
          <span className="inline-flex size-8 items-center justify-center rounded-xl bg-slate-900 font-mono text-sm font-bold text-amber-300 shadow-xs">
            ?!
          </span>
          <span className="text-lg tracking-tight">Anything Else</span>
        </Link>

        <nav className="flex items-center gap-2 sm:gap-3">
          <Link
            href="/project"
            className="rounded-full px-3.5 py-2 text-sm font-semibold text-slate-600 transition hover:bg-slate-900/5 hover:text-slate-900"
          >
            Project
          </Link>
          <Link
            href="/host"
            className="rounded-full border border-slate-900/15 bg-white/85 px-4 py-2 text-sm font-bold text-slate-900 shadow-xs backdrop-blur-xs transition hover:-translate-y-0.5 hover:border-slate-900/30 hover:bg-white"
          >
            Host a Game →
          </Link>
        </nav>
      </header>

      <div className="mx-auto flex w-full max-w-5xl flex-1 flex-col items-center justify-center gap-8 py-10">
        <div className="animate-studio-enter flex max-w-xl flex-col items-center gap-3 text-center">
          <span className="inline-flex items-center gap-2 rounded-full border border-slate-900/10 bg-white/75 px-3.5 py-1 text-xs font-semibold tracking-wide text-slate-600 backdrop-blur-xs">
            <span className="size-1.5 rounded-full bg-emerald-500" />
            Live Classroom Review · Open Response
          </span>
          <h1 className="text-4xl font-extrabold tracking-tight text-slate-950 sm:text-5xl">
            Think together. Answer live.
          </h1>
          <p className="max-w-md text-base leading-relaxed text-slate-600">
            Jump straight into your class session with the 6-digit PIN — no student account needed.
          </p>
        </div>

        <JoinGameFlow />

        <div className="animate-studio-enter-delay flex flex-wrap items-center justify-center gap-x-6 gap-y-2 text-xs font-medium text-slate-500">
          <span>1. Join with 6-digit PIN</span>
          <span aria-hidden="true" className="text-slate-300">·</span>
          <span>2. Team up by color</span>
          <span aria-hidden="true" className="text-slate-300">·</span>
          <span>3. Instant AI partial-credit scoring</span>
        </div>
      </div>
    </main>
  );
}
