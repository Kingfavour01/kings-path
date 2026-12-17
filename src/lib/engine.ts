import { randomInt, randomUUID } from "node:crypto";
import {
  ATTRIBUTES,
  type Activity,
  type ActivityCategory,
  type AttrWeight,
  type AttributeKey,
  type Cadence,
  type CoachMessage,
  type Difficulty,
  type DomainEvent,
  type ExternalLink,
  type Investigation,
  type LedgerEntry,
  type ProposalRecord,
  type Quest,
  type ResearchSession,
  type Roll,
  type StoredEvent,
  type XpShare,
} from "./types";
import type { GameState } from "./fold";
import { deriveTitles } from "./fold";
import { ACHIEVEMENT_BY_CODE } from "./achievements";
import { computeQuestXp, splitXp, normalizeWeights, MAX_DURATION, MIN_DURATION, MAX_SESSIONS, SPECIAL_LABEL, SPECIAL_TIER_NAMES } from "./xp";
import { expiryFor, isValidTimezone, localDate, periodKeyFor } from "./time";
import { buildSpecialQuest, draftQuests, newId, reviewActivity, reviewProposal, tierForRoll, adjustQuestPlan, type ActivityInput, type ProposalInput, type RollTier } from "./review";
import { planLimits } from "./plan";

export const TIMEZONE_CHANGE_COOLDOWN_MS = 7 * 24 * 60 * 60 * 1000;

export class DomainError extends Error {
  code: string;
  status: number;
  constructor(code: string, message: string, status = 400) {
    super(message);
    this.code = code;
    this.status = status;
  }
}

function fail(code: string, message: string, status = 400): never {
  throw new DomainError(code, message, status);
}

function makeId(prefix: string): string {
  return `${prefix}-${randomUUID()}`;
}

type NewEvent = Omit<StoredEvent, "userId">;

export interface EngineOutput {
  events: NewEvent[];
  result: Record<string, unknown>;
}

function event<T extends DomainEvent["type"]>(now: Date, type: T, payload: Record<string, unknown>, actionId?: string, result?: Record<string, unknown>): NewEvent {
  const id = `${now.getTime().toString(36).padStart(9, "0")}-${makeId("ev").slice(3, 11)}`;
  return { id, at: now.toISOString(), type, actionId, result, ...payload } as unknown as NewEvent;
}

// ---------------------------------------------------------------------------
// Profile
// ---------------------------------------------------------------------------

const ANIMATIONS = ["off", "subtle", "full"];

export interface ProfilePatch {
  displayName?: string;
  timezone?: string;
  weeklyXpTarget?: number;
  soundEnabled?: boolean;
  animationIntensity?: string;
  equippedTitle?: string | null;
  pinned?: string[];
}

