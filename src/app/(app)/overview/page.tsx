"use client";

import Link from "next/link";
import { useState } from "react";
import { useApp } from "@/components/app-context";
import { AttrChip, CadenceChip, Empty, PageHeader, ProgressBar, Ring, timeLeft } from "@/components/ui";
import type { QuestView } from "@/lib/view";

const TIER_STYLES: Record<string, string> = {
  none: "border-line",
  special: "border-ember/50",
  legendary: "border-gold/60",
  mythic: "border-[#a678e8]/60",
  god: "border-[#f3d27a]",
};

export default function OverviewPage() {
  const { view, act, busy, notify, chime } = useApp();
  const [pending, setPending] = useState<string | null>(null);
  if (!view) return null;
  const { level, today, profile, stats, quests, achievements, attributes } = view;
  const name = profile.displayName || "King";
  const roll = today.roll;
  const active = quests.filter((q) => q.status === "active");
  const suggested = quests.filter((q) => q.status === "suggested");
  const pinned = achievements.filter((a) => a.unlocked && profile.pinned.includes(a.code));
  const weakest = [...attributes].sort((a, b) => a.xp - b.xp)[0];
  const weekPct = Math.min(1, today.weekXp / Math.max(1, today.weekTarget));

  async function run(key: string, path: string, body: Record<string, unknown>, onOk?: (r: Record<string, unknown>) => void) {
    if (pending) return;
    setPending(key);
    const res = await act(path, body);
    setPending(null);
    if (res.ok && res.result) onOk?.(res.result);
    else chime("deny");
  }

  function complete(q: QuestView) {
    void run(`complete-${q.id}`, "/api/quests/complete", { questId: q.id }, (r) => {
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

  function drawOmen() {
    void run("omen", "/api/omen/roll", {}, (r) => {
      const label = String(r.label ?? "Omen");
      notify(r.quest ? `${label}: a quest has been placed on your board.` : `${label}. The path stays the same.`, r.quest ? "ok" : "info");
      chime("omen");
    });
  }

  const rollQuest = roll?.questId ? quests.find((q) => q.id === roll.questId) : undefined;

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow={`${today.date} · ${profile.timezone} · ${view.season.name}`}
        title={`Welcome back, ${name}`}
        sub={
          view.totalXp === 0
            ? "The ledger is empty, as it should be. Accept a starter quest or log honest work, and the Coach will decide what it is worth."
            : "Every number below comes from your ledger. Nothing is guessed, nothing is inflated."
        }
        right={
          <Link href="/quests" className="btn btn-primary">
            Go to quests
          </Link>
        }
      />

      <div className="grid gap-4 lg:grid-cols-3">
        <section className="panel rise flex flex-col items-center p-6 text-center">
          <p className="eyebrow mb-4">Standing</p>
          <Ring value={level.progress} size={148} stroke={11}>
            <span className="eyebrow !text-[10px]">Level</span>
            <span className="display text-4xl font-semibold leading-none text-ink">{level.level}</span>
            <span className="mt-1 text-[11px] text-muted">{view.totalXp.toLocaleString()} XP</span>
          </Ring>
          <p className="mt-4 text-sm text-muted">
            {level.maxed ? "You have reached the current level cap." : `${level.xpForNext - level.xpIntoLevel} XP to Level ${level.level + 1}`}
          </p>
          {profile.equippedTitle && <p className="mt-2 chip chip-gold">{profile.equippedTitle}</p>}
          <p className="mt-4 text-xs leading-relaxed text-faint">
            Current streak <span className="font-semibold text-ink">{stats.currentStreak}</span> · longest {stats.longestStreak} · {stats.activeDays} active days
          </p>
        </section>

        <section className={`panel rise relative overflow-hidden p-6 ${roll && roll.tier !== "none" ? TIER_STYLES[roll.tier] : ""}`}>
          <div className="flex items-center justify-between">
            <p className="eyebrow">Today&apos;s omen</p>
            {roll && <span className="chip chip-gold">Drawn</span>}
          </div>
          {!roll ? (
            <>
              <p className="display mt-3 text-2xl leading-snug text-ink">The forge is quiet. Draw your omen.</p>
              <p className="mt-2 text-sm leading-relaxed text-muted">One roll per local day, decided on the server. Most days give nothing but a steady path.</p>
              <div className="mt-4 grid grid-cols-2 gap-2 text-xs text-muted">
                <span className="panel-quiet px-2 py-1.5">Special · 2%</span>
                <span className="panel-quiet px-2 py-1.5">Legendary · 1%</span>
                <span className="panel-quiet px-2 py-1.5">Mythic · 0.1%</span>
                <span className="panel-quiet px-2 py-1.5">A Quest From God · 0.01%</span>
              </div>
              <button type="button" className="btn btn-primary ember-pulse mt-5 w-full" onClick={drawOmen} disabled={busy}>
                {pending === "omen" ? "Drawing..." : "Draw today's omen"}
              </button>
            </>
          ) : (
            <>
              <p className="display mt-3 text-2xl leading-snug text-ink">{roll.tier === "none" ? "No omen today" : roll.tier === "god" ? "A Quest From God" : `${roll.tier[0].toUpperCase()}${roll.tier.slice(1)} omen`}</p>
              <p className="mt-2 text-sm italic leading-relaxed text-muted">&ldquo;{roll.omen}&rdquo;</p>
              {rollQuest && rollQuest.status === "active" && (
                <div className="panel-quiet mt-4 p-3">
                  <p className="text-sm font-semibold text-ink">{rollQuest.title}</p>
                  <p className="mt-1 text-xs leading-relaxed text-muted">{rollQuest.description}</p>
                  <div className="mt-2 flex flex-wrap items-center gap-2">
                    <span className="chip chip-ember">+{rollQuest.xpPreview} XP</span>
                    {rollQuest.attributes.map((a) => (
                      <AttrChip key={a.key} attr={a.key} weight={a.weight} />
                    ))}
                    <span className="text-[11px] text-faint">{timeLeft(rollQuest.expiresAt, view.serverNow)}</span>
                  </div>
                  <button type="button" className="btn btn-primary btn-sm mt-3 w-full" onClick={() => complete(rollQuest)} disabled={busy}>
                    {pending === `complete-${rollQuest.id}` ? "Sealing..." : "I did it · Claim XP"}
                  </button>
                </div>
              )}
              {rollQuest && rollQuest.status === "completed" && <p className="mt-3 text-sm text-[#9ad69d]">Omen quest completed today. +{rollQuest.xpAwarded} XP sealed in the ledger.</p>}
              <p className="mt-4 text-[11px] text-faint">Next omen unlocks at midnight in {profile.timezone}.</p>
            </>
          )}
        </section>

        <section className="panel rise p-6">
          <p className="eyebrow">Today at a glance</p>
          <div className="mt-4 grid grid-cols-2 gap-3">
            <div className="panel-quiet p-3">
              <p className="text-[11px] text-faint">XP today</p>
              <p className="display text-3xl text-ember">{today.xp}</p>
            </div>
            <div className="panel-quiet p-3">
              <p className="text-[11px] text-faint">Active quests</p>
              <p className="display text-3xl text-ink">{active.length}</p>
            </div>
          </div>
          <div className="mt-4">
            <div className="mb-1 flex items-center justify-between text-xs">
              <span className="text-muted">This week</span>
              <span className="font-semibold text-ink">
                {today.weekXp} / {today.weekTarget} XP
              </span>
            </div>
            <ProgressBar value={weekPct} />
            <p className="mt-1.5 text-[11px] text-faint">{today.weekXp >= today.weekTarget ? "Weekly target met. Surplus is not obligation." : `${today.weekTarget - today.weekXp} XP to your weekly target.`}</p>
          </div>
          <div className="mt-4 rounded-xl border border-line bg-black/20 p-3">
            <p className="text-[11px] text-faint">Lowest attribute</p>
            <div className="mt-1 flex items-center justify-between">
              <span className="text-sm font-semibold text-ink">
                {weakest.key} · {weakest.name}
              </span>
              <span className="text-xs text-muted">Lv {weakest.info.level}</span>
            </div>
            <p className="mt-1 text-xs leading-relaxed text-faint">{weakest.blurb}</p>
          </div>
        </section>
      </div>

      {pinned.length > 0 && (
        <section className="panel p-5">
          <div className="mb-3 flex items-center justify-between">
            <p className="eyebrow">Pinned showcase</p>
            <Link href="/achievements" className="text-xs text-ember hover:underline">
              Manage
            </Link>
          </div>
          <div className="flex flex-wrap gap-2">
            {pinned.map((a) => (
              <span key={a.code} className="chip" style={{ borderColor: `${a.color}66`, color: a.color, background: `${a.color}12` }}>
                ★ {a.name}
              </span>
            ))}
          </div>
        </section>
      )}

      <section>
        <div className="mb-3 flex items-end justify-between">
          <h2 className="display text-2xl text-ink">On your board</h2>
          <Link href="/quests" className="text-xs text-ember hover:underline">
            All quests
          </Link>
        </div>
        {active.length === 0 ? (
          <Empty title="No active quests yet">
            Accept one of the {suggested.length} suggestions waiting below, draft one with the Coach, or write your own proposal.
          </Empty>
        ) : (
          <div className="grid gap-3 md:grid-cols-2">
            {active.slice(0, 4).map((q) => (
              <article key={q.id} className="panel flex flex-col p-4">
                <div className="flex items-start justify-between gap-2">
                  <h3 className="display text-xl leading-tight text-ink">{q.title}</h3>
                  <span className="chip chip-ember shrink-0">+{q.xpPreview} XP</span>
                </div>
                <div className="mt-2 flex flex-wrap items-center gap-1.5">
                  <CadenceChip cadence={q.cadence} />
                  {q.attributes.map((a) => (
                    <AttrChip key={a.key} attr={a.key} weight={a.weight} />
                  ))}
                  <span className="text-[11px] text-faint">{timeLeft(q.expiresAt, view.serverNow)}</span>
                </div>
                <p className="mt-2 line-clamp-2 text-sm leading-relaxed text-muted">{q.description}</p>
                <button type="button" className="btn btn-primary btn-sm mt-3 self-start" onClick={() => complete(q)} disabled={busy}>
                  {pending === `complete-${q.id}` ? "Sealing..." : q.sessions > 1 ? `Complete all ${q.sessions} sessions` : "Mark complete"}
                </button>
              </article>
            ))}
          </div>
        )}
      </section>

      {suggested.length > 0 && (
        <section>
          <div className="mb-3 flex items-end justify-between">
            <h2 className="display text-2xl text-ink">Waiting for your yes</h2>
            <span className="text-xs text-faint">{suggested.length} suggestion{suggested.length === 1 ? "" : "s"}</span>
          </div>
          <div className="grid gap-3 md:grid-cols-2">
            {suggested.slice(0, 4).map((q) => (
              <article key={q.id} className="panel-quiet flex flex-col p-4">
                <div className="flex items-start justify-between gap-2">
                  <h3 className="text-base font-semibold text-ink">{q.title}</h3>
                  <span className="chip shrink-0">+{q.xpPreview} XP</span>
                </div>
                <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-muted">{q.description}</p>
                <div className="mt-2 flex flex-wrap items-center gap-1.5">
                  <CadenceChip cadence={q.cadence} />
                  {q.attributes.map((a) => (
                    <AttrChip key={a.key} attr={a.key} weight={a.weight} />
                  ))}
                  {q.origin === "starter" && <span className="chip">Starter</span>}
                  {q.origin === "coach" && <span className="chip chip-gold">Coach draft</span>}
                </div>
                <div className="mt-3 flex gap-2">
                  <button type="button" className="btn btn-sm" onClick={() => accept(q)} disabled={busy}>
                    {pending === `accept-${q.id}` ? "Accepting..." : "Accept"}
                  </button>
                  <Link href="/quests" className="btn btn-ghost btn-sm">
                    Review
                  </Link>
                </div>
              </article>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
