import { ATTRIBUTES, type ActionResult, type AttributeKey, type CoachMessage, type DomainEvent, type JournalEntry, type LedgerEntry, type Profile, type Quest, type StoredEvent } from "./types";
import { ACHIEVEMENTS } from "./achievements";
import { computeStats, xpByAttribute, type Stats } from "./stats";
import { normalizeWeights } from "./xp";

export interface GameState {
  userId: string;
  profile: Profile;
  quests: Record<string, Quest>;
  questOrder: string[];
  proposals: import("./types").ProposalRecord[];
  ledger: LedgerEntry[];
  activities: import("./types").Activity[];
  investigations: import("./types").Investigation[];
  sessions: import("./types").ResearchSession[];
  rolls: Record<string, import("./types").Roll>;
  coach: CoachMessage[];
  journal: Record<string, JournalEntry[]>;
  actions: Record<string, ActionResult>;
  unlocked: Record<string, string>;
  stats: Stats;
  xp: Record<AttributeKey, number>;
  totalXp: number;
}

export const DEFAULT_WEEKLY_TARGET = 300;

export function emptyProfile(at: string): Profile {
  return {
    displayName: "",
    timezone: "UTC",
    weeklyXpTarget: DEFAULT_WEEKLY_TARGET,
    soundEnabled: true,
    animationIntensity: "subtle",
    equippedTitle: null,
    pinned: [],
    createdAt: at,
    plan: "free",
    proUntil: null,
  };
}

function baseState(userId: string, at: string): GameState {
  const profile = emptyProfile(at);
  return {
    userId,
    profile,
    quests: {},
    questOrder: [],
    proposals: [],
    ledger: [],
    activities: [],
    investigations: [],
    sessions: [],
    rolls: {},
    coach: [],
    journal: {},
    actions: {},
    unlocked: {},
    stats: computeStats({
      ledger: [],
      activities: [],
      sessions: [],
      investigations: [],
      quests: [],
      rolls: [],
      journal: {},
      weeklyXpTarget: profile.weeklyXpTarget,
      timezone: profile.timezone,
      now: new Date(at),
    }),
    xp: { CONF: 0, STR: 0, SKL: 0, KNO: 0, CHA: 0 },
    totalXp: 0,
  };
}

function refreshDerived(state: GameState, now: Date): void {
  state.xp = xpByAttribute(state.ledger);
  state.totalXp = Math.max(0, state.ledger.reduce((s, e) => s + e.delta, 0));
  state.stats = computeStats({
    ledger: state.ledger,
    activities: state.activities,
    sessions: state.sessions,
    investigations: state.investigations,
    quests: Object.values(state.quests),
    rolls: Object.values(state.rolls),
    journal: state.journal,
    weeklyXpTarget: state.profile.weeklyXpTarget,
    weeklyTargetChanges: state.profile.weeklyTargetChanges ?? [],
    timezone: state.profile.timezone,
    now,
  });
}

function addSuggestedQuest(state: GameState, quest: Quest): void {
  if (state.quests[quest.id]) return;
  state.quests[quest.id] = { ...quest, attributes: normalizeWeights(quest.attributes) };
  state.questOrder.push(quest.id);
}