export function updateProfile(state: GameState, actionId: string, now: Date, raw: ProfilePatch): EngineOutput {
  const patch: Record<string, unknown> = {};
  if (raw?.displayName !== undefined) {
    const name = String(raw.displayName).trim();
    if (name.length < 1 || name.length > 40) fail("INVALID_NAME", "Display name must be 1 to 40 characters.");
    patch.displayName = name;
  }
  if (raw?.timezone !== undefined) {
    const nextTz = String(raw.timezone);
    if (!isValidTimezone(nextTz)) fail("INVALID_TIMEZONE", "That timezone is not recognised.");
    if (nextTz !== state.profile.timezone) {
      const last = state.profile.timezoneChangedAt ? Date.parse(state.profile.timezoneChangedAt) : NaN;
      if (Number.isFinite(last)) {
        const nextAt = last + TIMEZONE_CHANGE_COOLDOWN_MS;
        if (now.getTime() < nextAt) {
          const days = Math.ceil((nextAt - now.getTime()) / 86400000);
          fail("TIMEZONE_COOLDOWN", `Timezone can only be changed once every 7 days. Try again in ${days} day${days === 1 ? "" : "s"}.`, 429);
        }
      }
      patch.timezoneChangedAt = now.toISOString();
    }
    patch.timezone = nextTz;
  }
  if (raw?.weeklyXpTarget !== undefined) {
    const n = Number(raw.weeklyXpTarget);
    if (!Number.isFinite(n) || Math.round(n) !== n || n < 50 || n > 5000) fail("INVALID_TARGET", "Weekly XP target must be a whole number between 50 and 5000.");
    patch.weeklyXpTarget = n;
  }
  if (raw?.soundEnabled !== undefined) {
    if (typeof raw.soundEnabled !== "boolean") fail("INVALID_SOUND", "Sound setting must be true or false.");
    patch.soundEnabled = raw.soundEnabled;
  }
  if (raw?.animationIntensity !== undefined) {
    if (!ANIMATIONS.includes(String(raw.animationIntensity))) fail("INVALID_ANIMATION", "Animation intensity must be off, subtle or full.");
    patch.animationIntensity = raw.animationIntensity;
  }
  if (raw?.equippedTitle !== undefined) {
    if (raw.equippedTitle !== null) {
      const titles = deriveTitles(state.unlocked);
      if (!titles.some((t) => t.title === raw.equippedTitle)) fail("TITLE_LOCKED", "You can only equip titles you have earned.");
    }
    patch.equippedTitle = raw.equippedTitle;
  }
  if (raw?.pinned !== undefined) {
    if (!Array.isArray(raw.pinned)) fail("INVALID_PINNED", "Pinned achievements must be a list.");
    const unique = [...new Set(raw.pinned.map(String))];
    const maxPinned = planLimits(state.profile, now).maxPinned;
    if (unique.length > maxPinned) fail("INVALID_PINNED", `You can pin at most ${maxPinned} achievements on your plan.`);
    for (const code of unique) {
      if (!state.unlocked[code]) fail("PIN_LOCKED", "You can only pin achievements you have unlocked.");
    }
    patch.pinned = unique;
  }
  if (Object.keys(patch).length === 0) fail("EMPTY_PATCH", "Nothing to update.");
  const result = { profile: { ...state.profile, ...patch } };
  return { events: [event(now, "profile.updated", { patch }, actionId, result)], result };
}

// ---------------------------------------------------------------------------
// Quests
// ---------------------------------------------------------------------------

export function acceptQuest(state: GameState, actionId: string, now: Date, questId: string): EngineOutput {
  const q = state.quests[String(questId)];
  if (!q) fail("NOT_FOUND", "Quest not found.", 404);
  if (q.status !== "suggested") fail("NOT_SUGGESTED", "That quest has already been accepted or dismissed.", 409);
  const tz = state.profile.timezone;
  const activeCount = Object.values(state.quests).filter((x) => x.status === "active").length;
  const maxActive = planLimits(state.profile, now).maxActiveQuests;
  if (activeCount >= maxActive) fail("QUEST_LIMIT", `You can have at most ${maxActive} active quests on your plan. Complete or dismiss one first.`, 409);
  if (q.cadence === "special") {
    const today = localDate(now, tz);
    const roll = state.rolls[today];
    if (!roll || roll.questId !== q.id) fail("OMEN_EXPIRED", "That omen belonged to another day and has expired.", 409);
  }
  const acceptedAt = now.toISOString();
  const expiresAt = expiryFor(q.cadence, now, tz).toISOString();
  const periodKey = periodKeyFor(q.cadence, q.id, now, tz);
  const quest: Quest = { ...q, status: "active", acceptedAt, timezone: tz, expiresAt };
  const result = { quest };
  return { events: [event(now, "quest.accepted", { questId: q.id, acceptedAt, expiresAt, periodKey, timezone: tz }, actionId, result)], result };
}

export interface QuestEditInput {
  title?: string;
  description?: string;
  durationMinutes?: number;
  difficulty?: Difficulty;
  sessions?: number;
  attributes?: AttrWeight[];
}

