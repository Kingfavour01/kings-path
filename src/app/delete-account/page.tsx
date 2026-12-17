"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";

export default function DeleteAccountPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [state, setState] = useState<{ busy: boolean; message: string | null; done: boolean; error: boolean }>({ busy: false, message: null, done: false, error: false });

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (state.busy) return;
    setState({ busy: true, message: null, done: false, error: false });
    try {
      const res = await fetch("/api/account/delete", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ email, password, confirm }) });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.ok) {
        const msg = res.status === 401 && data?.error?.code === "UNAUTHORIZED" ? "Sign in first, then return to this page to confirm deletion." : (data?.error?.message ?? "Deletion failed. Check your details and try again.");
        setState({ busy: false, message: msg, done: false, error: true });
        return;
      }
      setState({ busy: false, message: "Your account and every stored record were deleted.", done: true, error: false });
      router.refresh();
    } catch {
      setState({ busy: false, message: "Network error. Nothing was deleted. Try again when you are connected.", done: false, error: true });
    }
  }

  return (
    <div className="min-h-screen">
      <header className="border-b border-line bg-black/30">
        <div className="mx-auto flex max-w-3xl items-center justify-between px-5 py-5 sm:px-8">
          <Link href="/" className="display text-xl text-ink">
            The King&apos;s <span className="text-ember">Path</span>
          </Link>
          <Link href="/login" className="text-xs text-muted hover:text-ink">
            Sign in
          </Link>
        </div>
      </header>
      <main className="mx-auto max-w-xl px-5 py-10 sm:px-8">
        <p className="eyebrow mb-1 text-[#f0a09b]">Account deletion</p>
        <h1 className="display text-4xl text-ink">Delete your account</h1>
        <p className="mt-3 text-sm leading-relaxed text-muted">
          This permanently removes your login record and every event stored for your account: profile, quests, XP ledger, activity logs, research, achievements, journal notes and Coach chat. It cannot be undone. Export your data from Settings first if you want a copy.
        </p>

        {state.done ? (
          <div className="panel mt-6 border-ok/40 p-5">
            <p className="text-sm text-[#c7ecc7]">{state.message}</p>
            <Link href="/" className="btn btn-primary btn-sm mt-4">
              Return to home
            </Link>
          </div>
        ) : (
          <form onSubmit={submit} className="panel mt-6 space-y-4 p-5">
            <div>
              <label className="label" htmlFor="pub-email">Account email</label>
              <input id="pub-email" type="email" className="input" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" required />
            </div>
            <div>
              <label className="label" htmlFor="pub-pw">Password</label>
              <input id="pub-pw" type="password" className="input" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" required />
            </div>
            <div>
              <label className="label" htmlFor="pub-confirm">Type DELETE to confirm</label>
              <input id="pub-confirm" className="input" value={confirm} onChange={(e) => setConfirm(e.target.value)} placeholder="DELETE" required />
            </div>
            {state.message && !state.done && (
              <p className="rounded-lg border border-danger/40 bg-danger/10 px-3 py-2 text-sm text-[#f0a09b]" role="alert">
                {state.message}
              </p>
            )}
            <button type="submit" className="btn btn-danger w-full" disabled={state.busy || confirm.trim().toUpperCase() !== "DELETE"}>
              {state.busy ? "Deleting..." : "Delete account permanently"}
            </button>
            <p className="text-[11px] leading-relaxed text-faint">You must be signed in on this browser for deletion to run. If you are not signed in, sign in first and return here.</p>
          </form>
        )}
      </main>
    </div>
  );
}
