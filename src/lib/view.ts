import { ATTRIBUTES, ATTR_META, type Activity, type AttributeKey, type CoachMessage, type Investigation, type JournalEntry, type LedgerEntry, type Profile, type ProposalRecord, type Quest, type ResearchSession, type Roll, type XpShare } from "./types";
import type { GameState } from "./fold";
import { deriveTitles } from "./fold";
import { levelInfo, type LevelInfo } from "./leveling";
import { ACHIEVEMENTS, RARITY_META, SEASON, type Rarity } from "./achievements";
import { computeQuestXp, SPECIAL_LABEL } from "./xp";
import { addLocalDays, expiryFor, localDate, localWeekKey, partsInTz, periodKeyFor, startOfLocalWeek } from "./time";
import { todayXpFor, weekXpFor } from "./review";
import { hasPro } from "./plan";

export interface QuestView {
  id: string;
  title: string;
  description: string;
  origin: Quest["origin"];
  cadence: Quest["cadence"];
  difficulty: Quest["difficulty"];
  durationMinutes: number;
  sessions: number;
  attributes: Quest["attributes"];
  specialTier?: Quest["specialTier"];
  specialLabel?: string;
  status: Quest["status"];
  coachNote?: string;
  verdict?: Quest["verdict"];
  createdAt: string;
  acceptedAt?: string;
  expiresAt?: string;
  completedAt?: string;
  completedPeriodKey?: string;
  xpAwarded?: number;
  split?: XpShare[];
  xpPreview: number;
  recurring: boolean;
}

export interface AchievementView {
  code: string;
  name: string;
  description: string;
  tier: Rarity;
  tierLabel: string;
  color: string;
  category: string;
  hidden: boolean;
  title?: string;
  chain?: string;
  unlocked: boolean;
  unlockedAt?: string;
  progress: number;
  goal: number;
  current: number;
}

export interface DayXp {
  date: string;
  xp: number;
}

/** Hard limits so the per-request view never grows without bound. Full history stays in the account export. */
export const VIEW_LIMITS = {
  ledger: 100,
  activities: 200,
  sessions: 200,
  coach: 100,
  proposals: 50,
} as const;

export interface StateView {
  serverNow: string;
  profile: Profile;
  level: LevelInfo;
  attributes: { key: AttributeKey; name: string; virtue: string; blurb: string; xp: number; info: LevelInfo }[];
  xp: Record<AttributeKey, number>;
  totalXp: number;
  stats: GameState["stats"];
  quests: QuestView[];
  proposals: ProposalRecord[];
  ledger: LedgerEntry[];
  activities: Activity[];
  investigations: Investigation[];
  sessions: ResearchSession[];
  coach: CoachMessage[];
  achievements: AchievementView[];
  titles: { code: string; title: string }[];
  journal: Record<string, JournalEntry[]>;
  today: { date: string; xp: number; roll: Roll | null; weekXp: number; weekTarget: number; weekKey: string };
  season: { name: string; startsAt: string; endsAt: string; xp: number; quests: number };
  plan: { plan: string; paidEnabled: boolean; hasPro: boolean };
  analytics: {
    days: DayXp[];
    weeks: { weekKey: string; xp: number }[];
    months: { month: string; xp: number }[];
    heatmap: DayXp[];
    cumulative: DayXp[];
    progressionRate: number;
  };
}

export function questView(q: Quest, now: Date, fallbackTz: string): QuestView {
  const tz = q.timezone || fallbackTz;
  const recurring = q.cadence === "daily" || q.cadence === "weekly";
  const periodKey = periodKeyFor(q.cadence, q.id, now, tz);
  let status = q.status;
  let expiresAt = q.expiresAt;
  if (status === "completed" && recurring && q.completedPeriodKey !== periodKey) {
    status = "active";
    expiresAt = expiryFor(q.cadence, now, tz).toISOString();
  } else if (status === "active" && expiresAt && Date.parse(expiresAt) <= now.getTime()) {
    if (q.origin === "starter" && recurring) {
      // Recurring starter quests renew quietly each local period instead of disappearing for good.
      expiresAt = expiryFor(q.cadence, now, tz).toISOString();
    } else {
      status = "expired";
    }
  }
  return {
    id: q.id,
    title: q.title,
    description: q.description,
    origin: q.origin,
    cadence: q.cadence,
    difficulty: q.difficulty,
    durationMinutes: q.durationMinutes,
    sessions: q.sessions,
    attributes: q.attributes,
    specialTier: q.specialTier,
    specialLabel: q.specialTier ? SPECIAL_LABEL[q.specialTier] : undefined,
    status,
    coachNote: q.coachNote,
    verdict: q.verdict,
    createdAt: q.createdAt,
    acceptedAt: q.acceptedAt,
    expiresAt,
    completedAt: q.completedAt,
    completedPeriodKey: q.completedPeriodKey,
    xpAwarded: q.xpAwarded,
    split: q.split,
    xpPreview: computeQuestXp({ difficulty: q.difficulty, durationMinutes: q.durationMinutes, sessions: q.sessions, specialTier: q.specialTier }),
    recurring,
  };
}