export function editQuest(state: GameState, actionId: string, now: Date, questId: string, raw: QuestEditInput): EngineOutput {
  const q = state.quests[String(questId)];
  if (!q) fail("NOT_FOUND", "Quest not found.", 404);
  if (q.status !== "suggested") fail("NOT_EDITABLE", "Only suggestions can be edited before you accept them.", 409);
  if (q.origin === "starter") fail("NOT_EDITABLE", "Starter quests are fixed. Propose your own version if you want a different workload.", 409);
  const patch: QuestEditInput & { coachNote?: string } = {};
  if (raw?.title !== undefined) {
    const t = String(raw.title).trim();
    if (t.length < 4 || t.length > 80) fail("INVALID_TITLE", "Title must be 4 to 80 characters.");
    patch.title = t;
  }
  if (raw?.description !== undefined) {
    const d = String(raw.description).trim();
    if (d.length < 10 || d.length > 800) fail("INVALID_DESCRIPTION", "Description must be 10 to 800 characters.");
    patch.description = d;
  }
  if (raw?.durationMinutes !== undefined) {
    const n = Number(raw.durationMinutes);
    if (!Number.isFinite(n) || n < MIN_DURATION || n > MAX_DURATION) fail("INVALID_DURATION", `Duration must be between ${MIN_DURATION} and ${MAX_DURATION} minutes.`);
    patch.durationMinutes = Math.round(n);
  }
  if (raw?.difficulty !== undefined) {
    if (!["light", "standard", "hard", "severe", "legendary"].includes(String(raw.difficulty))) fail("INVALID_DIFFICULTY", "Unknown difficulty.");
    patch.difficulty = raw.difficulty;
  }
  if (raw?.sessions !== undefined) {
    const n = Number(raw.sessions);
    if (!Number.isFinite(n) || n < 1 || n > MAX_SESSIONS) fail("INVALID_SESSIONS", `Sessions must be between 1 and ${MAX_SESSIONS}.`);
    patch.sessions = Math.round(n);
  }
  if (raw?.attributes !== undefined) {
    const attrs = Array.isArray(raw.attributes) ? raw.attributes.filter((a) => ATTRIBUTES.includes(a.key) && Number(a.weight) > 0).slice(0, 3) : [];
    if (attrs.length === 0) fail("INVALID_ATTRIBUTES", "Pick at least one attribute.");
    patch.attributes = normalizeWeights(attrs);
  }
  if (Object.keys(patch).length === 0) fail("EMPTY_PATCH", "Nothing to change.");
  const candidate = { ...q, ...patch };
  const adjusted = adjustQuestPlan({
    cadence: candidate.cadence,
    difficulty: candidate.difficulty,
    durationMinutes: candidate.durationMinutes,
    sessions: candidate.sessions,
    description: candidate.description,
  });
  if (
    adjusted.difficulty !== candidate.difficulty ||
    adjusted.durationMinutes !== candidate.durationMinutes ||
    adjusted.sessions !== candidate.sessions
  ) {
    patch.difficulty = adjusted.difficulty;
    patch.durationMinutes = adjusted.durationMinutes;
    patch.sessions = adjusted.sessions;
    if (adjusted.notes.length > 0) {
      patch.coachNote = [q.coachNote, `Adjusted on edit so the reward still matches the workload: ${adjusted.notes.join(" ")}`].filter(Boolean).join(" ");
    }
  }
  const quest = { ...q, ...patch };
  const result = { quest };
  return { events: [event(now, "quest.edited", { questId: q.id, patch }, actionId, result)], result };
}

export function dismissQuest(state: GameState, actionId: string, now: Date, questId: string): EngineOutput {
  const q = state.quests[String(questId)];
  if (!q) fail("NOT_FOUND", "Quest not found.", 404);
  if (q.status !== "suggested") fail("NOT_DISMISSIBLE", "Only suggestions can be dismissed.", 409);
  const result = { questId: q.id, dismissed: true };
  return { events: [event(now, "quest.dismissed", { questId: q.id }, actionId, result)], result };
}

