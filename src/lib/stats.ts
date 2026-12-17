import { ATTRIBUTES, type Activity, type AttributeKey, type Investigation, type JournalEntry, type LedgerEntry, type Quest, type ResearchSession, type Roll } from "./types";
import { levelForXp } from "./leveling";
import { localDate, localHour, localWeekKey } from "./time";
import { SEASON } from "./achievements";

export interface StatsInput {
  ledger: LedgerEntry[];
  activities: Activity[];
  sessions: ResearchSession[];
  investigations: Investigation[];
  quests: Quest[];
  rolls: Roll[];
  journal: Record<string, JournalEntry[]>;
  weeklyXpTarget: number;
  weeklyTargetChanges?: { at: string; target: number }[];
  timezone: string;
  now: Date;
}

export interface Stats {
  [key: string]: number;
  questsCompleted: number;
  dailyCompleted: number;
  weeklyCompleted: number;
  longTermCompleted: number;
  challengeCompleted: number;
  specialCompleted: number;
  godCompleted: number;
  mythicCompleted: number;
  legendaryCompleted: number;
  totalXp: number;
  xpCONF: number;
  xpSTR: number;
  xpSKL: number;
  xpKNO: number;
  xpCHA: number;
  levelOverall: number;
  levelCONF: number;
  levelSTR: number;
  levelSKL: number;
  levelKNO: number;
  levelCHA: number;
  attrsAtLevel5: number;
  attrsAtLevel10: number;
  attrsTouched: number;
  activitiesLogged: number;
  activitiesApproved: number;
  activitiesAdjusted: number;
  researchSessions: number;
  researchMinutes: number;
  investigationsConcluded: number;
  currentStreak: number;
  longestStreak: number;
  activeDays: number;
  earlyCompletions: number;
  nightCompletions: number;
  journalEntries: number;
  proposalsAccepted: number;
  specialRolls: number;
  rareRolls: number;
  seasonXp: number;
  seasonQuests: number;
  weeksHitTarget: number;
  comebacks: number;
}

export function xpByAttribute(ledger: LedgerEntry[]): Record<AttributeKey, number> {
  const out = { CONF: 0, STR: 0, SKL: 0, KNO: 0, CHA: 0 } as Record<AttributeKey, number>;
  for (const e of ledger) {
    if (e.attribute in out) out[e.attribute] += e.delta;
  }
  for (const k of ATTRIBUTES) out[k] = Math.max(0, out[k]);
  return out;
}