function applyEvent(state: GameState, ev: DomainEvent): boolean {
  switch (ev.type) {
    case "profile.updated": {
      const p = ev.patch;
      if (typeof p.displayName === "string") state.profile.displayName = p.displayName;
      if (typeof p.timezone === "string") state.profile.timezone = p.timezone;
      if (typeof p.timezoneChangedAt === "string") state.profile.timezoneChangedAt = p.timezoneChangedAt;
      if (typeof p.weeklyXpTarget === "number") {
        if (p.weeklyXpTarget !== state.profile.weeklyXpTarget) {
          const changes = state.profile.weeklyTargetChanges ?? (state.profile.weeklyTargetChanges = []);
          if (changes.length === 0) changes.push({ at: state.profile.createdAt, target: state.profile.weeklyXpTarget });
          changes.push({ at: ev.at, target: p.weeklyXpTarget });
        }
        state.profile.weeklyXpTarget = p.weeklyXpTarget;
      }
      if (typeof p.soundEnabled === "boolean") state.profile.soundEnabled = p.soundEnabled;
      if (p.animationIntensity) state.profile.animationIntensity = p.animationIntensity;
      if (p.equippedTitle !== undefined) state.profile.equippedTitle = p.equippedTitle;
      if (Array.isArray(p.pinned)) state.profile.pinned = p.pinned;
      return false;
    }
    case "quest.suggested": {
      addSuggestedQuest(state, ev.quest);
      return false;
    }
    case "quest.accepted": {
      const q = state.quests[ev.questId];
      if (q && q.status === "suggested") {
        q.status = "active";
        q.acceptedAt = ev.acceptedAt;
        q.expiresAt = ev.expiresAt;
        if (typeof ev.timezone === "string") q.timezone = ev.timezone;
      }
      return false;
    }
    case "quest.edited": {
      const q = state.quests[ev.questId];
      if (q && q.status === "suggested") {
        const patch = ev.patch;
        if (typeof patch.title === "string") q.title = patch.title;
        if (typeof patch.description === "string") q.description = patch.description;
        if (typeof patch.durationMinutes === "number") q.durationMinutes = patch.durationMinutes;
        if (patch.difficulty) q.difficulty = patch.difficulty;
        if (typeof patch.sessions === "number") q.sessions = patch.sessions;
        if (Array.isArray(patch.attributes)) q.attributes = normalizeWeights(patch.attributes);
        if (typeof patch.coachNote === "string") q.coachNote = patch.coachNote;
      }
      return false;
    }
    case "quest.dismissed": {
      const q = state.quests[ev.questId];
      if (q && q.status === "suggested") q.status = "dismissed";
      return false;
    }
    case "quest.completed": {
      const q = state.quests[ev.questId];
      const recurring = q && (q.cadence === "daily" || q.cadence === "weekly");
      const reopen = q && q.status === "completed" && recurring && q.completedPeriodKey !== ev.periodKey;
      if (q && (q.status === "active" || reopen)) {
        q.status = "completed";
        q.completedAt = ev.completedAt;
        q.completedPeriodKey = ev.periodKey;
        q.xpAwarded = ev.xpAwarded;
        q.split = ev.split;
        state.ledger.push(...ev.entries);
        return true;
      }
      return false;
    }
    case "quest.proposed": {
      state.proposals.push(ev.proposal);
      // Newer events carry the Coach-approved quest in the same event so one action is always one stored event.
      for (const quest of ev.suggestedQuests ?? []) addSuggestedQuest(state, quest);
      return false;
    }
    case "quests.drafted": {
      for (const quest of ev.quests ?? []) addSuggestedQuest(state, quest);
      return false;
    }
    case "activity.reviewed": {
      const aid = ev.activity.actionId;
      if (state.activities.some((a) => a.id === ev.activity.id || (aid && a.actionId === aid))) return false;
      state.activities.push(ev.activity);
      state.ledger.push(...ev.entries);
      return ev.entries.length > 0;
    }
    case "research.created": {
      if (!state.investigations.some((i) => i.id === ev.investigation.id)) state.investigations.push(ev.investigation);
      return false;
    }
    case "research.link_added": {
      const inv = state.investigations.find((i) => i.id === ev.investigationId);
      if (inv && inv.externalLinks.length < 20 && !inv.externalLinks.some((l) => l.id === ev.link.id)) inv.externalLinks.push(ev.link);
      return false;
    }
    case "research.session": {
      const sid = ev.session.actionId;
      if (state.sessions.some((s) => s.id === ev.session.id || (sid && s.actionId === sid))) return false;
      state.sessions.push(ev.session);
      const inv = state.investigations.find((i) => i.id === ev.session.investigationId);
      if (inv && inv.status === "open") inv.status = "active";
      state.ledger.push(...ev.entries);
      return ev.entries.length > 0;
    }
    case "research.concluded": {
      const inv = state.investigations.find((i) => i.id === ev.investigationId);
      if (inv && inv.status !== "concluded") {
        inv.status = "concluded";
        inv.concludedAt = ev.concludedAt;
        state.ledger.push(...ev.entries);
        return ev.entries.length > 0;
      }
      return false;
    }
    case "roll.drawn": {
      if (state.rolls[ev.roll.localDate]) return false;
      state.rolls[ev.roll.localDate] = ev.roll;
      if (ev.quest && !state.quests[ev.quest.id]) {
        state.quests[ev.quest.id] = { ...ev.quest, attributes: normalizeWeights(ev.quest.attributes) };
        state.questOrder.push(ev.quest.id);
      }
      return true;
    }
    case "achievement.journaled": {
      const list = state.journal[ev.code] || (state.journal[ev.code] = []);
      if (!list.some((j) => j.at === ev.at && j.note === ev.note)) list.push({ note: ev.note, at: ev.at });
      return true;
    }
    case "coach.chat": {
      if (state.coach.some((m) => m.id === ev.userMessage.id)) return false;
      state.coach.push(ev.userMessage, ev.reply);
      return false;
    }
    case "ledger.reversal": {
      if (state.ledger.some((e) => e.kind === "reversal" && e.refId === ev.entry.refId)) return false;
      state.ledger.push(ev.entry);
      return false;
    }
    default:
      return false;
  }
}

/**
 * Deterministic fold of a user's append-only event stream. Achievements are
 * evaluated after every event and unlock once; a code is never removed.
 */
export function fold(userId: string, events: StoredEvent[], now: Date = new Date()): GameState {
  // Events are folded in append order, exactly as the store returns them.
  const ordered = [...events];
  const firstAt = ordered[0]?.at ?? now.toISOString();
  const state = baseState(userId, firstAt);
  for (const ev of ordered) {
    if (ev.actionId && !state.actions[ev.actionId]) {
      state.actions[ev.actionId] = { type: ev.type, at: ev.at, result: ev.result ?? {} };
    }
    const dirty = applyEvent(state, ev);
    if (dirty) {
      refreshDerived(state, new Date(ev.at));
      for (const def of ACHIEVEMENTS) {
        if (state.unlocked[def.code]) continue;
        if ((state.stats[def.metric] ?? 0) >= def.threshold) state.unlocked[def.code] = ev.at;
      }
    }
  }
  refreshDerived(state, now);
  // Reconcile achievements with final stats (covers profile-dependent metrics).
  for (const def of ACHIEVEMENTS) {
    if (!state.unlocked[def.code] && (state.stats[def.metric] ?? 0) >= def.threshold) {
      state.unlocked[def.code] = now.toISOString();
    }
  }
  return state;
}

export function deriveTitles(unlocked: Record<string, string>): { code: string; title: string }[] {
  return ACHIEVEMENTS.filter((a) => a.title && unlocked[a.code]).map((a) => ({ code: a.code, title: a.title as string }));
}

export function ledgerSumByAttr(ledger: LedgerEntry[]): Record<AttributeKey, number> {
  const out = { CONF: 0, STR: 0, SKL: 0, KNO: 0, CHA: 0 } as Record<AttributeKey, number>;
  for (const k of ATTRIBUTES) out[k] = 0;
  for (const e of ledger) out[e.attribute] = (out[e.attribute] ?? 0) + e.delta;
  return out;
}
