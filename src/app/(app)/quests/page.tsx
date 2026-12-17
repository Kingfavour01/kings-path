"use client";

import { useState } from "react";
import { useApp } from "@/components/app-context";
import { ATTR_COLORS, AttrChip, CadenceChip, Empty, Modal, PageHeader, VerdictChip, timeLeft } from "@/components/ui";
import { ATTRIBUTES, ATTR_META, type AttributeKey, type Cadence, type Difficulty } from "@/lib/types";
import type { QuestView } from "@/lib/view";

const CADENCES: { value: Cadence; label: string }[] = [
  { value: "daily", label: "Daily · resets each local day" },
  { value: "weekly", label: "Weekly · resets each local week" },
  { value: "long_term", label: "Long-term · 60 days" },
  { value: "challenge", label: "Challenge · 14 days" },
];
const DIFFICULTIES: Difficulty[] = ["light", "standard", "hard", "severe", "legendary"];

// Minutes and sessions stay strings while typing so clearing a field never snaps it to 0; they are parsed on submit.
const EMPTY_FORM = {
  title: "",
  description: "",
  cadence: "daily" as Cadence,
  difficulty: "standard" as Difficulty,
  durationMinutes: "30",
  sessions: "1",
  attrs: ["SKL"] as AttributeKey[],
};

const ORDER: Record<string, number> = { special: 0, daily: 1, weekly: 2, long_term: 3, challenge: 4 };

