"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { useApp } from "@/components/app-context";
import { PageHeader } from "@/components/ui";

export default function SettingsPage() {
  const { view, act, busy, notify, logout } = useApp();
  const router = useRouter();
  const [displayName, setDisplayName] = useState("");
  const [timezone, setTimezone] = useState("UTC");
  // Kept as a string while typing so clearing the field never snaps it to 0; parsed on save.
  const [weeklyXpTarget, setWeeklyXpTarget] = useState("300");
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [animationIntensity, setAnimationIntensity] = useState("subtle");
  const [saving, setSaving] = useState(false);
  const [del, setDel] = useState({ email: "", password: "", confirm: "" });
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    if (!view) return;
    setDisplayName(view.profile.displayName);
    setTimezone(view.profile.timezone);
    setWeeklyXpTarget(String(view.profile.weeklyXpTarget));
    setSoundEnabled(view.profile.soundEnabled);
    setAnimationIntensity(view.profile.animationIntensity);
  }, [view]);

  if (!view) return null;
  const { profile, plan, titles } = view;

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    const res = await act("/api/profile", { displayName, timezone, weeklyXpTarget: Number(weeklyXpTarget || 0), soundEnabled, animationIntensity });
    setSaving(false);
    if (res.ok) notify("Settings saved.", "ok");
  }

  function detectTimezone() {
    try {
      const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
      setTimezone(tz);
      notify(`Detected ${tz}. Press Save to apply.`, "info");
    } catch {
      notify("Could not detect your timezone automatically.", "warn");
    }
  }

  async function deleteAccount(e: React.FormEvent) {
    e.preventDefault();
    if (deleting) return;
    setDeleting(true);
    const res = await act("/api/account/delete", del);
    setDeleting(false);
    if (res.ok) {
      notify("Your account and all its records were deleted.", "info");
      router.replace("/");
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader eyebrow="Your rules of engagement" title="Settings" sub="Timezone drives daily and weekly resets, so keep it honest. Sound and motion are yours to tune. Your data can leave with you at any time, and the account can be removed completely." />

      <div className="grid gap-5 lg:grid-cols-2">
        <section className="panel p-5">
          <p className="eyebrow mb-1">Profile &amp; preferences</p>
          <h2 className="display text-2xl text-ink">The basics</h2>
          <form className="mt-4 space-y-3" onSubmit={save}>
            <div>
              <label className="label" htmlFor="st-name">Display name</label>
              <input id="st-name" className="input" value={displayName} onChange={(e) => setDisplayName(e.target.value)} maxLength={40} required />
            </div>
            <div>
              <label className="label" htmlFor="st-tz">Timezone (IANA name)</label>
              <div className="flex gap-2">
                <input id="st-tz" className="input flex-1" value={timezone} onChange={(e) => setTimezone(e.target.value)} placeholder="Africa/Lagos" />
                <button type="button" className="btn btn-sm" onClick={detectTimezone}>
                  Detect
                </button>
              </div>
              <p className="mt-1 text-xs text-faint">Daily and weekly quest resets and the daily omen use this timezone. It can be changed once every 7 days.</p>
            </div>
            <div>
              <label className="label" htmlFor="st-target">Weekly XP target (50 to 5000)</label>
              <input id="st-target" type="number" min={50} max={5000} step={10} inputMode="numeric" required className="input" value={weeklyXpTarget} onChange={(e) => setWeeklyXpTarget(e.target.value)} />
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="label" htmlFor="st-anim">Animation intensity</label>
                <select id="st-anim" className="input" value={animationIntensity} onChange={(e) => setAnimationIntensity(e.target.value)}>
                  <option value="off">Off</option>
                  <option value="subtle">Subtle</option>
                  <option value="full">Full</option>
                </select>
              </div>
              <div>
                <span className="label">Sound design</span>
                <button type="button" role="switch" aria-checked={soundEnabled} onClick={() => setSoundEnabled((s) => !s)} className={`btn w-full justify-between ${soundEnabled ? "border-ember/50 text-ember" : ""}`}>
                  <span>{soundEnabled ? "Sound on" : "Sound off"}</span>
                  <span className={`inline-block h-4 w-8 rounded-full p-0.5 transition ${soundEnabled ? "bg-ember/40" : "bg-line"}`}>
                    <span className={`block h-3 w-3 rounded-full bg-ink transition ${soundEnabled ? "translate-x-4" : ""}`} />
                  </span>
                </button>
              </div>
            </div>
            <button type="submit" className="btn btn-primary" disabled={busy || saving}>
              {saving ? "Saving…" : "Save settings"}
            </button>
          </form>
        </section>

        <div className="space-y-5">
          <section className="panel p-5">
            <p className="eyebrow mb-1">Titles</p>
            <h2 className="display text-2xl text-ink">What you wear</h2>
            {titles.length === 0 ? (
              <p className="mt-2 text-sm leading-relaxed text-muted">No titles earned yet. Unlock achievements that carry a title, then equip one from the Achievements page or here.</p>
            ) : (
              <div className="mt-3 space-y-3">
                <p className="text-sm text-muted">Equipped: <span className="font-semibold text-gold">{profile.equippedTitle ?? "none"}</span></p>
                <div className="flex flex-wrap gap-2">
                  <button type="button" className={`chip !py-1.5 ${!profile.equippedTitle ? "chip-ember" : ""}`} onClick={() => void act("/api/profile", { equippedTitle: null })} disabled={busy}>
                    None
                  </button>
                  {titles.map((t) => (
                    <button key={t.code} type="button" className={`chip !py-1.5 ${profile.equippedTitle === t.title ? "chip-gold" : ""}`} onClick={() => void act("/api/profile", { equippedTitle: t.title })} disabled={busy}>
                      {t.title}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </section>

          <section className="panel p-5">
            <p className="eyebrow mb-1">Plan</p>
            <h2 className="display text-2xl text-ink">Subscription</h2>
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <span className="chip chip-gold">{plan.hasPro ? "Pro" : "Free plan"}</span>
              <span className="text-xs text-faint">{plan.paidEnabled ? "Paid subscriptions are enabled on this deployment." : "Paid subscriptions are switched off. No payment method is collected and nothing is charged."}</span>
            </div>
            <p className="mt-3 text-sm leading-relaxed text-muted">The entitlement structure is built in: plans, a pro flag and paid feature switches are ready, but they stay dormant until Stripe keys and pricing approval are provided. Every core feature, including the Coach and all 73 achievements, works on the free plan today.</p>
          </section>

          <section className="panel p-5">
            <p className="eyebrow mb-1">Your data</p>
            <h2 className="display text-2xl text-ink">Export</h2>
            <p className="mt-2 text-sm leading-relaxed text-muted">Download your profile, folded state and every raw ledger event as one JSON file. Keep it anywhere you like.</p>
            <div className="mt-3 flex flex-wrap gap-2">
              <a href="/api/account/export" className="btn btn-primary btn-sm" download>
                Export my data (JSON)
              </a>
              <Link href="/privacy" className="btn btn-sm">
                Privacy policy
              </Link>
              <Link href="/terms" className="btn btn-sm">
                Terms
              </Link>
            </div>
          </section>
        </div>
      </div>

      <section className="rounded-2xl border border-danger/35 bg-danger/[0.04] p-5">
        <p className="eyebrow mb-1 !text-[#f0a09b]">Account deletion</p>
        <h2 className="display text-2xl text-ink">Burn the ledger</h2>
        <p className="mt-2 max-w-3xl text-sm leading-relaxed text-muted">
          This permanently deletes your login record and every event in your account: profile, quests, ledger entries, activity reviews, research, achievements and Coach history. It cannot be undone. Export first if you want a copy.
        </p>
        <form className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4 lg:items-end" onSubmit={deleteAccount}>
          <div>
            <label className="label" htmlFor="del-email">Account email</label>
            <input id="del-email" type="email" className="input" value={del.email} onChange={(e) => setDel({ ...del, email: e.target.value })} autoComplete="email" required />
          </div>
          <div>
            <label className="label" htmlFor="del-pw">Password</label>
            <input id="del-pw" type="password" className="input" value={del.password} onChange={(e) => setDel({ ...del, password: e.target.value })} autoComplete="current-password" required />
          </div>
          <div>
            <label className="label" htmlFor="del-confirm">Type DELETE to confirm</label>
            <input id="del-confirm" className="input" value={del.confirm} onChange={(e) => setDel({ ...del, confirm: e.target.value })} placeholder="DELETE" required />
          </div>
          <button type="submit" className="btn btn-danger" disabled={deleting || busy || del.confirm.trim().toUpperCase() !== "DELETE"}>
            {deleting ? "Deleting…" : "Delete account permanently"}
          </button>
        </form>
      </section>

      <div className="flex justify-center lg:hidden">
        <button type="button" className="btn btn-ghost" onClick={() => void logout()}>
          Sign out
        </button>
      </div>
    </div>
  );
}