export function computeStats(input: StatsInput): Stats {
  const xp = xpByAttribute(input.ledger);
  const totalXp = Math.max(0, input.ledger.reduce((s, e) => s + e.delta, 0));
  const levels = Object.fromEntries(ATTRIBUTES.map((k) => [k, levelForXp(xp[k])])) as Record<AttributeKey, number>;

  const completed = input.quests.filter((q) => q.status === "completed" && typeof q.completedAt === "string");
  const completedBy = (cadence: string) => completed.filter((q) => q.cadence === cadence).length;

  // Active days come from positive ledger entries, bucketed by the user's local date.
  const daySet = new Set<string>();
  const weekXp = new Map<string, number>();
  const weekLastAt = new Map<string, number>();
  let seasonXp = 0;
  const seasonStart = Date.parse(SEASON.startsAt);
  const seasonEnd = Date.parse(SEASON.endsAt);
  for (const e of input.ledger) {
    if (e.delta <= 0) continue;
    const d = new Date(e.at);
    const day = localDate(d, input.timezone);
    daySet.add(day);
    const wk = localWeekKey(d, input.timezone);
    weekXp.set(wk, (weekXp.get(wk) || 0) + e.delta);
    const prevAt = weekLastAt.get(wk);
    if (prevAt === undefined || d.getTime() > prevAt) weekLastAt.set(wk, d.getTime());
    const t = d.getTime();
    if (t >= seasonStart && t <= seasonEnd) seasonXp += e.delta;
  }
  const days = [...daySet].sort();
  let longest = 0;
  let run = 0;
  let prev: number | null = null;
  let comebacks = 0;
  for (const d of days) {
    const t = Date.parse(`${d}T00:00:00Z`);
    if (prev !== null) {
      const diff = Math.round((t - prev) / 86400000);
      if (diff === 1) run += 1;
      else {
        if (diff >= 4) comebacks += 1;
        run = 1;
      }
    } else run = 1;
    longest = Math.max(longest, run);
    prev = t;
  }
  // Current streak: alive if the last active day is today or yesterday locally.
  let currentStreak = 0;
  if (days.length > 0) {
    const today = localDate(input.now, input.timezone);
    const yesterday = localDate(new Date(input.now.getTime() - 86400000), input.timezone);
    const last = days[days.length - 1];
    if (last === today || last === yesterday) {
      currentStreak = 1;
      let cursor = Date.parse(`${last}T00:00:00Z`);
      for (let i = days.length - 2; i >= 0; i--) {
        const t = Date.parse(`${days[i]}T00:00:00Z`);
        if (Math.round((cursor - t) / 86400000) === 1) {
          currentStreak += 1;
          cursor = t;
        } else break;
      }
    }
  }

  let earlyCompletions = 0;
  let nightCompletions = 0;
  for (const q of completed) {
    const h = localHour(new Date(q.completedAt as string), input.timezone);
    if (h < 7) earlyCompletions += 1;
    if (h >= 22) nightCompletions += 1;
  }

  const approvedActivities = input.activities.filter((a) => (a.verdict === "approved" || a.verdict === "adjusted") && a.xpAwarded > 0);
  const targetChanges = [...(input.weeklyTargetChanges ?? [])].sort((a, b) => Date.parse(a.at) - Date.parse(b.at));
  const targetForWeek = (wk: string): number => {
    const at = weekLastAt.get(wk);
    if (at === undefined) return input.weeklyXpTarget;
    if (targetChanges.length === 0) return input.weeklyXpTarget;
    let target = targetChanges[0].target;
    for (const c of targetChanges) {
      if (Date.parse(c.at) <= at) target = c.target;
      else break;
    }
    return target;
  };
  const weeksHitTarget = [...weekXp.entries()].filter(([wk, v]) => v >= targetForWeek(wk)).length;
  const attrsAtLevel = (n: number) => ATTRIBUTES.filter((k) => levels[k] >= n).length;

  return {
    questsCompleted: completed.length,
    dailyCompleted: completedBy("daily"),
    weeklyCompleted: completedBy("weekly"),
    longTermCompleted: completedBy("long_term"),
    challengeCompleted: completedBy("challenge"),
    specialCompleted: completedBy("special"),
    godCompleted: completed.filter((q) => q.cadence === "special" && q.specialTier === "god").length,
    mythicCompleted: completed.filter((q) => q.cadence === "special" && q.specialTier === "mythic").length,
    legendaryCompleted: completed.filter((q) => q.cadence === "special" && q.specialTier === "legendary").length,
    totalXp,
    xpCONF: xp.CONF,
    xpSTR: xp.STR,
    xpSKL: xp.SKL,
    xpKNO: xp.KNO,
    xpCHA: xp.CHA,
    levelOverall: levelForXp(totalXp),
    levelCONF: levels.CONF,
    levelSTR: levels.STR,
    levelSKL: levels.SKL,
    levelKNO: levels.KNO,
    levelCHA: levels.CHA,
    attrsAtLevel5: attrsAtLevel(5),
    attrsAtLevel10: attrsAtLevel(10),
    attrsTouched: ATTRIBUTES.filter((k) => xp[k] > 0).length,
    activitiesLogged: input.activities.length,
    activitiesApproved: approvedActivities.length,
    activitiesAdjusted: input.activities.filter((a) => a.verdict === "adjusted").length,
    researchSessions: input.sessions.length,
    researchMinutes: input.sessions.reduce((s, x) => s + x.minutes, 0),
    investigationsConcluded: input.investigations.filter((i) => i.status === "concluded").length,
    currentStreak,
    longestStreak: longest,
    activeDays: days.length,
    earlyCompletions,
    nightCompletions,
    journalEntries: Object.values(input.journal).reduce((s, arr) => s + arr.length, 0),
    proposalsAccepted: completed.filter((q) => q.origin === "proposal").length,
    specialRolls: input.rolls.filter((r) => r.tier !== "none").length,
    rareRolls: input.rolls.filter((r) => r.tier === "legendary" || r.tier === "mythic" || r.tier === "god").length,
    seasonXp,
    seasonQuests: completed.filter((q) => {
      const t = Date.parse(q.completedAt as string);
      return t >= seasonStart && t <= seasonEnd;
    }).length,
    weeksHitTarget,
    comebacks,
  };
}