export function completeQuest(state: GameState, actionId: string, now: Date, questId: string, sessionsDone?: number): EngineOutput {
  const q = state.quests[String(questId)];
  if (!q) fail("NOT_FOUND", "Quest not found.", 404);
  const tz = q.timezone || state.profile.timezone;
  const periodKey = periodKeyFor(q.cadence, q.id, now, tz);
  const recurringStarter = q.origin === "starter" && (q.cadence === "daily" || q.cadence === "weekly");
  if (q.status === "active") {
    if (q.expiresAt && Date.parse(q.expiresAt) <= now.getTime() && !recurringStarter) {
      fail("EXPIRED", "This quest has expired. Claim it inside its window.", 409);
    }
    if (recurringStarter && q.completedPeriodKey === periodKey) {
      fail("ALREADY_COMPLETED", q.cadence === "daily" ? "This daily quest is already done for today. It returns next local day." : "This weekly quest is already done for this week. It returns next local week.", 409);
    }
  } else if (q.status === "completed" && (q.cadence === "daily" || q.cadence === "weekly")) {
    if (q.completedPeriodKey === periodKey) {
      fail("ALREADY_COMPLETED", q.cadence === "daily" ? "This daily quest is already done for today. It returns next local day." : "This weekly quest is already done for this week. It returns next local week.", 409);
    }
  } else if (q.status === "suggested") {
    fail("NOT_ACCEPTED", "Accept the quest before completing it.", 409);
  } else {
    fail("NOT_ACTIVE", "This quest is no longer active.", 409);
  }
  let sessions = q.sessions;
  if (sessionsDone !== undefined) {
    const n = Number(sessionsDone);
    if (!Number.isFinite(n) || n < 1) fail("INVALID_SESSIONS", "Sessions done must be at least 1.");
    sessions = Math.max(1, Math.min(q.sessions, Math.round(n)));
  }
  const xp = computeQuestXp({ difficulty: q.difficulty, durationMinutes: q.durationMinutes, sessions, specialTier: q.specialTier });
  const split = splitXp(xp, q.attributes);
  const completedAt = now.toISOString();
  const entries: LedgerEntry[] = split.map((s, i) => ({
    id: makeId("led"),
    at: completedAt,
    kind: "quest",
    refId: q.id,
    attribute: s.attribute,
    delta: s.amount,
    note: `Quest: ${q.title}`,
    actionId: `${actionId}#${i}`,
  }));
  const result = { questId: q.id, xpAwarded: xp, split, sessionsCounted: sessions, periodKey };
  const quest: Quest = { ...q, status: "completed", completedAt, completedPeriodKey: periodKey, xpAwarded: xp, split };
  return {
    events: [event(now, "quest.completed", { questId: q.id, completedAt, periodKey, xpAwarded: xp, split, entries, quest }, actionId, result)],
    result,
  };
}

export function proposeQuest(state: GameState, actionId: string, now: Date, input: ProposalInput): EngineOutput {
  const tz = state.profile.timezone;
  const today = localDate(now, tz);
  const todayCount = state.proposals.filter((p) => localDate(new Date(p.at), tz) === today).length;
  if (todayCount >= 20) fail("RATE_LIMIT", "You have reached 20 quest proposals today. Rest and return tomorrow.", 429);
  const { proposal, quest } = reviewProposal(state, actionId, now, input);
  const result: Record<string, unknown> = { proposal, quest: quest ?? null, verdict: proposal.verdict, coachNote: proposal.coachNote };
  // One action writes exactly one event: the proposal and any approved quest are stored together or not at all.
  return { events: [event(now, "quest.proposed", { proposal, suggestedQuests: quest ? [quest] : [] }, actionId, result)], result };
}

export function draftCoachQuests(state: GameState, actionId: string, now: Date): EngineOutput {
  const tz = state.profile.timezone;
  const today = localDate(now, tz);
  const existing = Object.values(state.quests).filter((q) => q.origin === "coach" && localDate(new Date(q.createdAt), tz) === today).length;
  const maxDrafts = planLimits(state.profile, now).coachDraftsPerDay;
  if (existing >= maxDrafts) fail("DRAFT_LIMIT", `The Coach has already drafted ${maxDrafts} quests for you today. Accept, edit or dismiss them first.`, 429);
  const quests = draftQuests(state, now, maxDrafts - existing);
  if (quests.length === 0) fail("NO_DRAFTS", "No new drafts available right now.", 409);
  // One action writes exactly one event carrying every drafted quest, so a crash can never store only half a batch.
  const result = { quests };
  return { events: [event(now, "quests.drafted", { quests }, actionId, result)], result };
}

