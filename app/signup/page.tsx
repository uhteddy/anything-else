"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { signUp } from "@/lib/auth";
import ArcadeButton from "@/lib/components/ArcadeButton";
import ArcadeCard from "@/lib/components/ArcadeCard";
import GameSubHeader from "@/lib/components/GameSubHeader";

export default function SignUpPage() {
  const router = useRouter();
  const [displayName, setDisplayName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const { error: authErr } = await signUp(email.trim(), password, displayName.trim() || undefined);
      if (authErr) {
        setError(authErr.message);
        return;
      }
      router.push("/host");
      router.refresh();
    } catch {
      setError("Failed to create account. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="flex min-h-screen flex-col bg-base-200 px-4 py-6">
      <GameSubHeader backHref="/" />
      <div className="flex flex-1 items-center justify-center py-8">
        <ArcadeCard accentColor="bg-secondary" className="w-full max-w-md" bodyClassName="gap-5 p-6 sm:p-8">
          <div className="text-center">
            <h1 className="text-3xl font-black">Create Instructor Account</h1>
            <p className="mt-1 text-sm font-medium opacity-75">Students never need an account — only instructors.</p>
          </div>

          <form onSubmit={handleSubmit} className="flex flex-col gap-4">
            <label className="fieldset">
              <span className="fieldset-legend text-xs font-extrabold uppercase">Display Name</span>
              <input
                type="text"
                className="input input-lg w-full border-2 border-base-300"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder="Prof. Ada Lovelace"
              />
            </label>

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
              <span className="fieldset-legend text-xs font-extrabold uppercase">Password (min 6 chars)</span>
              <input
                type="password"
                required
                minLength={6}
                className="input input-lg w-full border-2 border-base-300"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
              />
            </label>

            {error && <p className="rounded-box bg-error/15 px-3 py-2 text-sm font-bold text-error">{error}</p>}

            <ArcadeButton type="submit" variant="secondary" size="lg" block disabled={loading}>
              {loading ? "Creating account…" : "Sign Up"}
            </ArcadeButton>
          </form>

          <p className="text-center text-sm font-medium opacity-80">
            Already have an account?{" "}
            <Link href="/login" className="link link-primary font-bold">
              Log in
            </Link>
          </p>
        </ArcadeCard>
      </div>
    </main>
  );
}
