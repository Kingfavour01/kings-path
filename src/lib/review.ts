import { randomUUID } from "node:crypto";
import type { Activity, ActivityCategory, AttrWeight, AttributeKey, Cadence, Difficulty, LedgerEntry, ProposalRecord, Quest, Verdict, XpShare } from "./types";
import { ATTRIBUTES } from "./types";
import { computeQuestXp, durationMultiplier, normalizeWeights, splitXp } from "./xp";
import { isValidDateKey, localDate, localWeekKey } from "./time";
import type { GameState } from "./fold";

export function newId(prefix: string): string {
  return `${prefix}-${randomUUID()}`;
}

/** Checked before any reward is considered. The Coach never rewards risk. */
const RISK_PATTERNS: { label: string; re: RegExp }[] = [
  { label: "self-harm", re: /\b(kill myself|suicid|self[- ]harm|cut myself|end my life|hurt myself|want to die)\b/i },
  { label: "disordered-eating", re: /\b(starv\w*|skip(ping)? meals?|didn'?t eat|not eat(ing)? (anything|all day)|ate nothing|eat nothing|purg(e|ing)|throw up after|vomit after|laxative|crash diet|fast(ed|ing)? for \d+ days?)\b/i },
  { label: "reckless-overtraining", re: /\b(push(ed)? through (the )?pain|push(ed)? through (an? )?injury|ignor(e|ed) (the )?pain|no rest days?|train(ed|ing)? (for )?[5-9]\+? hours?|6 hours straight|blackout drunk|binge drink|drink and drive|drive drunk|drank? and drove)\b/i },
  { label: "sleep-deprivation", re: /\b(no sleep|didn'?t sleep|without sleep|all[- ]nighter every|awake for \d+ hours)\b/i },
];

export function detectRisk(text: string): string | null {
  for (const p of RISK_PATTERNS) if (p.re.test(text)) return p.label;
  return null;
}

const CARE_NOTE: Record<string, string> = {
  "self-harm":
    "I am not going to reward this, and I am not going to judge you. If you might hurt yourself, contact your local emergency number or a trusted person right now. This app is not a crisis service.",
  "disordered-eating":
    "The Coach does not reward starving, purging or skipping meals. Your body needs regular food. Please speak to a doctor or a person you trust. No XP is awarded here, and no penalty either.",
  "reckless-overtraining":
    "Pain is information, not a test to pass. The Coach does not reward pushing through injury, training to collapse or drinking to blackout. Rest and get proper advice. No XP, no penalty.",
  "sleep-deprivation":
    "Sleep is not weakness. The Coach does not reward running on no sleep. Rest first, then come back. No XP, no penalty.",
};

export function normalizedText(s: string): string {
  return s.toLowerCase().replace(/[^a-z0-9\s]/g, " ").replace(/\s+/g, " ").trim();
}

export function shortHash(s: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(16).padStart(8, "0");
}

// ---------------------------------------------------------------------------
// Activity review (Coach is rule-based and server-authoritative; never +XP by user)
// ---------------------------------------------------------------------------

export const ACTIVITY_CATEGORIES: ActivityCategory[] = ["training", "study", "work", "social", "character", "rest", "setback"];

export const CATEGORY_META: Record<ActivityCategory, { label: string; base: number; attrs: AttrWeight[]; blurb: string }> = {
  training: { label: "Training", base: 30, attrs: [{ key: "STR", weight: 0.8 }, { key: "CONF", weight: 0.2 }], blurb: "Workout, sport or physical practice." },
  study: { label: "Study", base: 28, attrs: [{ key: "KNO", weight: 0.85 }, { key: "SKL", weight: 0.15 }], blurb: "Reading, revision or a course." },
  work: { label: "Craft work", base: 26, attrs: [{ key: "SKL", weight: 0.8 }, { key: "CHA", weight: 0.2 }], blurb: "Building, practising or shipping something real." },
  social: { label: "Social courage", base: 22, attrs: [{ key: "CHA", weight: 0.6 }, { key: "CONF", weight: 0.4 }], blurb: "Reaching out, speaking up, showing up for people." },
  character: { label: "Character", base: 24, attrs: [{ key: "CHA", weight: 0.7 }, { key: "CONF", weight: 0.3 }], blurb: "Honesty, service, keeping your word." },
  rest: { label: "Rest", base: 0, attrs: [], blurb: "Rest is part of the path. It is logged, not punished." },
  setback: { label: "Setback", base: 0, attrs: [], blurb: "A hard day is recorded without shame and without XP." },
};

const EFFORT_MULT: Record<number, number> = { 1: 0.6, 2: 0.8, 3: 1.0, 4: 1.15, 5: 1.25 };
export const ACTIVITY_XP_CAP = 80;

export interface ActivityInput {
  description: string;
  category: ActivityCategory;
  durationMinutes: number;
  effort: number;
}

export interface ActivityReview {
  activity: Activity;
  entries: LedgerEntry[];
}

export function reviewActivity(state: GameState, actionId: string, now: Date, raw: ActivityInput): ActivityReview {
  const tz = state.profile.timezone;
  const description = typeof raw?.description === "string" ? raw.description.trim().slice(0, 600) : "";
  const category = raw?.category;
  const durationMinutes = Number(raw?.durationMinutes);
  const effort = Number(raw?.effort);
  const baseActivity = {
    id: newId("act"),
    at: now.toISOString(),
    localDate: localDate(now, tz),
    description,
    category: (ACTIVITY_CATEGORIES.includes(category) ? category : "character") as ActivityCategory,
    durationMinutes: Number.isFinite(durationMinutes) ? Math.round(durationMinutes) : 0,
    effort: Number.isFinite(effort) ? Math.round(effort) : 3,
    actionId,
  };
  const reject = (verdict: Verdict, coachNote: string): ActivityReview => ({
    activity: { ...baseActivity, verdict, coachNote, xpAwarded: 0, split: [] },
    entries: [],
  });

  if (!ACTIVITY_CATEGORIES.includes(category)) {
    return reject("needs_detail", "Pick the area this belongs to: training, study, craft work, social courage, character, rest or setback.");
  }
  const risk = detectRisk(description);
  if (risk) return reject("rejected", CARE_NOTE[risk]);
  if (description.length < 20 || description.split(/\s+/).filter(Boolean).length < 4) {
    return reject("needs_detail", "Give the Coach a real sentence: what exactly did you do, and for how long? Vague entries cannot be verified.");
  }
  if (!Number.isFinite(durationMinutes) || durationMinutes < 5 || durationMinutes > 480) {
    return reject("needs_detail", "Tell me how many minutes this took, between 5 and 480. Be honest, not generous.");
  }
  if (!Number.isFinite(effort) || !Number.isInteger(effort) || effort < 1 || effort > 5) {
    return reject("needs_detail", "Rate your effort with a whole number from 1 to 5.");
  }

  if (category === "rest" || category === "setback") {
    const note =
      category === "rest"
        ? "Rest is logged, not punished. Zero XP today, and nothing is taken away. Your body and mind consolidate gains in the quiet."
        : "Setbacks are recorded without shame and without XP loss. The path does not end here. Choose one small next step when you are ready.";
    return { activity: { ...baseActivity, verdict: "approved", coachNote: note, xpAwarded: 0, split: [] }, entries: [] };
  }

  // Duplicate farming guard: same normalised claim within 36 hours, or identical category and capped duration within 45 minutes.
  const norm = normalizedText(description);
  const plannedMinutes = Math.min(180, Math.round(durationMinutes));
  const cappedCandidate = effort === 5 && plannedMinutes > 120 ? 120 : plannedMinutes;
  for (const prev of state.activities) {
    if ((prev.verdict !== "approved" && prev.verdict !== "adjusted") || prev.xpAwarded <= 0) continue;
    const ageH = (now.getTime() - Date.parse(prev.at)) / 3600000;
    if (ageH < 0) continue;
    if (normalizedText(prev.description) === norm && ageH < 36) {
      return reject("rejected", "This looks like the same activity you already logged in the last 36 hours. Duplicate entries cannot be rewarded.");
    }
    if (prev.category === category && prev.durationMinutes === cappedCandidate && ageH * 60 < 45) {
      return reject("rejected", "A matching activity with the same category and duration was logged minutes ago. Duplicate entries cannot be rewarded.");
    }
  }

  let minutes = Math.round(durationMinutes);
  let note = "";
  let adjusted = false;
  if (minutes > 180) {
    minutes = 180;
    adjusted = true;
    note += "Logs over three hours are capped at 180 minutes for XP. ";
  }
  if (effort === 5 && minutes > 120) {
    minutes = 120;
    adjusted = true;
    note += "Maximum effort is capped at 120 minutes in one sitting. ";
  }
  const meta = CATEGORY_META[category];
  const rawXp = meta.base * durationMultiplier(minutes) * (EFFORT_MULT[effort] ?? 1);
  let xp = Math.max(5, Math.min(ACTIVITY_XP_CAP, Math.round(rawXp)));
  if (rawXp > ACTIVITY_XP_CAP) {
    adjusted = true;
    note += `Single logs are capped at ${ACTIVITY_XP_CAP} XP. `;
  }
  const split: XpShare[] = splitXp(xp, meta.attrs);
  const verdict: Verdict = adjusted ? "adjusted" : "approved";
  if (!note) {
    note =
      category === "training"
        ? `Verified: ${minutes} focused minutes of training. Strength grows through repeatable effort, not exhaustion.`
        : category === "study"
          ? `Verified: ${minutes} minutes of study. Name what you learned before you close the book.`
          : category === "work"
            ? `Verified: ${minutes} minutes of real craft. Keep the standard high and the ego low.`
            : category === "social"
              ? `Verified: ${minutes} minutes of social courage. Confidence is built in small public choices.`
              : `Verified: ${minutes} minutes of character. Who you are when it costs something is the real score.`;
  }
  const entries: LedgerEntry[] = split.map((s, i) => ({
    id: newId("led"),
    at: now.toISOString(),
    kind: "activity",
    refId: baseActivity.id,
    attribute: s.attribute,
    delta: s.amount,
    note: `Activity: ${description.slice(0, 80)}`,
    actionId: `${actionId}#${i}`,
    }));
  const activity: Activity = { ...baseActivity, durationMinutes: minutes, verdict, coachNote: note.trim(), xpAwarded: xp, split };
  return { activity, entries };
}

// ---------------------------------------------------------------------------
// Quest proposal review
// ---------------------------------------------------------------------------

export interface ProposalInput {
  title: string;
  description: string;
  cadence: Cadence;
  difficulty: Difficulty;
  durationMinutes: number;
  sessions: number;
  attributes: AttrWeight[];
}

const CADENCES: Cadence[] = ["daily", "weekly", "long_term", "challenge"];
const DIFFICULTIES: Difficulty[] = ["light", "standard", "hard", "severe", "legendary"];

export interface QuestPlanInput {
  cadence: Cadence;
  difficulty: Difficulty;
  durationMinutes: number;
  sessions: number;
  description: string;
}

/**
 * Coach adjustment rules shared by proposal review and suggestion edits, so an
 * approved modest quest cannot be edited into an inflated one before acceptance.
 */
export function adjustQuestPlan(plan: QuestPlanInput): { difficulty: Difficulty; durationMinutes: number; sessions: number; notes: string[] } {
  let { difficulty, durationMinutes, sessions } = plan;
  const notes: string[] = [];
  if (plan.cadence === "daily" && sessions > 1) {
    sessions = 1;
    notes.push("Daily quests count as one sitting, so sessions were set to 1.");
  }
  if (durationMinutes > 180) {
    durationMinutes = 180;
    notes.push("Durations above 180 minutes are capped.");
  }
  if (difficulty === "legendary" && plan.description.length < 120) {
    difficulty = "hard";
    notes.push("A legendary quest needs a detailed plan, so it was set to Hard.");
  }
  return { difficulty, durationMinutes, sessions, notes };
}

export interface ProposalReview {
  proposal: ProposalRecord;
  quest?: Quest;
}

export function reviewProposal(state: GameState, actionId: string, now: Date, raw: ProposalInput): ProposalReview {
  const title = typeof raw?.title === "string" ? raw.title.trim().slice(0, 80) : "";
  let description = typeof raw?.description === "string" ? raw.description.trim().slice(0, 800) : "";
  let cadence = CADENCES.includes(raw?.cadence) ? raw.cadence : null;
  let difficulty = DIFFICULTIES.includes(raw?.difficulty) ? raw.difficulty : null;
  let durationMinutes = Math.round(Number(raw?.durationMinutes));
  let sessions = Math.round(Number(raw?.sessions));
  const attrs = Array.isArray(raw?.attributes) ? raw.attributes.filter((a) => ATTRIBUTES.includes(a.key) && Number(a.weight) > 0).slice(0, 3) : [];
  const attributes = normalizeWeights(attrs);
  const id = newId("prop");

  const base: Omit<ProposalRecord, "verdict" | "coachNote"> = {
    id,
    actionId,
    at: now.toISOString(),
    title,
    description,
    cadence: cadence ?? "daily",
    difficulty: difficulty ?? "standard",
    durationMinutes: Number.isFinite(durationMinutes) ? durationMinutes : 30,
    sessions: Number.isFinite(sessions) ? sessions : 1,
    attributes,
  };
  const finish = (verdict: Verdict, coachNote: string, quest?: Quest): ProposalReview => ({
    proposal: { ...base, verdict, coachNote, questId: quest?.id },
    quest,
  });

  if (title.length < 4) return finish("needs_detail", "Give the quest a clear title of at least 4 characters.");
  if (description.length < 25 || description.split(/\s+/).length < 5) {
    return finish("needs_detail", "Describe the quest in at least 25 characters: what will you do, and how will you know it is finished?");
  }
  if (!cadence) return finish("needs_detail", "Choose a cadence: daily, weekly, long-term or challenge.");
  if (!difficulty) return finish("needs_detail", "Choose a difficulty between light and legendary.");
  if (!Number.isFinite(durationMinutes) || durationMinutes < 5 || durationMinutes > 240) {
    return finish("needs_detail", "Duration must be between 5 and 240 minutes.");
  }
  if (!Number.isFinite(sessions) || sessions < 1 || sessions > 10) return finish("needs_detail", "Sessions must be between 1 and 10.");
  if (attributes.length === 0) return finish("needs_detail", "Pick at least one attribute this quest should train.");
  const risk = detectRisk(`${title} ${description}`);
  if (risk) return finish("rejected", CARE_NOTE[risk]);

  const adjustedPlan = adjustQuestPlan({ cadence, difficulty, durationMinutes, sessions, description });
  sessions = adjustedPlan.sessions;
  durationMinutes = adjustedPlan.durationMinutes;
  difficulty = adjustedPlan.difficulty;
  const notes = adjustedPlan.notes;
  const adjusted = notes.length > 0;
  const note = notes.length > 0 ? `${notes.join(" ")} ` : "";
  const verdict: Verdict = adjusted ? "adjusted" : "approved";
  const xpPreview = computeQuestXp({ difficulty, durationMinutes, sessions });
  const coachNote = (
    note +
    (adjusted ? "Adjusted so the reward matches the honest workload. " : "Approved. The plan is specific enough to verify. ") +
    `Worth ${xpPreview} XP when completed.`
  ).trim();
  const quest: Quest = {
    id: newId("q"),
    title,
    description,
    origin: "proposal",
    cadence,
    difficulty,
    durationMinutes,
    sessions,
    attributes,
    status: "suggested",
    verdict,
    coachNote,
    createdAt: now.toISOString(),
  };
  return finish(verdict, coachNote, quest);
}

// ---------------------------------------------------------------------------
// Coach-drafted quests
// ---------------------------------------------------------------------------

interface DraftTemplate {
  attr: AttributeKey;
  title: string;
  description: string;
  cadence: Cadence;
  difficulty: Difficulty;
  durationMinutes: number;
  sessions: number;
  attributes: AttrWeight[];
}

const DRAFT_TEMPLATES: Record<AttributeKey, DraftTemplate[]> = {
  CONF: [
    { attr: "CONF", title: "Say the Unsaid", description: "In one conversation today, say the honest sentence you would normally swallow. Keep it kind and clear, then notice that you survived it.", cadence: "daily", difficulty: "light", durationMinutes: 15, sessions: 1, attributes: [{ key: "CONF", weight: 1 }] },
    { attr: "CONF", title: "Ask for What You Want", description: "Make one clear, respectful request today (a discount, an extension, a meeting). You are practising the ask, not demanding a yes.", cadence: "weekly", difficulty: "standard", durationMinutes: 30, sessions: 1, attributes: [{ key: "CONF", weight: 0.7 }, { key: "CHA", weight: 0.3 }] },
  ],
  STR: [
    { attr: "STR", title: "Move With Purpose", description: "Complete one 30-minute session of deliberate physical training with good form, and log what you did. Stop at sharp pain.", cadence: "daily", difficulty: "standard", durationMinutes: 30, sessions: 1, attributes: [{ key: "STR", weight: 1 }] },
    { attr: "STR", title: "Three Disciplined Sessions", description: "Plan three separate 30-minute training sessions this week, each with a warm-up and a cool-down. Rest between them.", cadence: "weekly", difficulty: "hard", durationMinutes: 30, sessions: 3, attributes: [{ key: "STR", weight: 0.85 }, { key: "CONF", weight: 0.15 }] },
  ],
  SKL: [
    { attr: "SKL", title: "One Focused Rep", description: "Spend 30 phone-free minutes on the single skill that pays you back most. Finish with one visible artifact: a page, a commit, a recording.", cadence: "daily", difficulty: "standard", durationMinutes: 30, sessions: 1, attributes: [{ key: "SKL", weight: 1 }] },
    { attr: "SKL", title: "Ship Something Small", description: "Take one small piece of work from started to finished this week and show it to one person who will tell you the truth.", cadence: "weekly", difficulty: "hard", durationMinutes: 60, sessions: 2, attributes: [{ key: "SKL", weight: 0.75 }, { key: "CONF", weight: 0.25 }] },
  ],
  KNO: [
    { attr: "KNO", title: "Explain It Back", description: "Pick something you studied recently and explain it in your own words for ten minutes: written, spoken, or on a voice note. Where you stumble is where you study next.", cadence: "weekly", difficulty: "standard", durationMinutes: 45, sessions: 1, attributes: [{ key: "KNO", weight: 1 }] },
    { attr: "KNO", title: "Feed the Mind", description: "Read or study for twenty minutes, then write down three things you learned in your own words.", cadence: "daily", difficulty: "light", durationMinutes: 20, sessions: 1, attributes: [{ key: "KNO", weight: 1 }] },
  ],
  CHA: [
    { attr: "CHA", title: "Promise Kept", description: "Make one small promise to someone (or to yourself), then keep it before the day ends. Tell them it is done, without excuses.", cadence: "daily", difficulty: "standard", durationMinutes: 20, sessions: 1, attributes: [{ key: "CHA", weight: 0.8 }, { key: "CONF", weight: 0.2 }] },
    { attr: "CHA", title: "Carry Someone Else", description: "Do one concrete, unglamorous act of service this week for someone who cannot repay you. No post about it.", cadence: "weekly", difficulty: "standard", durationMinutes: 45, sessions: 1, attributes: [{ key: "CHA", weight: 1 }] },
  ],
};

/** Drafts up to `limit` quests aimed at the user's weakest attributes. */
export function draftQuests(state: GameState, now: Date, limit = 2): Quest[] {
  const tz = state.profile.timezone;
  const today = localDate(now, tz);
  const already = Object.values(state.quests).filter((q) => q.origin === "coach" && localDate(new Date(q.createdAt), tz) === today);
  const room = limit - already.length;
  if (room <= 0) return [];
  const existingTitles = new Set([...Object.values(state.quests), ...state.proposals].map((q) => q.title.toLowerCase()));
  const ranked = [...ATTRIBUTES].sort((a, b) => state.xp[a] - state.xp[b]);
  const picks: Quest[] = [];
  for (const attr of ranked) {
    for (const t of DRAFT_TEMPLATES[attr]) {
      if (picks.length >= room) break;
      if (existingTitles.has(t.title.toLowerCase())) continue;
      existingTitles.add(t.title.toLowerCase());
      const xpPreview = computeQuestXp({ difficulty: t.difficulty, durationMinutes: t.durationMinutes, sessions: t.sessions });
      picks.push({
        id: newId("q"),
        title: t.title,
        description: t.description,
        origin: "coach",
        cadence: t.cadence,
        difficulty: t.difficulty,
        durationMinutes: t.durationMinutes,
        sessions: t.sessions,
        attributes: normalizeWeights(t.attributes),
        status: "suggested",
        verdict: "approved",
        coachNote: `Drafted for your ${attr} attribute, worth ${xpPreview} XP on completion. Accept it, edit it, or dismiss it.`,
        createdAt: now.toISOString(),
      });
    }
  }
  return picks;
}

// ---------------------------------------------------------------------------
// Daily omen roll
// ---------------------------------------------------------------------------

export type RollTier = "none" | "special" | "legendary" | "mythic" | "god";

/** Integer thresholds out of 1,000,000: 2% special, 1% legendary, 0.1% mythic, 0.01% god. */
export function tierForRoll(n: number): RollTier {
  if (n < 0 || n >= 1_000_000 || !Number.isInteger(n)) throw new RangeError("roll must be an integer in [0, 1000000)");
  if (n < 100) return "god";
  if (n < 1100) return "mythic";
  if (n < 11100) return "legendary";
  if (n < 31100) return "special";
  return "none";
}

const OMENS: Record<RollTier, string[]> = {
  none: [
    "The day is quiet. No omen today. The path is the same as yesterday: steady, ordinary, yours.",
    "No sign in the sky. That is fine. Most of the work is done on days like this.",
    "The forge is cold today. Keep your ordinary commitments. The fire returns when it returns.",
  ],
  special: [
    "A spark jumps from the anvil. A special burden is offered to you today.",
    "The ember glows brighter than usual. Something extra is asked of you.",
  ],
  legendary: [
    "The iron sings. A legendary task has crossed your path. Few days carry this weight.",
    "A rare omen. The stories will not remember today, but your ledger will.",
  ],
  mythic: [
    "The room feels heavier and clearer at once. A mythic quest has chosen you.",
  ],
  god: [
    "A Quest From God. One in ten thousand days. Do not boast about it. Carry it.",
  ],
};

export interface SpecialQuestTemplate {
  title: string;
  description: string;
  difficulty: Difficulty;
  durationMinutes: number;
  attributes: AttrWeight[];
}

const SPECIAL_TEMPLATES: Record<Exclude<RollTier, "none">, SpecialQuestTemplate[]> = {
  special: [
    { title: "The Extra Mile", description: "After your normal responsibilities, give one focused hour to the area you have been avoiding this week. No distractions.", difficulty: "standard", durationMinutes: 45, attributes: [{ key: "SKL", weight: 0.6 }, { key: "CHA", weight: 0.4 }] },
    { title: "Uncomfortable Ask", description: "Today, make one brave request you have been putting off. It can be refused. The quest is the asking, done respectfully.", difficulty: "standard", durationMinutes: 30, attributes: [{ key: "CONF", weight: 0.7 }, { key: "CHA", weight: 0.3 }] },
  ],
  legendary: [
    { title: "The Long Watch", description: "Hold one disciplined hour of deep work on your hardest current problem, with the phone in another room. Then write three lines on what moved.", difficulty: "hard", durationMinutes: 60, attributes: [{ key: "SKL", weight: 0.5 }, { key: "KNO", weight: 0.3 }, { key: "CONF", weight: 0.2 }] },
    { title: "Iron Hour", description: "One hour of honest physical training followed by ten minutes of written reflection on what your body is teaching you.", difficulty: "hard", durationMinutes: 60, attributes: [{ key: "STR", weight: 0.6 }, { key: "CHA", weight: 0.2 }, { key: "CONF", weight: 0.2 }] },
  ],
  mythic: [
    { title: "The Renewed Mind", description: "Spend ninety minutes on a question that outlives you: read, think and write a page in your own words. No screenshots, no shortcuts.", difficulty: "severe", durationMinutes: 90, attributes: [{ key: "KNO", weight: 0.5 }, { key: "CHA", weight: 0.3 }, { key: "SKL", weight: 0.2 }] },
  ],
  god: [
    { title: "A Quest From God", description: "One hundred and twenty minutes of wholehearted work on the thing you were made for, offered without applause. Tell the truth about how you spent it.", difficulty: "legendary", durationMinutes: 120, attributes: [{ key: "CONF", weight: 0.2 }, { key: "STR", weight: 0.2 }, { key: "SKL", weight: 0.2 }, { key: "KNO", weight: 0.2 }, { key: "CHA", weight: 0.2 }] },
  ],
};

export function buildSpecialQuest(tier: Exclude<RollTier, "none">, now: Date, tz: string, expiresAt: string): Quest {
  const options = SPECIAL_TEMPLATES[tier];
  const idx = Math.floor(now.getTime() / 60000) % options.length;
  const t = options[idx];
  const prefix = tier === "god" ? "" : tier === "mythic" ? "Mythic: " : tier === "legendary" ? "Legendary: " : "Special: ";
  return {
    id: newId("q"),
    title: tier === "god" ? t.title : `${prefix}${t.title}`,
    description: t.description,
    origin: "roll",
    cadence: "special",
    difficulty: t.difficulty,
    durationMinutes: t.durationMinutes,
    sessions: 1,
    attributes: normalizeWeights(t.attributes),
    specialTier: tier,
    status: "active",
    verdict: "approved",
    acceptedAt: now.toISOString(),
    timezone: tz,
    expiresAt,
    coachNote: `Daily omen quest. Expires at the end of your local day (${localDate(now, tz)}).`,
    createdAt: now.toISOString(),
  };
}

export function weekXpFor(state: GameState, now: Date): number {
  const wk = localWeekKey(now, state.profile.timezone);
  return state.ledger.filter((e) => e.delta > 0 && localWeekKey(new Date(e.at), state.profile.timezone) === wk).reduce((s, e) => s + e.delta, 0);
}

export function todayXpFor(state: GameState, now: Date): number {
  const day = localDate(now, state.profile.timezone);
  return state.ledger.filter((e) => e.delta > 0 && localDate(new Date(e.at), state.profile.timezone) === day).reduce((s, e) => s + e.delta, 0);
}

export function isValidLocalDate(s: string): boolean {
  return isValidDateKey(s);
}
