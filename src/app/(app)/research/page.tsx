"use client";

import { useState } from "react";
import { useApp } from "@/components/app-context";
import { Empty, PageHeader, fmtDate } from "@/components/ui";

const STATUS_STYLE: Record<string, string> = {
  open: "",
  active: "chip-ember",
  concluded: "chip-ok",
  abandoned: "chip-danger",
};

export default function ResearchPage() {
  const { view, act, busy, notify, chime } = useApp();
  const [pending, setPending] = useState<string | null>(null);
  const [newInv, setNewInv] = useState({ title: "", question: "" });
  // Minutes stay a string while typing so clearing the field never snaps it to 0; the number is parsed when logging.
  const [sessForm, setSessForm] = useState<Record<string, { minutes: string; notes: string }>>({});
  const [linkForm, setLinkForm] = useState<Record<string, { url: string; label: string }>>({});
  if (!view) return null;
  const { stats, profile } = view;

  async function run(key: string, path: string, body: Record<string, unknown>, onOk?: (r: Record<string, unknown>) => void) {
    if (pending) return;
    setPending(key);
    const res = await act(path, body);
    setPending(null);
    if (res.ok && res.result) onOk?.(res.result);
    else chime("deny");
  }

  function createInvestigation(e: React.FormEvent) {
    e.preventDefault();
    void run("create-inv", "/api/research/investigations", newInv, () => {
      notify("Investigation opened.", "ok");
      setNewInv({ title: "", question: "" });
    });
  }

  function logSession(invId: string) {
    const f = sessForm[invId] ?? { minutes: "30", notes: "" };
    void run(`session-${invId}`, "/api/research/sessions", { investigationId: invId, minutes: Number(f.minutes || 0), notes: f.notes }, (r) => {
      const xp = Number(r.xpAwarded ?? 0);
      notify(xp > 0 ? `+${xp} KNO XP · research session logged` : "Session logged. Today's research XP cap (120) is already reached.", xp > 0 ? "ok" : "info");
      if (xp > 0) chime("xp");
      setSessForm((m) => ({ ...m, [invId]: { minutes: "30", notes: "" } }));
    });
  }

  function addLink(invId: string) {
    const f = linkForm[invId] ?? { url: "", label: "" };
    void run(`link-${invId}`, "/api/research/links", { investigationId: invId, url: f.url, label: f.label }, () => {
      notify("Reference link saved to this investigation.", "ok");
      setLinkForm((m) => ({ ...m, [invId]: { url: "", label: "" } }));
    });
  }

  function conclude(invId: string) {
    void run(`conclude-${invId}`, "/api/research/conclude", { investigationId: invId }, (r) => {
      notify(`Investigation concluded · +${r.bonusXp} KNO XP`, "ok");
      chime("xp");
    });
  }

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Renewing the mind"
        title="Research"
        sub="A self-contained investigations module. Ask a real question, log focused sittings (they earn KNO XP, capped daily), keep external references, and conclude when you have an answer. This is your own workspace; it does not connect to or expose any personal Research OS."
      />

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {[
          { label: "Sessions logged", value: stats.researchSessions },
          { label: "Minutes of thought", value: stats.researchMinutes },
          { label: "Investigations concluded", value: stats.investigationsConcluded },
          { label: "Knowledge level", value: `Lv ${view.attributes.find((a) => a.key === "KNO")?.info.level ?? 1}` },
        ].map((s) => (
          <div key={s.label} className="panel p-4">
            <p className="eyebrow">{s.label}</p>
            <p className="display mt-1 text-3xl text-ink">{s.value}</p>
          </div>
        ))}
      </div>

      <section className="panel p-5">
        <p className="eyebrow mb-1">Start one</p>
        <h2 className="display text-2xl text-ink">Open an investigation</h2>
        <form className="mt-3 grid gap-3 md:grid-cols-[1fr_2fr_auto] md:items-end" onSubmit={createInvestigation}>
          <div>
            <label className="label" htmlFor="inv-title">Title</label>
            <input id="inv-title" className="input" value={newInv.title} onChange={(e) => setNewInv({ ...newInv, title: e.target.value })} placeholder="e.g. Roman stoicism on setback" maxLength={100} required />
          </div>
          <div>
            <label className="label" htmlFor="inv-q">The question you want to answer</label>
            <input id="inv-q" className="input" value={newInv.question} onChange={(e) => setNewInv({ ...newInv, question: e.target.value })} placeholder="What exactly are you trying to find out?" maxLength={500} required />
          </div>
          <button type="submit" className="btn btn-primary" disabled={busy}>
            {pending === "create-inv" ? "Opening…" : "Open investigation"}
          </button>
        </form>
        <p className="mt-2 text-xs text-faint">Sessions award up to 60 KNO XP (one point per three focused minutes), capped at 120 XP per local day. Concluding with at least one session awards a one-time 25 XP bonus.</p>
      </section>

      {view.investigations.length === 0 ? (
        <Empty title="No investigations yet">Open one above. Your first sitting can be as short as ten minutes.</Empty>
      ) : (
        <div className="space-y-4">
          {view.investigations.map((inv) => {
            const closed = inv.status === "concluded" || inv.status === "abandoned";
            const sessions = view.sessions.filter((s) => s.investigationId === inv.id);
            const sf = sessForm[inv.id] ?? { minutes: "30", notes: "" };
            const lf = linkForm[inv.id] ?? { url: "", label: "" };
            return (
              <article key={inv.id} className="panel p-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="mb-1 flex flex-wrap items-center gap-2">
                      <span className={`chip ${STATUS_STYLE[inv.status] ?? ""}`}>{inv.status}</span>
                      <span className="text-xs text-faint">Opened {fmtDate(inv.createdAt, profile.timezone)}</span>
                      {inv.concludedAt && <span className="text-xs text-faint">· Concluded {fmtDate(inv.concludedAt, profile.timezone)}</span>}
                    </div>
                    <h3 className="display text-2xl leading-tight text-ink">{inv.title}</h3>
                    <p className="mt-1 text-sm leading-relaxed text-muted">{inv.question}</p>
                  </div>
                  <div className="flex shrink-0 gap-2 text-right">
                    <div className="panel-quiet px-3 py-2">
                      <p className="text-xs text-faint">Sittings</p>
                      <p className="display text-xl text-ink">{sessions.length}</p>
                    </div>
                    <div className="panel-quiet px-3 py-2">
                      <p className="text-xs text-faint">Minutes</p>
                      <p className="display text-xl text-ink">{sessions.reduce((s, x) => s + x.minutes, 0)}</p>
                    </div>
                  </div>
                </div>

                <div className="mt-4 grid gap-4 lg:grid-cols-2">
                  <div>
                    <p className="eyebrow mb-2">Reading notes &amp; sessions</p>
                    {sessions.length === 0 ? (
                      <p className="text-xs text-faint">No sittings logged yet.</p>
                    ) : (
                      <ul className="space-y-1.5">
                        {sessions.map((s) => (
                          <li key={s.id} className="panel-quiet px-3 py-2 text-xs">
                            <div className="flex justify-between gap-2">
                              <span className="text-muted">{fmtDate(s.at, profile.timezone, true)}</span>
                              <span className="shrink-0 font-semibold text-[#c7b2f0]">{s.minutes} min · {s.xpAwarded > 0 ? `+${s.xpAwarded} KNO` : "logged, capped"}</span>
                            </div>
                            {s.notes && <p className="mt-1 leading-relaxed text-muted">{s.notes}</p>}
                          </li>
                        ))}
                      </ul>
                    )}
                    {!closed && (
                      <div className="mt-3 flex flex-col gap-2 sm:flex-row">
                        <input type="number" min={10} max={180} inputMode="numeric" required className="input !w-24" value={sf.minutes} onChange={(e) => setSessForm((m) => ({ ...m, [inv.id]: { ...sf, minutes: e.target.value } }))} aria-label="Session minutes" />
                        <input className="input flex-1" value={sf.notes} onChange={(e) => setSessForm((m) => ({ ...m, [inv.id]: { ...sf, notes: e.target.value } }))} placeholder="What did you read or find out?" maxLength={1000} aria-label="Session notes" />
                        <button type="button" className="btn btn-primary btn-sm" onClick={() => logSession(inv.id)} disabled={busy}>
                          {pending === `session-${inv.id}` ? "Saving…" : "Log sitting"}
                        </button>
                      </div>
                    )}
                  </div>

                  <div>
                    <p className="eyebrow mb-2">External references</p>
                    {inv.externalLinks.length === 0 ? (
                      <p className="text-xs text-faint">Optional. Save links to papers, videos or articles worth returning to.</p>
                    ) : (
                      <ul className="space-y-1.5">
                        {inv.externalLinks.map((l) => (
                          <li key={l.id} className="panel-quiet px-3 py-2 text-xs">
                            <a href={l.url} target="_blank" rel="noopener noreferrer nofollow" className="font-semibold text-ember hover:underline">
                              {l.label}
                            </a>
                            <p className="truncate text-xs text-faint">{l.url}</p>
                          </li>
                        ))}
                      </ul>
                    )}
                    {!closed && (
                      <div className="mt-3 flex flex-col gap-2 sm:flex-row">
                        <input className="input flex-[2]" type="url" value={lf.url} onChange={(e) => setLinkForm((m) => ({ ...m, [inv.id]: { ...lf, url: e.target.value } }))} placeholder="https://example.com/article" aria-label="Reference URL" />
                        <input className="input flex-1" value={lf.label} onChange={(e) => setLinkForm((m) => ({ ...m, [inv.id]: { ...lf, label: e.target.value } }))} placeholder="Label" maxLength={100} aria-label="Reference label" />
                        <button type="button" className="btn btn-sm" onClick={() => addLink(inv.id)} disabled={busy || !lf.url}>
                          {pending === `link-${inv.id}` ? "Saving…" : "Add link"}
                        </button>
                      </div>
                    )}
                    {!closed && (
                      <div className="mt-4 flex items-center justify-between gap-3 rounded-xl border border-line bg-black/20 p-3">
                        <p id={`conclude-hint-${inv.id}`} className="text-xs leading-relaxed text-faint">
                          {sessions.length === 0 ? "Log at least one sitting to unlock concluding. Concluding then seals the investigation and earns a one-time +25 KNO XP." : "Found your answer? Conclude to seal it and earn a one-time +25 KNO XP."}
                        </p>
                        <button type="button" className="btn btn-primary btn-sm shrink-0" onClick={() => conclude(inv.id)} disabled={busy || sessions.length === 0} aria-describedby={`conclude-hint-${inv.id}`}>
                          {pending === `conclude-${inv.id}` ? "Sealing…" : "Conclude"}
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