// ---------------------------------------------------------------------------
// Daily omen roll
// ---------------------------------------------------------------------------

export function drawOmen(state: GameState, actionId: string, now: Date, rng: () => number = () => randomInt(1_000_000)): EngineOutput {
  const tz = state.profile.timezone;
  const today = localDate(now, tz);
  const existing = state.rolls[today];
  if (existing) {
    // Once per user per local day. A second request returns the stored roll and awards nothing.
    return { events: [], result: { roll: existing, quest: existing.questId ? state.quests[existing.questId] ?? null : null, tier: existing.tier, replayed: true, alreadyDrawn: true } };
  }
  const n = Math.min(999_999, Math.max(0, Math.floor(rng())));
  const tier: RollTier = tierForRoll(n);
  const omenList = OMENS_BY_TIER[tier];
  const omen = omenList[Math.floor(now.getTime() / 60000) % omenList.length];
  let quest: Quest | undefined;
  if (tier !== "none") {
    const expiresAt = expiryFor("special", now, tz).toISOString();
    quest = buildSpecialQuest(tier, now, tz, expiresAt);
  }
  const roll: Roll = { localDate: today, tier, rolledAt: now.toISOString(), questId: quest?.id, omen };
  const result = { roll, quest: quest ?? null, tier, label: tier === "none" ? "No omen" : SPECIAL_LABEL[tier] };
  return { events: [event(now, "roll.drawn", { roll, quest }, actionId, result)], result };
}

const OMENS_BY_TIER: Record<RollTier, string[]> = {
  none: ["The day is quiet. No omen today. The path is the same as yesterday: steady, ordinary, yours.", "No sign in the sky. That is fine. Most of the work is done on days like this.", "The forge is cold today. Keep your ordinary commitments. The fire returns when it returns."],
  special: ["A spark jumps from the anvil. A special burden is offered to you today.", "The ember glows brighter than usual. Something extra is asked of you."],
  legendary: ["The iron sings. A legendary task has crossed your path. Few days carry this weight.", "A rare omen. The stories will not remember today, but your ledger will."],
  mythic: ["The room feels heavier and clearer at once. A mythic quest has chosen you."],
  god: ["A Quest From God. One in ten thousand days. Do not boast about it. Carry it."],
};

// ---------------------------------------------------------------------------
// Activity review
// ---------------------------------------------------------------------------

export function logActivity(state: GameState, actionId: string, now: Date, input: ActivityInput): EngineOutput {
  const tz = state.profile.timezone;
  const today = localDate(now, tz);
  const todayCount = state.activities.filter((a) => localDate(new Date(a.at), tz) === today).length;
  if (todayCount >= 25) fail("RATE_LIMIT", "You have reached 25 activity reviews today. Come back tomorrow.", 429);
  const { activity, entries } = reviewActivity(state, actionId, now, input);
  const result = { activity, xpAwarded: activity.xpAwarded, verdict: activity.verdict };
  return { events: [event(now, "activity.reviewed", { activity, entries }, actionId, result)], result };
}

// ---------------------------------------------------------------------------
// Research
// ---------------------------------------------------------------------------

export function createInvestigation(state: GameState, actionId: string, now: Date, raw: { title: string; question: string }): EngineOutput {
  if (state.investigations.length >= 200) fail("LIMIT", "You have reached 200 investigations. Conclude or archive some first.", 409);
  const title = String(raw?.title ?? "").trim().slice(0, 100);
  const question = String(raw?.question ?? "").trim().slice(0, 500);
  if (title.length < 3) fail("INVALID_TITLE", "Give the investigation a title of at least 3 characters.");
  if (question.length < 8) fail("INVALID_QUESTION", "Write the question you want to answer, at least 8 characters.");
  const investigation: Investigation = {
    id: makeId("inv"),
    title,
    question,
    status: "open",
    createdAt: now.toISOString(),
    externalLinks: [],
  };
  const result = { investigation };
  return { events: [event(now, "research.created", { investigation }, actionId, result)], result };
}