export default function QuestsPage() {
  const { view, act, busy, notify, chime } = useApp();
  const [form, setForm] = useState(EMPTY_FORM);
  const [review, setReview] = useState<{ verdict: string; note: string; title: string } | null>(null);
  const [editing, setEditing] = useState<QuestView | null>(null);
  const [editForm, setEditForm] = useState({ title: "", description: "", durationMinutes: "30", difficulty: "standard" as Difficulty, sessions: "1" });
  const [sessionsDone, setSessionsDone] = useState<Record<string, number>>({});
  const [pending, setPending] = useState<string | null>(null);
  if (!view) return null;

  const active = view.quests.filter((q) => q.status === "active").sort((a, b) => (ORDER[a.cadence] ?? 9) - (ORDER[b.cadence] ?? 9) || a.createdAt.localeCompare(b.createdAt));
  const suggested = view.quests.filter((q) => q.status === "suggested");
  const expired = view.quests.filter((q) => q.status === "expired");
  const completedToday = view.quests
    .filter((q) => q.status === "completed" && (q.completedPeriodKey === view.today.date || q.completedPeriodKey === view.today.weekKey || q.completedPeriodKey?.startsWith("once:")))
    .sort((a, b) => (b.completedAt ?? "").localeCompare(a.completedAt ?? ""))
    .slice(0, 4);

  async function run(key: string, path: string, body: Record<string, unknown>, onOk?: (r: Record<string, unknown>) => void) {
    if (pending) return;
    setPending(key);
    const res = await act(path, body);
    setPending(null);
    if (res.ok && res.result) onOk?.(res.result);
    else chime("deny");
    return res;
  }

  function toggleAttr(key: AttributeKey) {
    setForm((f) => {
      if (f.attrs.includes(key)) return { ...f, attrs: f.attrs.filter((a) => a !== key) };
      if (f.attrs.length >= 3) return f;
      return { ...f, attrs: [...f.attrs, key] };
    });
  }

  function submitProposal(e: React.FormEvent) {
    e.preventDefault();
    const weight = 1 / Math.max(1, form.attrs.length);
    void run(
      "propose",
      "/api/quests/propose",
      {
        ...form,
        durationMinutes: Number(form.durationMinutes || 0),
        sessions: Number(form.sessions || 0),
        attributes: form.attrs.map((key) => ({ key, weight })),
      },
      (r) => {
        setReview({ verdict: String(r.verdict), note: String(r.coachNote), title: form.title || "Your proposal" });
        if (r.verdict === "approved" || r.verdict === "adjusted") {
          setForm(EMPTY_FORM);
          chime("xp");
        } else chime("deny");
      },
    );
  }

  function complete(q: QuestView) {
    const done = sessionsDone[q.id] ?? q.sessions;
    void run(`complete-${q.id}`, "/api/quests/complete", { questId: q.id, sessionsDone: done }, (r) => {
      notify(`+${r.xpAwarded} XP · ${q.title}`, "ok");
      chime("xp");
    });
  }

  function accept(q: QuestView) {
    void run(`accept-${q.id}`, "/api/quests/accept", { questId: q.id }, () => {
      notify(`Accepted: ${q.title}`, "ok");
      chime("xp");
    });
  }

  function dismiss(q: QuestView) {
    void run(`dismiss-${q.id}`, "/api/quests/dismiss", { questId: q.id }, () => notify("Suggestion dismissed. It will not return.", "info"));
  }

  function draft() {
    void run("draft", "/api/quests/draft", {}, (r) => {
      const qs = (r.quests as { title?: string }[]) ?? [];
      notify(qs.length > 0 ? `Coach drafted: ${qs.map((x) => x.title).join(", ")}` : "No drafts available.", "ok");
      chime("xp");
    });
  }

  function openEdit(q: QuestView) {
    setEditing(q);
    setEditForm({ title: q.title, description: q.description, durationMinutes: String(q.durationMinutes), difficulty: q.difficulty, sessions: String(q.sessions) });
  }

  function saveEdit(e: React.FormEvent) {
    e.preventDefault();
    if (!editing) return;
    const patch = { ...editForm, durationMinutes: Number(editForm.durationMinutes || 0), sessions: Number(editForm.sessions || 0) };
    void run("edit", "/api/quests/edit", { questId: editing.id, patch }, () => {
      notify("Suggestion updated.", "ok");
      setEditing(null);
    });
  }

  return (
    <div className="space-y-7">
      <PageHeader
        eyebrow="Work that is specific enough to verify"
        title="Quests"
        sub="Accept what is worth doing, complete it honestly, and the server seals the XP. Daily and weekly quests return on their local schedule, and the Coach reviews every quest."
        right={
          <button type="button" className="btn" onClick={draft} disabled={busy}>
            {pending === "draft" ? "Drafting…" : "Ask Coach to draft quests"}
          </button>
        }
      />

      <section>
        <h2 className="display mb-3 text-2xl text-ink">Active</h2>
        {active.length === 0 ? (
          <Empty title="Nothing active right now">Accept a suggestion below or write your own proposal. Your board stays honest: no phantom quests.</Empty>
        ) : (
          <div className="grid gap-3 lg:grid-cols-2">
            {active.map((q) => (
              <article key={q.id} className={`panel flex flex-col p-5 ${q.specialTier === "god" ? "border-special-god/70" : q.specialTier ? "border-gold/50" : ""}`} style={q.attributes[0] ? { borderLeft: `3px solid ${ATTR_COLORS[q.attributes[0].key]}` } : undefined}>
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="mb-1.5 flex flex-wrap items-center gap-1.5">
                      <CadenceChip cadence={q.cadence} />
                      {q.specialLabel && <span className="chip chip-ember">{q.specialLabel}</span>}
                      {q.recurring && <span className="chip">Recurring</span>}
                    </div>
                    <h3 className="display text-2xl leading-tight text-ink">{q.title}</h3>
                  </div>
                  <span className="chip chip-ember shrink-0">+{q.xpPreview} XP</span>
                </div>
                <p className="mt-2 text-sm leading-relaxed text-muted">{q.description}</p>
                <div className="mt-3 flex flex-wrap items-center gap-1.5">
                  {q.attributes.map((a) => (
                    <AttrChip key={a.key} attr={a.key} weight={a.weight} />
                  ))}
                  <span className="chip">{q.difficulty}</span>
                  <span className="chip">{q.durationMinutes} min</span>
                  <span className="chip">{q.sessions} session{q.sessions > 1 ? "s" : ""}</span>
                  <span className="text-xs text-faint">{timeLeft(q.expiresAt, view.serverNow)}</span>
                </div>
                {q.coachNote && <p className="mt-3 rounded-lg border border-line bg-black/20 p-3 text-xs leading-relaxed text-muted"><span className="font-semibold text-gold">Coach:</span> {q.coachNote}</p>}
                <div className="mt-4 flex flex-wrap items-center gap-2">
                  {q.sessions > 1 && (
                    <label className="flex items-center gap-2 text-xs text-muted">
                      Sessions done
                      <select className="input !w-20 !py-1.5" value={sessionsDone[q.id] ?? q.sessions} onChange={(e) => setSessionsDone((m) => ({ ...m, [q.id]: Number(e.target.value) }))} aria-label="Sessions completed">
                        {Array.from({ length: q.sessions }, (_, i) => i + 1).map((n) => (
                          <option key={n} value={n}>
                            {n}
                          </option>
                        ))}
                      </select>
                    </label>
                  )}
                  <button type="button" className="btn btn-primary btn-sm" onClick={() => complete(q)} disabled={busy}>
                    {pending === `complete-${q.id}` ? "Sealing…" : "I did it · Claim XP"}
                  </button>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>

      <section>
        <div className="mb-3 flex items-end justify-between">
          <h2 className="display text-2xl text-ink">Suggestions waiting for you</h2>
          <span className="text-xs text-faint">{suggested.length} waiting</span>
        </div>
        {suggested.length === 0 ? (
          <Empty title="No suggestions waiting">Ask the Coach for up to two drafts a day, or write a proposal below. Starter quests you dismissed or completed today will show here again when they return.</Empty>
        ) : (
          <div className="grid gap-3 lg:grid-cols-2">
            {suggested.map((q) => (
              <article key={q.id} className="panel-quiet flex flex-col p-4">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="mb-1 flex flex-wrap gap-1.5">
                      <CadenceChip cadence={q.cadence} />
                      {q.origin === "starter" && <span className="chip">Starter</span>}
                      {q.origin === "coach" && <span className="chip chip-gold">Coach draft</span>}
                      {q.origin === "proposal" && <span className="chip chip-ok">Your proposal</span>}
                      {q.verdict && q.verdict !== "approved" && <VerdictChip verdict={q.verdict} />}
                    </div>
                    <h3 className="text-lg font-semibold text-ink">{q.title}</h3>
                  </div>
                  <span className="chip shrink-0">+{q.xpPreview} XP</span>
                </div>
                <p className="mt-1.5 text-sm leading-relaxed text-muted">{q.description}</p>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {q.attributes.map((a) => (
                    <AttrChip key={a.key} attr={a.key} weight={a.weight} />
                  ))}
                  <span className="chip">{q.difficulty}</span>
                  <span className="chip">{q.durationMinutes} min</span>
                  <span className="chip">{q.sessions} session{q.sessions > 1 ? "s" : ""}</span>
                </div>
                {q.coachNote && <p className="mt-2 text-xs leading-relaxed text-faint"><span className="font-semibold text-gold">Coach:</span> {q.coachNote}</p>}
                <div className="mt-3 flex flex-wrap gap-2">
                  <button type="button" className="btn btn-primary btn-sm" onClick={() => accept(q)} disabled={busy}>
                    {pending === `accept-${q.id}` ? "Accepting…" : "Accept"}
                  </button>
                  {q.origin !== "starter" && (
                    <button type="button" className="btn btn-sm" onClick={() => openEdit(q)} disabled={busy}>
                      Edit
                    </button>
                  )}
                  <button type="button" className="btn btn-ghost btn-sm" onClick={() => dismiss(q)} disabled={busy}>
                    Dismiss
                  </button>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>

      <div className="grid gap-5 lg:grid-cols-2">
        <section className="panel p-5">
          <p className="eyebrow mb-1">Write your own</p>
          <h2 className="display text-2xl text-ink">Propose a quest</h2>
          <p className="mt-1 text-xs leading-relaxed text-faint">The Coach reviews every proposal. It can approve, adjust the workload, ask for detail, or refuse anything unsafe. Nothing is awarded until you accept it and complete it.</p>
          <form className="mt-4 space-y-3" onSubmit={submitProposal}>
            <div>
              <label className="label" htmlFor="pq-title">Title</label>
              <input id="pq-title" className="input" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder="e.g. Morning Lecture Review" maxLength={80} required />
            </div>
            <div>
              <label className="label" htmlFor="pq-desc">What exactly will you do, and how will you know it is finished?</label>
              <textarea id="pq-desc" className="input min-h-[86px]" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} placeholder="Be specific. The Coach asks for detail on vague plans." maxLength={800} required />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="label" htmlFor="pq-cadence">Cadence</label>
                <select id="pq-cadence" className="input" value={form.cadence} onChange={(e) => setForm({ ...form, cadence: e.target.value as Cadence })}>
                  {CADENCES.map((c) => (
                    <option key={c.value} value={c.value}>
                      {c.label}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="label" htmlFor="pq-diff">Difficulty</label>
                <select id="pq-diff" className="input" value={form.difficulty} onChange={(e) => setForm({ ...form, difficulty: e.target.value as Difficulty })}>
                  {DIFFICULTIES.map((d) => (
                    <option key={d} value={d}>
                      {d[0].toUpperCase() + d.slice(1)}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="label" htmlFor="pq-dur">Minutes per session</label>
                <input id="pq-dur" type="number" min={5} max={240} inputMode="numeric" required className="input" value={form.durationMinutes} onChange={(e) => setForm({ ...form, durationMinutes: e.target.value })} />
              </div>
              <div>
                <label className="label" htmlFor="pq-sess">Sessions</label>
                <input id="pq-sess" type="number" min={1} max={10} inputMode="numeric" required className="input" value={form.sessions} onChange={(e) => setForm({ ...form, sessions: e.target.value })} />
              </div>
            </div>
            <div>
              <span className="label">Attributes trained (up to 3, XP divides equally)</span>
              <div className="flex flex-wrap gap-2">
                {ATTRIBUTES.map((k) => {
                  const on = form.attrs.includes(k);
                  return (
                    <button key={k} type="button" onClick={() => toggleAttr(k)} className={`chip !py-1.5 ${on ? "chip-ember" : ""}`} aria-pressed={on} title={ATTR_META[k].name}>
                      {k} · {ATTR_META[k].name}
                    </button>
                  );
                })}
              </div>
            </div>
            <button type="submit" className="btn btn-primary w-full" disabled={busy || form.attrs.length === 0}>
              {pending === "propose" ? "Coach is reviewing…" : "Send to Coach for review"}
            </button>
          </form>
          {review && (
            <div className="fade-in mt-4 rounded-xl border border-line bg-black/25 p-4">
              <div className="flex items-center justify-between gap-2">
                <p className="text-sm font-semibold text-ink">{review.title}</p>
                <VerdictChip verdict={review.verdict} />
              </div>
              <p className="mt-2 text-sm leading-relaxed text-muted"><span className="font-semibold text-gold">Coach:</span> {review.note}</p>
              {(review.verdict === "approved" || review.verdict === "adjusted") && <p className="mt-2 text-xs text-faint">Your quest is now in Suggestions above. Accept, edit or dismiss it.</p>}
            </div>
          )}
        </section>

        <section className="space-y-5">
          <div className="panel p-5">
            <p className="eyebrow mb-1">The ledger&apos;s recent verdicts</p>
            <h2 className="display text-2xl text-ink">Proposal history</h2>
            {view.proposals.length === 0 ? (
              <div className="mt-3"><Empty title="No proposals yet">Your first proposal and the Coach&apos;s answer will be kept here.</Empty></div>
            ) : (
              <ul className="mt-3 max-h-[420px] space-y-2 overflow-y-auto pr-1">
                {view.proposals.slice(0, 20).map((p) => (
                  <li key={p.id} className="panel-quiet p-3">
                    <div className="flex items-start justify-between gap-2">
                      <p className="text-sm font-semibold text-ink">{p.title}</p>
                      <VerdictChip verdict={p.verdict} />
                    </div>
                    <p className="mt-1 text-xs leading-relaxed text-muted">{p.coachNote}</p>
                    <p className="mt-1 text-xs text-faint">
                      {p.cadence} · {p.difficulty} · {p.durationMinutes} min · {p.sessions} session{p.sessions > 1 ? "s" : ""} · {new Date(p.at).toLocaleDateString("en-GB", { timeZone: view.profile.timezone })}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </div>

          {expired.length > 0 && (
            <div className="panel p-5">
              <p className="eyebrow mb-1">Missed windows</p>
              <h2 className="display text-xl text-ink">Expired</h2>
              <p className="mt-1 text-xs text-faint">Expired quests cost you nothing. Nothing is subtracted for a missed window.</p>
              <ul className="mt-3 space-y-1.5">
                {expired.slice(0, 8).map((q) => (
                  <li key={q.id} className="flex justify-between gap-2 text-xs text-muted">
                    <span className="truncate">{q.title}</span>
                    <span className="shrink-0 text-faint">{q.cadence}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {completedToday.length > 0 && (
            <div className="panel-quiet p-4 text-xs leading-relaxed text-faint">
              Recent completions from this period: {completedToday.map((q) => `${q.title} (+${q.xpAwarded ?? 0} XP)`).join(" · ")}. Recurring quests return automatically at the next local reset.
            </div>
          )}
        </section>
      </div>

      <Modal open={Boolean(editing)} onClose={() => setEditing(null)} title="Edit suggestion">
        {editing && (
          <form className="space-y-3" onSubmit={saveEdit}>
            <div>
              <label className="label" htmlFor="eq-title">Title</label>
              <input id="eq-title" className="input" value={editForm.title} onChange={(e) => setEditForm({ ...editForm, title: e.target.value })} maxLength={80} required />
            </div>
            <div>
              <label className="label" htmlFor="eq-desc">Description</label>
              <textarea id="eq-desc" className="input min-h-[90px]" value={editForm.description} onChange={(e) => setEditForm({ ...editForm, description: e.target.value })} maxLength={800} required />
            </div>
            <div className="grid grid-cols-3 gap-3">
              <div>
                <label className="label" htmlFor="eq-diff">Difficulty</label>
                <select id="eq-diff" className="input" value={editForm.difficulty} onChange={(e) => setEditForm({ ...editForm, difficulty: e.target.value as Difficulty })}>
                  {DIFFICULTIES.map((d) => (
                    <option key={d} value={d}>
                      {d[0].toUpperCase() + d.slice(1)}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="label" htmlFor="eq-dur">Minutes</label>
                <input id="eq-dur" type="number" min={5} max={240} inputMode="numeric" required className="input" value={editForm.durationMinutes} onChange={(e) => setEditForm({ ...editForm, durationMinutes: e.target.value })} />
              </div>
              <div>
                <label className="label" htmlFor="eq-sess">Sessions</label>
                <input id="eq-sess" type="number" min={1} max={10} inputMode="numeric" required className="input" value={editForm.sessions} onChange={(e) => setEditForm({ ...editForm, sessions: e.target.value })} />
              </div>
            </div>
            <p className="text-xs leading-relaxed text-faint">XP is recalculated by the server when you complete the quest, using the same framework the Coach used.</p>
            <div className="flex gap-2">
              <button type="submit" className="btn btn-primary" disabled={busy}>
                {pending === "edit" ? "Saving…" : "Save changes"}
              </button>
              <button type="button" className="btn btn-ghost" onClick={() => setEditing(null)}>
                Cancel
              </button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
}
