"use client";

import { useState } from "react";
import { useApp } from "@/components/app-context";
import { AttrChip, Empty, PageHeader, VerdictChip, fmtDate } from "@/components/ui";
import type { Activity } from "@/lib/types";

const CATEGORIES: { value: string; label: string; hint: string }[] = [
  { value: "training", label: "Training", hint: "Workout, sport or physical practice" },
  { value: "study", label: "Study", hint: "Reading, revision or a course" },
  { value: "work", label: "Craft work", hint: "Building, practising or shipping something real" },
  { value: "social", label: "Social courage", hint: "Reaching out, speaking up, showing up" },
  { value: "character", label: "Character", hint: "Honesty, service, keeping your word" },
  { value: "rest", label: "Rest", hint: "Logged with 0 XP and no penalty" },
  { value: "setback", label: "Setback", hint: "A hard day, recorded without shame or XP loss" },
];

export default function ActivityPage() {
  const { view, act, busy, notify, chime } = useApp();
  // Minutes stay a string while typing so clearing the field never snaps it to 0; the number is parsed on submit.
  const [form, setForm] = useState({ description: "", category: "training", durationMinutes: "30", effort: 3 });
  const [last, setLast] = useState<Activity | null>(null);
  const [pending, setPending] = useState(false);
  if (!view) return null;
  const { profile } = view;

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (pending) return;
    setPending(true);
    const res = await act("/api/activity", { ...form, durationMinutes: Number(form.durationMinutes || 0) });
    setPending(false);
    if (res.ok && res.result?.activity) {
      const a = res.result.activity as Activity;
      setLast(a);
      if (a.xpAwarded > 0) {
        notify(`Coach verdict: ${a.verdict} · +${a.xpAwarded} XP`, "ok");
        chime("xp");
        setForm({ description: "", category: form.category, durationMinutes: "30", effort: 3 });
      } else if (a.verdict === "approved") {
        notify("Logged. Rest and setbacks are not punished and earn no XP.", "info");
        setForm({ description: "", category: form.category, durationMinutes: "30", effort: 3 });
      } else {
        chime("deny");
      }
    } else chime("deny");
  }

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Honest work, checked"
        title="Activity log"
        sub="You describe what you did; the Coach decides what it is worth. There is no box to type XP. Duplicates are refused, extreme logs are capped, risky or disordered behaviour earns nothing, and rest or setbacks are logged without punishment."
      />

      <div className="grid gap-5 lg:grid-cols-5">
        <section className="panel p-5 lg:col-span-2">
          <p className="eyebrow mb-1">Tell the Coach</p>
          <h2 className="display text-2xl text-ink">Log an activity</h2>
          <form className="mt-4 space-y-3" onSubmit={submit}>
            <div>
              <label className="label" htmlFor="ac-desc">What did you actually do?</label>
              <textarea id="ac-desc" className="input min-h-[96px]" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} placeholder="One honest sentence with specifics. Vague entries are sent back for detail." maxLength={600} required />
            </div>
            <div>
              <label className="label" htmlFor="ac-cat">Area</label>
              <select id="ac-cat" className="input" value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })}>
                {CATEGORIES.map((c) => (
                  <option key={c.value} value={c.value}>
                    {c.label} · {c.hint}
                  </option>
                ))}
              </select>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="label" htmlFor="ac-dur">Minutes (5 to 480)</label>
                <input id="ac-dur" type="number" min={5} max={480} inputMode="numeric" required className="input" value={form.durationMinutes} onChange={(e) => setForm({ ...form, durationMinutes: e.target.value })} />
              </div>
              <div>
                <label className="label" htmlFor="ac-eff">Effort · {form.effort}/5</label>
                <input id="ac-eff" type="range" min={1} max={5} step={1} className="mt-3 w-full accent-[#e8873a]" value={form.effort} onChange={(e) => setForm({ ...form, effort: Number(e.target.value) })} />
              </div>
            </div>
            <button type="submit" className="btn btn-primary w-full" disabled={busy}>
              {pending ? "Coach is reviewing…" : "Send to Coach"}
            </button>
            <p className="text-xs leading-relaxed text-faint">XP shown here is computed on the server from the Coach&apos;s rubric: category base × duration band × effort, capped at 80 XP per log. Splits across attributes always add up to the same award.</p>
          </form>

          {last && (
            <div className="fade-in mt-4 rounded-xl border border-line bg-black/25 p-4">
              <div className="flex items-center justify-between gap-2">
                <p className="text-sm font-semibold text-ink">Latest verdict</p>
                <VerdictChip verdict={last.verdict} />
              </div>
              <p className="mt-2 text-sm leading-relaxed text-muted">
                <span className="font-semibold text-gold">Coach:</span> {last.coachNote}
              </p>
              {last.xpAwarded > 0 && (
                <div className="mt-2 flex flex-wrap items-center gap-1.5">
                  <span className="chip chip-ember">+{last.xpAwarded} XP</span>
                  {last.split.map((s) => (
                    <AttrChip key={s.attribute} attr={s.attribute} weight={s.amount / last.xpAwarded} />
                  ))}
                </div>
              )}
            </div>
          )}
        </section>

        <section className="lg:col-span-3">
          <div className="mb-3 flex items-end justify-between">
            <h2 className="display text-2xl text-ink">Review history</h2>
            <span className="text-xs text-faint">{view.stats.activitiesLogged} log{view.stats.activitiesLogged === 1 ? "" : "s"} total</span>
          </div>
          {view.activities.length === 0 ? (
            <Empty title="No activity logged yet">Your first honest log will appear here with the Coach&apos;s verdict. Logging something you did not do only fools the ledger, never the mirror.</Empty>
          ) : (
            <ul className="space-y-2.5">
              {view.activities.slice(0, 40).map((a) => (
                <li key={a.id} className="panel p-4">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <VerdictChip verdict={a.verdict} />
                        <span className="chip">{a.category}</span>
                        <span className="text-xs text-faint">{fmtDate(a.at, profile.timezone, true)} · {a.durationMinutes} min · effort {a.effort}/5</span>
                      </div>
                      <p className="mt-2 text-sm leading-relaxed text-ink">{a.description}</p>
                      <p className="mt-1.5 text-xs leading-relaxed text-muted"><span className="font-semibold text-gold">Coach:</span> {a.coachNote}</p>
                    </div>
                    <div className="shrink-0 text-right">
                      {a.xpAwarded > 0 ? <span className="chip chip-ember">+{a.xpAwarded} XP</span> : <span className="chip">0 XP</span>}
                      {a.split.length > 0 && (
                        <div className="mt-2 flex flex-wrap justify-end gap-1">
                          {a.split.map((s) => (
                            <AttrChip key={s.attribute} attr={s.attribute} weight={s.amount / Math.max(1, a.xpAwarded)} />
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}