export function addResearchLink(state: GameState, actionId: string, now: Date, investigationId: string, raw: { url: string; label?: string }): EngineOutput {
  const inv = state.investigations.find((i) => i.id === String(investigationId));
  if (!inv) fail("NOT_FOUND", "Investigation not found.", 404);
  if (inv.status === "concluded" || inv.status === "abandoned") fail("CLOSED", "This investigation is closed. Reopen it by creating a new one.", 409);
  if (inv.externalLinks.length >= 20) fail("LIMIT", "An investigation can hold at most 20 external links.", 409);
  let url: URL;
  try {
    url = new URL(String(raw?.url ?? ""));
  } catch {
    fail("INVALID_URL", "Enter a complete http or https link.");
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") fail("INVALID_URL", "Only http and https links are allowed.");
  if (url.href.length > 2000) fail("INVALID_URL", "That link is too long.");
  const label = (String(raw?.label ?? "").trim() || url.hostname).slice(0, 100);
  const link: ExternalLink = { id: makeId("lnk"), url: url.href, label, addedAt: now.toISOString() };
  const result = { link, investigationId: inv.id };
  return { events: [event(now, "research.link_added", { investigationId: inv.id, link }, actionId, result)], result };
}

export const RESEARCH_DAILY_XP_CAP = 120;
export const RESEARCH_SESSION_CAP = 60;
export const RESEARCH_CONCLUDE_BONUS = 25;

export function logResearchSession(state: GameState, actionId: string, now: Date, investigationId: string, raw: { minutes: number; notes?: string }): EngineOutput {
  const inv = state.investigations.find((i) => i.id === String(investigationId));
  if (!inv) fail("NOT_FOUND", "Investigation not found.", 404);
  if (inv.status === "concluded" || inv.status === "abandoned") fail("CLOSED", "This investigation is closed. Start a new one to keep researching.", 409);
  const minutes = Number(raw?.minutes);
  if (!Number.isFinite(minutes) || Math.round(minutes) !== minutes || minutes < 10 || minutes > 180) {
    fail("INVALID_MINUTES", "Research sessions must be a whole number of minutes between 10 and 180.");
  }
  const notes = String(raw?.notes ?? "").trim().slice(0, 1000);
  const tz = state.profile.timezone;
  const today = localDate(now, tz);
  const todayXp = state.sessions.filter((s) => s.localDate === today).reduce((s, x) => s + x.xpAwarded, 0);
  const remaining = Math.max(0, RESEARCH_DAILY_XP_CAP - todayXp);
  const xp = Math.min(RESEARCH_SESSION_CAP, Math.round(minutes / 3), remaining);
  const session: ResearchSession = {
    id: makeId("rs"),
    investigationId: inv.id,
    at: now.toISOString(),
    localDate: today,
    minutes,
    notes,
    xpAwarded: xp,
    actionId,
  };
  const entries: LedgerEntry[] = xp > 0
    ? [{ id: makeId("led"), at: now.toISOString(), kind: "research", refId: session.id, attribute: "KNO", delta: xp, note: `Research: ${inv.title}`, actionId: `${actionId}#0` }]
    : [];
  const investigation: Investigation = inv.status === "open" ? { ...inv, status: "active" } : inv;
  const result = { session, xpAwarded: xp, dailyCapReached: xp === 0 && remaining === 0, investigation };
  return { events: [event(now, "research.session", { session, entries, investigation }, actionId, result)], result };
}

export function concludeInvestigation(state: GameState, actionId: string, now: Date, investigationId: string): EngineOutput {
  const inv = state.investigations.find((i) => i.id === String(investigationId));
  if (!inv) fail("NOT_FOUND", "Investigation not found.", 404);
  if (inv.status === "concluded") fail("ALREADY_CONCLUDED", "That investigation is already concluded.", 409);
  const hasSession = state.sessions.some((s) => s.investigationId === inv.id);
  if (!hasSession) fail("NEEDS_SESSION", "Log at least one research session before concluding an investigation.", 409);
  const bonus = RESEARCH_CONCLUDE_BONUS;
  const entries: LedgerEntry[] = [{ id: makeId("led"), at: now.toISOString(), kind: "research_bonus", refId: inv.id, attribute: "KNO", delta: bonus, note: `Investigation concluded: ${inv.title}`, actionId: `${actionId}#0` }];
  const concludedAt = now.toISOString();
  const investigation: Investigation = { ...inv, status: "concluded", concludedAt };
  const result = { investigation, bonusXp: bonus };
  return { events: [event(now, "research.concluded", { investigationId: inv.id, concludedAt, bonusXp: bonus, entries, investigation }, actionId, result)], result };
}

// ---------------------------------------------------------------------------
// Achievement journal
// ---------------------------------------------------------------------------

export function journalAchievement(state: GameState, actionId: string, now: Date, code: string, rawNote: string): EngineOutput {
  const def = ACHIEVEMENT_BY_CODE[String(code)];
  if (!def) fail("NOT_FOUND", "Unknown achievement.", 404);
  if (!state.unlocked[def.code]) fail("LOCKED", "You can only journal achievements you have unlocked.", 409);
  const existing = state.journal[def.code] || [];
  if (existing.length >= 20) fail("LIMIT", "This achievement journal already has 20 notes.", 409);
  const note = String(rawNote ?? "").trim().slice(0, 500);
  if (note.length < 2) fail("INVALID_NOTE", "Write a short note first.");
  const result = { code: def.code, note, at: now.toISOString() };
  return { events: [event(now, "achievement.journaled", { code: def.code, note }, actionId, result)], result };
}

// ---------------------------------------------------------------------------
// Coach chat
// ---------------------------------------------------------------------------

export const COACH_HOURLY_LIMIT = 30;

export function precheckCoachChat(state: GameState, now: Date, message: string): string {
  const text = String(message ?? "").trim();
  if (text.length < 1 || text.length > 1000) fail("INVALID_MESSAGE", "Message must be 1 to 1000 characters.");
  const hourAgo = now.getTime() - 3600000;
  const recent = state.coach.filter((m) => m.role === "user" && Date.parse(m.at) >= hourAgo).length;
  if (recent >= COACH_HOURLY_LIMIT) fail("RATE_LIMIT", "You have reached 30 Coach messages this hour. Take a breath and return later.", 429);
  return text;
}

export function coachChatEvents(state: GameState, actionId: string, now: Date, text: string, reply: string, provider: string): EngineOutput {
  const userMessage: CoachMessage = { id: makeId("m"), role: "user", content: text, at: now.toISOString() };
  const replyMessage: CoachMessage = { id: makeId("m"), role: "assistant", content: reply.slice(0, 2000), at: now.toISOString() };
  const result = { userMessage, reply: replyMessage, provider };
  return { events: [event(now, "coach.chat", { userMessage, reply: replyMessage }, actionId, result)], result };
}

// ---------------------------------------------------------------------------
// Ledger corrections
// ---------------------------------------------------------------------------

/** Corrections never edit or delete a ledger entry; they append a negative reversal. */
export function reverseLedgerEntry(state: GameState, actionId: string, now: Date, entryId: string, reason: string): EngineOutput {
  const original = state.ledger.find((e) => e.id === String(entryId));
  if (!original) fail("NOT_FOUND", "Ledger entry not found.", 404);
  if (original.kind === "reversal" || original.delta <= 0) fail("INVALID_REVERSAL", "Only positive original entries can be reversed.");
  if (state.ledger.some((e) => e.kind === "reversal" && e.refId === original.id)) fail("ALREADY_REVERSED", "This entry has already been reversed.", 409);
  const entry: LedgerEntry = {
    id: makeId("rev"),
    at: now.toISOString(),
    kind: "reversal",
    refId: original.id,
    attribute: original.attribute,
    delta: -original.delta,
    note: `Reversal: ${String(reason ?? "").slice(0, 160) || "correction"}`,
    actionId: `${actionId}#0`,
  };
  const result = { entry };
  return { events: [event(now, "ledger.reversal", { entry }, actionId, result)], result };
}

// ---------------------------------------------------------------------------
// Special roll helpers re-exported for the UI
// ---------------------------------------------------------------------------

export { SPECIAL_TIER_NAMES };
export type { ActivityCategory };
