"use client";

import { useApp } from "@/components/app-context";
import { ATTR_COLORS, PageHeader, ProgressBar, Ring } from "@/components/ui";

export default function AttributesPage() {
  const { view } = useApp();
  if (!view) return null;
  const sorted = [...view.attributes].sort((a, b) => b.xp - a.xp);
  const maxXp = Math.max(1, ...view.attributes.map((a) => a.xp));

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Five fronts, one man"
        title="Attributes"
        sub="Every approved quest, activity and research session divides its XP across one or more attributes. The parts always add up to the same award; they never multiply it. Each attribute climbs the same curve as your overall level."
      />

      <div className="panel p-5">
        <div className="mb-3 flex items-center justify-between">
          <p className="eyebrow">Attribute comparison</p>
          <span className="text-xs text-faint">Total XP per attribute</span>
        </div>
        <div className="space-y-3">
          {sorted.map((a) => (
            <div key={a.key} className="flex items-center gap-3">
              <span className="w-12 shrink-0 text-xs font-bold" style={{ color: ATTR_COLORS[a.key] }}>
                {a.key}
              </span>
              <div className="h-3 flex-1 overflow-hidden rounded-full bg-[#221c16]">
                <div className="h-full rounded-full transition-all duration-700" style={{ width: `${Math.max(a.xp > 0 ? 3 : 0, (a.xp / maxXp) * 100)}%`, background: `linear-gradient(90deg, ${ATTR_COLORS[a.key]}77, ${ATTR_COLORS[a.key]})` }} />
              </div>
              <span className="w-20 shrink-0 text-right text-xs text-muted">
                {a.xp} XP · Lv {a.info.level}
              </span>
            </div>
          ))}
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {view.attributes.map((a) => {
          const color = ATTR_COLORS[a.key];
          return (
            <article key={a.key} className="panel p-5">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="eyebrow" style={{ color }}>
                    {a.key} · {a.virtue}
                  </p>
                  <h2 className="display mt-1 text-2xl text-ink">{a.name}</h2>
                </div>
                <Ring value={a.info.progress} size={72} stroke={6} color={color}>
                  <span className="display text-2xl font-semibold leading-none text-ink">{a.info.level}</span>
                </Ring>
              </div>
              <p className="mt-2 min-h-[2.5rem] text-sm italic leading-relaxed text-muted">&ldquo;{a.blurb}&rdquo;</p>
              <div className="mt-4">
                <div className="mb-1 flex items-center justify-between text-[11px] text-faint">
                  <span>{a.xp} XP total</span>
                  <span>{a.info.maxed ? "Max level" : `${a.info.xpIntoLevel} / ${a.info.xpForNext} to Lv ${a.info.level + 1}`}</span>
                </div>
                <ProgressBar value={a.info.progress} color={color} />
              </div>
            </article>
          );
        })}
        <article className="panel-quiet flex flex-col justify-center p-5 text-sm leading-relaxed text-muted">
          <p className="eyebrow mb-2">How XP moves</p>
          <p>
            A Coach-approved training log might split 80% Strength and 20% Confidence. A near-miss does not subtract XP, and rest or setback logs are recorded with zero XP and zero penalty.
          </p>
          <p className="mt-3 text-xs text-faint">You cannot type XP in anywhere. Only the server writes to the ledger, and entries are never edited or deleted; corrections are negative reversals.</p>
        </article>
      </div>
    </div>
  );
}
