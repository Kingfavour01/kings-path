"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/auth/login", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ email, password }) });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.ok) {
        setError(data?.error?.message ?? "Sign in failed. Please try again.");
        return;
      }
      router.replace("/overview");
      router.refresh();
    } catch {
      setError("Network error. Check your connection and try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex min-h-screen flex-col lg:flex-row">
      <aside className="hidden flex-1 flex-col justify-between border-r border-line bg-black/30 p-10 lg:flex">
        <Link href="/" className="display text-2xl text-ink">
          The King&apos;s <span className="text-ember">Path</span>
        </Link>
        <blockquote className="max-w-md">
          <p className="display text-4xl leading-snug text-ink">&ldquo;Discipline is choosing between what you want now and what you want most.&rdquo;</p>
          <p className="mt-4 text-sm text-faint">Your ledger is waiting exactly as you left it.</p>
        </blockquote>
        <p className="text-xs text-faint">Honest progression · five attributes · Coach-verified XP</p>
      </aside>
      <main className="flex flex-1 items-center justify-center px-5 py-12">
        <form onSubmit={submit} className="panel w-full max-w-md p-7">
          <p className="eyebrow mb-1">Welcome back</p>
          <h1 className="display text-3xl text-ink">Sign in</h1>
          <div className="mt-6 space-y-4">
            <div>
              <label className="label" htmlFor="login-email">Email</label>
              <input id="login-email" type="email" className="input" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" required />
            </div>
            <div>
              <label className="label" htmlFor="login-password">Password</label>
              <input id="login-password" type="password" className="input" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" required />
            </div>
            {error && <p className="rounded-lg border border-danger/40 bg-danger/10 px-3 py-2 text-sm text-[#f0a09b]" role="alert">{error}</p>}
            <button type="submit" className="btn btn-primary w-full !py-3" disabled={busy}>
              {busy ? "Signing in..." : "Sign in"}
            </button>
          </div>
          <p className="mt-5 text-center text-sm text-muted">
            New to the path?{" "}
            <Link href="/register" className="text-ember hover:underline">
              Create an account
            </Link>
          </p>
          <p className="mt-4 text-center text-xs text-faint">
            <Link href="/" className="hover:text-muted">Back to home</Link>
          </p>
        </form>
      </main>
    </div>
  );
}
