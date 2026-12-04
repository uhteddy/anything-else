"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import { signIn } from "@/lib/auth";
import ArcadeButton from "@/lib/components/ArcadeButton";
import ArcadeCard from "@/lib/components/ArcadeCard";
import GameSubHeader from "@/lib/components/GameSubHeader";

function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const next = searchParams.get("next") || "/host";
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const { error: authErr } = await signIn(email.trim(), password);
      if (authErr) {
        setError(authErr.message);
        return;
      }
      const safeNext = next.startsWith("/") && !next.startsWith("//") ? next : "/host";
      router.push(safeNext);
      router.refresh();
    } catch {
      setError("Failed to sign in. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <ArcadeCard accentColor="bg-primary" className="w-full max-w-md" bodyClassName="gap-5 p-6 sm:p-8">
      <div className="text-center">
        <h1 className="text-3xl font-black">Instructor Login</h1>
        <p className="mt-1 text-sm font-medium opacity-75">Sign in to manage question sets and host live games.</p>
      </div>

      <form onSubmit={handleSubmit} className="flex flex-col gap-4">
        <label className="fieldset">
          <span className="fieldset-legend text-xs font-extrabold uppercase">Email</span>
          <input
            type="email"
            required
            className="input input-lg w-full border-2 border-base-300"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@school.edu"
          />
        </label>

        <label className="fieldset">
          <span className="fieldset-legend text-xs font-extrabold uppercase">Password</span>
          <input
            type="password"
            required
            className="input input-lg w-full border-2 border-base-300"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="••••••••"
          />
        </label>

        {error && <p className="rounded-box bg-error/15 px-3 py-2 text-sm font-bold text-error">{error}</p>}

        <ArcadeButton type="submit" variant="primary" size="lg" block disabled={loading}>
          {loading ? "Signing in…" : "Log In"}
        </ArcadeButton>
      </form>

      <p className="text-center text-sm font-medium opacity-80">
        Need an instructor account?{" "}
        <Link href="/signup" className="link link-primary font-bold">
          Sign up
        </Link>
      </p>
    </ArcadeCard>
  );
}

export default function LoginPage() {
  return (
    <main className="flex min-h-screen flex-col bg-base-200 px-4 py-6">
      <GameSubHeader backHref="/" />
      <div className="flex flex-1 items-center justify-center py-8">
        <Suspense fallback={<span className="loading loading-lg loading-spinner" />}>
          <LoginForm />
        </Suspense>
      </div>
    </main>
  );
}