export function buildAnalytics(state: GameState, now: Date): StateView["analytics"] {
  const tz = state.profile.timezone;
  const positiveByDay = new Map<string, number>();
  const netByDay = new Map<string, number>();
  for (const e of state.ledger) {
    const d = localDate(new Date(e.at), tz);
    if (e.delta > 0) positiveByDay.set(d, (positiveByDay.get(d) || 0) + e.delta);
    netByDay.set(d, (netByDay.get(d) || 0) + e.delta);
  }
  const days: DayXp[] = [];
  for (let i = 29; i >= 0; i--) {
    const date = localDate(addLocalDays(now, tz, -i), tz);
    days.push({ date, xp: positiveByDay.get(date) || 0 });
  }
  const heatmap: DayXp[] = [];
  for (let i = 83; i >= 0; i--) {
    const date = localDate(addLocalDays(now, tz, -i), tz);
    heatmap.push({ date, xp: positiveByDay.get(date) || 0 });
  }
  // cumulative net XP at the end of each of the last 30 local days
  const cumulative: DayXp[] = [];
  const minDate = days[0]?.date ?? localDate(now, tz);
  let running = 0;
  for (const e of state.ledger) {
    const d = localDate(new Date(e.at), tz);
    if (d < minDate) running += e.delta;
  }
  for (const day of days) {
    running += netByDay.get(day.date) || 0;
    cumulative.push({ date: day.date, xp: Math.max(0, running) });
  }
  const weeks: { weekKey: string; xp: number }[] = [];
  const seen = new Set<string>();
  for (let i = 0; i < 8; i++) {
    const ref = startOfLocalWeek(new Date(addLocalDays(now, tz, -7 * i)), tz);
    const key = localWeekKey(ref, tz);
    if (seen.has(key)) continue;
    seen.add(key);
    let xp = 0;
    for (const e of state.ledger) {
      if (e.delta > 0 && localWeekKey(new Date(e.at), tz) === key) xp += e.delta;
    }
    weeks.unshift({ weekKey: key, xp });
  }
  const months: { month: string; xp: number }[] = [];
  const nowParts = partsInTz(now, tz);
  for (let i = 5; i >= 0; i--) {
    const cal = new Date(Date.UTC(nowParts.year, nowParts.month - 1 - i, 1));
    const key = `${cal.getUTCFullYear()}-${String(cal.getUTCMonth() + 1).padStart(2, "0")}`;
    let xp = 0;
    for (const e of state.ledger) {
      if (e.delta <= 0) continue;
      const p = partsInTz(new Date(e.at), tz);
      if (`${p.year}-${String(p.month).padStart(2, "0")}` === key) xp += e.delta;
    }
    months.push({ month: key, xp });
  }
  const last7 = days.slice(-7).reduce((s, d) => s + d.xp, 0);
  const prev7 = days.slice(-14, -7).reduce((s, d) => s + d.xp, 0);
  const progressionRate = prev7 === 0 ? (last7 > 0 ? 100 : 0) : Math.round(((last7 - prev7) / prev7) * 100);
  return { days, weeks, months, heatmap, cumulative, progressionRate };
}

export function buildView(state: GameState, now: Date): StateView {
  const tz = state.profile.timezone;
  const today = localDate(now, tz);
  const info = levelInfo(state.totalXp);
  const achievements: AchievementView[] = ACHIEVEMENTS.map((a) => {
    const unlockedAt = state.unlocked[a.code];
    const unlocked = Boolean(unlockedAt);
    const current = state.stats[a.metric] ?? 0;
    const hidden = Boolean(a.hidden) && !unlocked;
    return {
      code: a.code,
      name: hidden ? "Hidden achievement" : a.name,
      description: hidden ? "Keep walking the path. This one reveals itself when earned." : a.description,
      tier: a.tier,
      tierLabel: RARITY_META[a.tier].label,
      color: RARITY_META[a.tier].color,
      category: a.category,
      hidden: Boolean(a.hidden),
      title: hidden ? undefined : a.title,
      chain: a.chain,
      unlocked,
      unlockedAt,
      progress: unlocked ? 1 : Math.max(0, Math.min(1, current / a.threshold)),
      goal: a.threshold,
      current,
    };
  });
  return {
    serverNow: now.toISOString(),
    profile: { ...state.profile, weeklyTargetChanges: undefined },
    level: info,
    attributes: ATTRIBUTES.map((k) => ({ key: k, ...ATTR_META[k], xp: state.xp[k], info: levelInfo(state.xp[k]) })),
    xp: state.xp,
    totalXp: state.totalXp,
    stats: state.stats,
    quests: state.questOrder.map((id) => questView(state.quests[id], now, tz)).filter(Boolean),
    proposals: [...state.proposals].reverse().slice(0, VIEW_LIMITS.proposals),
    ledger: [...state.ledger].reverse().slice(0, VIEW_LIMITS.ledger),
    activities: [...state.activities].reverse().slice(0, VIEW_LIMITS.activities),
    investigations: [...state.investigations].reverse(),
    sessions: [...state.sessions].reverse().slice(0, VIEW_LIMITS.sessions),
    coach: state.coach.slice(-VIEW_LIMITS.coach),
    achievements,
    titles: deriveTitles(state.unlocked),
    journal: state.journal,
    today: { date: today, xp: todayXpFor(state, now), roll: state.rolls[today] ?? null, weekXp: weekXpFor(state, now), weekTarget: state.profile.weeklyXpTarget, weekKey: localWeekKey(now, tz) },
    season: { name: SEASON.name, startsAt: SEASON.startsAt, endsAt: SEASON.endsAt, xp: state.stats.seasonXp, quests: state.stats.seasonQuests },
    plan: { plan: state.profile.plan, paidEnabled: process.env.ENABLE_PAID_PLANS === "true", hasPro: hasPro(state.profile, now) },
    analytics: buildAnalytics(state, now),
  };
}
