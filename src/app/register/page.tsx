"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

export default function RegisterPage() {
  const router = useRouter();
  const [displayName, setDisplayName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [timezone, setTimezone] = useState("UTC");
  const [notice, setNotice] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    try {
      const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
      if (tz) setTimezone(tz);
    } catch {
      // keep UTC
    }
  }, []);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/auth/register", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ displayName, email, password, timezone }) });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.ok) {
        setError(data?.error?.message ?? "Could not create the account. Please try again.");
        return;
      }
      if (data.created === false) {
        setNotice(true);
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
          <p className="eyebrow mb-3 text-ember">Romans 12:2</p>
          <p className="display text-4xl leading-snug text-ink">&ldquo;Be transformed by the renewing of your mind.&rdquo;</p>
          <p className="mt-4 text-sm leading-relaxed text-muted">You will start at Level 1 with 0 XP and five starter quests waiting for your yes. Nothing is gifted, and nothing real is withheld.</p>
        </blockquote>
        <p className="text-xs text-faint">Free plan · no card · export or delete any time</p>
      </aside>
      <main className="flex flex-1 items-center justify-center px-5 py-12">
        <form onSubmit={submit} className="panel w-full max-w-md p-7">
          <p className="eyebrow mb-1">Level 1 · 0 XP</p>
          <h1 className="display text-3xl text-ink">Begin the path</h1>
          <div className="mt-6 space-y-4">
            <div>
              <label className="label" htmlFor="reg-name">What should the Coach call you?</label>
              <input id="reg-name" className="input" value={displayName} onChange={(e) => setDisplayName(e.target.value)} maxLength={40} autoComplete="given-name" required />
            </div>
            <div>
              <label className="label" htmlFor="reg-email">Email</label>
              <input id="reg-email" type="email" className="input" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" required />
            </div>
            <div>
              <label className="label" htmlFor="reg-password">Password (8+ characters, a letter and a number)</label>
              <input id="reg-password" type="password" className="input" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="new-password" minLength={8} required />
            </div>
            <div>
              <label className="label" htmlFor="reg-tz">Timezone</label>
              <input id="reg-tz" className="input" value={timezone} onChange={(e) => setTimezone(e.target.value)} required />
              <p className="mt-1 text-[11px] text-faint">Detected automatically. It sets when your local day and week roll over.</p>
            </div>
            {notice && (
              <p className="rounded-lg border border-line bg-black/30 px-3 py-2 text-sm text-muted" role="status">
                If that email is available, your account is ready. If you already have one, sign in with your existing password.
              </p>
            )}
            {error && <p className="rounded-lg border border-danger/40 bg-danger/10 px-3 py-2 text-sm text-[#f0a09b]" role="alert">{error}</p>}
            <button type="submit" className="btn btn-primary w-full !py-3" disabled={busy}>
              {busy ? "Opening the ledger..." : "Create account"}
            </button>
          </div>
          <p className="mt-5 text-center text-sm text-muted">
            Already walking?{" "}
            <Link href="/login" className="text-ember hover:underline">
              Sign in
            </Link>
          </p>
          <p className="mt-4 text-center text-xs leading-relaxed text-faint">
            By creating an account you agree to the{" "}
            <Link href="/terms" className="underline hover:text-muted">Terms</Link> and{" "}
            <Link href="/privacy" className="underline hover:text-muted">Privacy Policy</Link>.
          </p>
        </form>
      </main>
    </div>
  );
}
