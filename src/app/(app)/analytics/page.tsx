"use client";

import { useApp } from "@/components/app-context";
import { BarChart, Heatmap, LineChart } from "@/components/charts";
import { ATTR_COLORS, PageHeader, ProgressBar } from "@/components/ui";

function Stat({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="panel p-4">
      <p className="eyebrow">{label}</p>
      <p className="display mt-1 text-3xl text-ink">{value}</p>
      {hint && <p className="mt-1 text-xs leading-snug text-faint">{hint}</p>}
    </div>
  );
}

export default function AnalyticsPage() {
  const { view } = useApp();
  if (!view) return null;
  const { analytics, stats, today, profile } = view;
  const thisMonth = analytics.months[analytics.months.length - 1]?.xp ?? 0;
  const weekPct = Math.min(1, today.weekXp / Math.max(1, today.weekTarget));
  const rate = analytics.progressionRate;
  const maxAttr = Math.max(1, ...view.attributes.map((a) => a.xp));

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Measured, not guessed"
        title="Analytics"
        sub={`Every figure is computed from your own XP ledger and bucketed by your local timezone (${profile.timezone}). Empty days stay empty; nothing is smoothed or invented.`}
      />

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Stat label="XP today" value={`${today.xp}`} hint={`Local date ${today.date}`} />
        <Stat label="XP this week" value={`${today.weekXp}`} hint={`${weekPct >= 1 ? "Target met" : `${today.weekTarget - today.weekXp} to target`} · ${today.weekTarget} target`} />
        <Stat label="XP this month" value={`${thisMonth}`} hint="Calendar month in your timezone" />
        <Stat label="Cumulative XP" value={view.totalXp.toLocaleString()} hint={`Level ${view.level.level} overall`} />
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <section className="panel p-5 lg:col-span-2">
          <div className="mb-3 flex items-baseline justify-between">
            <h2 className="display text-xl text-ink">XP gained per day</h2>
            <span className="text-xs text-faint">Last 30 local days</span>
          </div>
          <BarChart data={analytics.days.map((d) => ({ label: d.date.slice(5), value: d.xp }))} />
          <details className="mt-2 text-xs text-faint">
            <summary className="cursor-pointer select-none hover:text-muted">View as table</summary>
            <div className="mt-2 grid max-h-48 grid-cols-2 gap-x-6 gap-y-1 overflow-y-auto sm:grid-cols-3">
              {analytics.days.map((d) => (
                <div key={d.date} className="flex justify-between border-b border-line/50 py-0.5">
                  <span>{d.date}</span>
                  <span className="text-ink">{d.xp} XP</span>
                </div>
              ))}
            </div>
          </details>
        </section>

        <section className="panel p-5">
          <h2 className="display text-xl text-ink">Weekly target</h2>
          <p className="mt-1 text-xs text-faint">{today.weekKey} · Monday to Sunday local</p>
          <div className="mt-5 flex items-end justify-between">
            <span className="display text-4xl text-ember">{today.weekXp}</span>
            <span className="pb-1 text-sm text-muted">/ {today.weekTarget} XP</span>
          </div>
          <div className="mt-3">
            <ProgressBar value={weekPct} />
          </div>
          <p className="mt-2 text-xs leading-relaxed text-muted">{today.weekXp >= today.weekTarget ? "Target met. Anything more is surplus, not obligation." : `${today.weekTarget - today.weekXp} XP remains this week.`}</p>
          <div className="mt-5 grid grid-cols-2 gap-3 text-center">
            <div className="panel-quiet p-3">
              <p className="display text-2xl text-ink">{stats.weeksHitTarget}</p>
              <p className="mt-0.5 text-xs text-faint">weeks at target</p>
            </div>
            <div className="panel-quiet p-3">
              <p className="display text-2xl text-ink">{stats.longestStreak}</p>
              <p className="mt-0.5 text-xs text-faint">longest streak</p>
            </div>
          </div>
        </section>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <section className="panel p-5">
          <div className="mb-3 flex items-baseline justify-between">
            <h2 className="display text-xl text-ink">Cumulative XP</h2>
            <span className="text-xs text-faint">Last 30 days</span>
          </div>
          <LineChart data={analytics.cumulative.map((d) => ({ label: d.date.slice(5), value: d.xp }))} />
        </section>

        <section className="panel p-5">
          <div className="mb-3 flex items-baseline justify-between">
            <h2 className="display text-xl text-ink">Progression rate</h2>
            <span className="text-xs text-faint">Last 7 days vs the 7 before</span>
          </div>
          <div className="flex items-center gap-5">
            <p className={`display text-5xl ${rate >= 0 ? "text-ok-text" : "text-danger-text"}`}>{rate > 0 ? "+" : ""}{rate}%</p>
            <p className="text-sm leading-relaxed text-muted">
              {rate > 0 ? "You are earning faster than the previous week." : rate < 0 ? "You are earning slower than the previous week. That is information, not a verdict." : "Level with the previous week."}
            </p>
          </div>
          <div className="mt-5 mb-2 flex items-baseline justify-between">
            <h3 className="text-sm font-semibold text-ink">XP per month</h3>
            <span className="text-xs text-faint">Last 6 months</span>
          </div>
          <BarChart data={analytics.months.map((m) => ({ label: m.month, value: m.xp }))} color="var(--color-gold)" height={140} maxLabels={6} />
        </section>
      </div>

      <div className="grid gap-4 lg:grid-cols-5">
        <section className="panel p-5 lg:col-span-3">
          <div className="mb-3 flex items-baseline justify-between">
            <h2 className="display text-xl text-ink">Consistency heatmap</h2>
            <span className="text-xs text-faint">Last 12 weeks</span>
          </div>
          <Heatmap data={analytics.heatmap} timezone={profile.timezone} />
          <p className="mt-3 text-xs text-faint">Each square is one local day. Bright squares are days the ledger grew.</p>
        </section>

        <section className="panel p-5 lg:col-span-2">
          <div className="mb-3 flex items-baseline justify-between">
            <h2 className="display text-xl text-ink">Attribute comparison</h2>
            <span className="text-xs text-faint">Total XP</span>
          </div>
          <div className="space-y-3">
            {view.attributes.map((a) => (
              <div key={a.key}>
                <div className="mb-1 flex justify-between text-xs">
                  <span style={{ color: ATTR_COLORS[a.key] }} className="font-bold">
                    {a.key} <span className="font-normal text-muted">· {a.name}</span>
                  </span>
                  <span className="text-muted">{a.xp} XP · Lv {a.info.level}</span>
                </div>
                <div className="h-2.5 overflow-hidden rounded-full bg-track">
                  <div className="h-full rounded-full" style={{ width: `${Math.max(a.xp > 0 ? 3 : 0, (a.xp / maxAttr) * 100)}%`, background: ATTR_COLORS[a.key] }} />
                </div>
              </div>
            ))}
          </div>
          <div className="mt-5 mb-2 flex items-baseline justify-between">
            <h3 className="text-sm font-semibold text-ink">XP per week</h3>
            <span className="text-xs text-faint">Last 8 weeks</span>
          </div>
          <BarChart data={analytics.weeks.map((w) => ({ label: w.weekKey.slice(5), value: w.xp }))} target={today.weekTarget} height={130} color="var(--color-steel)" maxLabels={5} />
        </section>
      </div>
    </div>
  );
}
