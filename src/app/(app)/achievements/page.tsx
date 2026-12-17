"use client";

import { useMemo, useState } from "react";
import { useApp } from "@/components/app-context";
import { Empty, Modal, PageHeader, ProgressBar, fmtDate } from "@/components/ui";
import type { AchievementView } from "@/lib/view";

const FILTERS = [
  { value: "all", label: "All" },
  { value: "unlocked", label: "Unlocked" },
  { value: "locked", label: "Locked" },
  { value: "hidden", label: "Hidden" },
];

export default function AchievementsPage() {
  const { view, act, busy, notify, chime } = useApp();
  const [filter, setFilter] = useState("all");
  const [tier, setTier] = useState("all");
  const [category, setCategory] = useState("all");
  const [selected, setSelected] = useState<AchievementView | null>(null);
  const [note, setNote] = useState("");
  const [pending, setPending] = useState<string | null>(null);
  if (!view) return null;
  const { achievements, profile, titles, journal, today, season } = view;

  const tiers = useMemo(() => ["all", ...Array.from(new Set(achievements.map((a) => a.tier)))], [achievements]);
  const categories = useMemo(() => ["all", ...Array.from(new Set(achievements.map((a) => a.category)))], [achievements]);
  const unlockedCount = achievements.filter((a) => a.unlocked).length;
  const filtered = achievements.filter((a) => {
    if (filter === "unlocked" && !a.unlocked) return false;
    if (filter === "locked" && a.unlocked) return false;
    if (filter === "hidden" && !a.hidden) return false;
    if (tier !== "all" && a.tier !== tier) return false;
    if (category !== "all" && a.category !== category) return false;
    return true;
  });
  const pinned = profile.pinned;
  // keep modal data fresh after mutations
  const current = selected ? achievements.find((a) => a.code === selected.code) ?? null : null;

  async function togglePin(a: AchievementView) {
    if (pending) return;
    setPending("pin");
    const next = pinned.includes(a.code) ? pinned.filter((c) => c !== a.code) : [...pinned, a.code];
    const res = await act("/api/profile", { pinned: next });
    setPending(null);
    if (res.ok) notify(pinned.includes(a.code) ? "Removed from showcase." : "Pinned to your showcase.", "ok");
  }
  const maxPinned = view.plan.hasPro ? 6 : 3;

  async function toggleTitle(a: AchievementView) {
    if (pending || !a.title) return;
    setPending("title");
    const res = await act("/api/profile", { equippedTitle: profile.equippedTitle === a.title ? null : a.title });
    setPending(null);
    if (res.ok) notify(profile.equippedTitle === a.title ? "Title removed." : `Title equipped: ${a.title}`, "ok");
  }

  async function addNote(e: React.FormEvent) {
    e.preventDefault();
    if (!current || pending) return;
    setPending("note");
    const res = await act("/api/achievements/journal", { code: current.code, note });
    setPending(null);
    if (res.ok) {
      notify("Journal note saved.", "ok");
      setNote("");
    }
  }

  const seasonPct = Math.min(1, season.xp / 5000);
  const seasonProgress = season.xp / 5000;

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Marks that were earned"
        title="Achievements"
        sub={`Seventy-three achievements, unlocked once each from your real records. Hidden ones stay masked until earned. Some grant titles you can wear; up to ${maxPinned === 6 ? "six" : "three"} can be pinned to your showcase on your plan.`}
        right={
          <div className="panel px-4 py-3 text-center">
            <p className="display text-3xl text-gold">{unlockedCount}<span className="text-lg text-faint"> / {achievements.length}</span></p>
            <p className="text-xs text-faint">unlocked</p>
          </div>
        }
      />

      <section className="panel p-5">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="eyebrow">Seasonal challenge</p>
            <h2 className="display text-2xl text-ink">{season.name}</h2>
            <p className="mt-1 text-xs text-faint">Runs {fmtDate(season.startsAt, profile.timezone)} to {fmtDate(season.endsAt, profile.timezone)}. Earn XP and complete quests before it closes.</p>
          </div>
          <div className="flex gap-3 text-center">
            <div className="panel-quiet px-4 py-2">
              <p className="display text-2xl text-ember">{season.xp}</p>
              <p className="text-xs text-faint">season XP</p>
            </div>
            <div className="panel-quiet px-4 py-2">
              <p className="display text-2xl text-ink">{season.quests}</p>
              <p className="text-xs text-faint">quests done</p>
            </div>
          </div>
        </div>
        <div className="mt-4">
          <ProgressBar value={seasonPct} color="#d8b061" />
          <div className="mt-1 flex justify-between text-xs text-faint">
            <span>0</span>
            <span>500 · Spark</span>
            <span>2,000 · Flame</span>
            <span>5,000 · White Heat</span>
          </div>
          <p className="mt-2 text-xs text-muted">{season.xp >= 5000 ? "White Heat reached. The season is yours to finish well." : `${Math.max(0, 5000 - season.xp)} XP to White Heat. Season rewards are badges only; no money or paid advantage is involved.`}</p>
        </div>
      </section>

      <div className="flex flex-wrap items-center gap-2">
        {FILTERS.map((f) => (
          <button key={f.value} type="button" className={`chip !py-1.5 ${filter === f.value ? "chip-ember" : ""}`} onClick={() => setFilter(f.value)} aria-pressed={filter === f.value}>
            {f.label}
          </button>
        ))}
        <span className="mx-1 hidden h-5 w-px bg-line sm:block" />
        <select className="input !w-auto !py-1.5 text-xs" value={tier} onChange={(e) => setTier(e.target.value)} aria-label="Filter by rarity">
          {tiers.map((t) => (
            <option key={t} value={t}>
              {t === "all" ? "All rarities" : t[0].toUpperCase() + t.slice(1)}
            </option>
          ))}
        </select>
        <select className="input !w-auto !py-1.5 text-xs" value={category} onChange={(e) => setCategory(e.target.value)} aria-label="Filter by category">
          {categories.map((c) => (
            <option key={c} value={c}>
              {c === "all" ? "All categories" : c[0].toUpperCase() + c.slice(1)}
            </option>
          ))}
        </select>
        <span className="ml-auto text-xs text-faint">{filtered.length} shown</span>
      </div>

      {filtered.length === 0 ? (
        <Empty title="Nothing matches those filters">Loosen a filter and the rest of the catalogue will reappear.</Empty>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {filtered.map((a) => {
            const isPinned = pinned.includes(a.code);
            return (
              <button
                key={a.code}
                type="button"
                onClick={() => {
                  setSelected(a);
                  setNote("");
                }}
                className={`panel group relative flex flex-col p-4 text-left transition hover:-translate-y-0.5 ${a.unlocked ? "" : "opacity-80 hover:opacity-100"}`}
                style={{ borderColor: a.unlocked ? `${a.color}66` : undefined }}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="chip" style={{ borderColor: `${a.color}55`, color: a.color, background: `${a.color}12` }}>
                    {a.hidden && !a.unlocked ? "Hidden" : a.tierLabel}
                  </span>
                  <div className="flex items-center gap-1.5">
                    {isPinned && (
                      <span className="text-xs text-gold">
                        <span aria-hidden="true">★</span>
                        <span className="sr-only">Pinned</span>
                      </span>
                    )}
                    {a.unlocked ? <span className="text-xs font-semibold text-[#9ad69d]">Unlocked</span> : <span className="text-xs text-faint">{Math.round(a.progress * 100)}%</span>}
                  </div>
                </div>
                <h3 className={`display mt-3 text-xl leading-tight ${a.unlocked ? "text-ink" : "text-muted"}`}>{a.name}</h3>
                <p className="mt-1 flex-1 text-xs leading-relaxed text-muted">{a.description}</p>
                {!a.unlocked && !a.hidden && (
                  <div className="mt-3">
                    <div className="mb-1 flex justify-between text-xs text-faint">
                      <span>{Math.min(a.current, a.goal).toLocaleString()}</span>
                      <span>{a.goal.toLocaleString()}</span>
                    </div>
                    <div className="bar-track">
                      <div className="h-full rounded-full" style={{ width: `${Math.max(2, a.progress * 100)}%`, background: a.color }} />
                    </div>
                  </div>
                )}
                {a.title && a.unlocked && <p className="mt-2 text-xs text-gold">Title: {a.title}</p>}
              </button>
            );
          })}
        </div>
      )}

      <Modal open={Boolean(current)} onClose={() => setSelected(null)} title={current?.name ?? "Achievement"}>
        {current && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-2">
              <span className="chip" style={{ borderColor: `${current.color}66`, color: current.color, background: `${current.color}12` }}>
                {current.tierLabel}
              </span>
              <span className="chip">{current.category}</span>
              {current.hidden && <span className="chip chip-gold">Hidden</span>}
              {current.unlocked ? <span className="chip chip-ok">Unlocked {fmtDate(current.unlockedAt, profile.timezone)}</span> : <span className="chip">Locked</span>}
            </div>
            <p className="text-sm leading-relaxed text-muted">{current.description}</p>
            {!current.unlocked && !current.hidden && (
              <div>
                <div className="mb-1 flex justify-between text-xs text-faint">
                  <span>Progress</span>
                  <span>
                    {Math.min(current.current, current.goal).toLocaleString()} / {current.goal.toLocaleString()}
                  </span>
                </div>
                <div className="bar-track">
                  <div className="h-full rounded-full" style={{ width: `${Math.max(2, current.progress * 100)}%`, background: current.color }} />
                </div>
              </div>
            )}
            {current.unlocked && (
              <>
                <div className="flex flex-wrap gap-2">
                  <button type="button" className="btn btn-sm" onClick={() => togglePin(current)} disabled={busy}>
                    {pinned.includes(current.code) ? "Unpin from showcase" : "Pin to showcase"}
                  </button>
                  {current.title && titles.some((t) => t.code === current.code) && (
                    <button type="button" className="btn btn-primary btn-sm" onClick={() => toggleTitle(current)} disabled={busy}>
                      {profile.equippedTitle === current.title ? "Unequip title" : `Equip title: ${current.title}`}
                    </button>
                  )}
                </div>
                <div>
                  <p className="eyebrow mb-2">Journal</p>
                  {(journal[current.code] ?? []).length === 0 ? (
                    <p className="text-xs text-faint">No notes yet. What did earning this one teach you?</p>
                  ) : (
                    <ul className="space-y-1.5">
                      {(journal[current.code] ?? []).map((j) => (
                        <li key={`${j.at}-${j.note}`} className="panel-quiet px-3 py-2 text-xs">
                          <p className="leading-relaxed text-ink">{j.note}</p>
                          <p className="mt-1 text-xs text-faint">{fmtDate(j.at, profile.timezone, true)}</p>
                        </li>
                      ))}
                    </ul>
                  )}
                  <form className="mt-2 flex gap-2" onSubmit={addNote}>
                    <input className="input flex-1" value={note} onChange={(e) => setNote(e.target.value)} placeholder="Write a short reflection…" maxLength={500} aria-label="Journal note" />
                    <button type="submit" className="btn btn-sm" disabled={busy || note.trim().length < 2}>
                      {pending === "note" ? "Saving…" : "Add note"}
                    </button>
                  </form>
                </div>
              </>
            )}
            <p className="text-xs text-faint">Your timezone is {profile.timezone}; local date {today.date}. Pinned: {pinned.length}/{maxPinned}. Titles earned: {titles.length}.</p>
          </div>
        )}
      </Modal>
    </div>
  );
}
