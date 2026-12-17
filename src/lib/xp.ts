import { ATTRIBUTES, type AttrWeight, type AttributeKey, type Difficulty, type SpecialTier, type XpShare } from "./types";

/**
 * Quest XP framework (authored for this build; the handoff numbers were not supplied):
 *   XP = difficulty base x duration multiplier x sessions, clamped to [5, cap].
 * Splits divide the awarded XP across attributes; they never multiply it.
 */
export const DIFFICULTY_BASE: Record<Difficulty, number> = {
  light: 20,
  standard: 35,
  hard: 55,
  severe: 80,
  legendary: 120,
};

export const DIFFICULTY_LABEL: Record<Difficulty, string> = {
  light: "Light",
  standard: "Standard",
  hard: "Hard",
  severe: "Severe",
  legendary: "Legendary",
};

export const QUEST_XP_CAP = 600;
export const SPECIAL_XP_CAP = 1500;

export const SPECIAL_MULTIPLIER: Record<SpecialTier, number> = {
  special: 1.5,
  legendary: 2.5,
  mythic: 4,
  god: 10,
};

export const SPECIAL_LABEL: Record<SpecialTier, string> = {
  special: "Special",
  legendary: "Legendary",
  mythic: "Mythic",
  god: "A Quest From God",
};

export const SPECIAL_TIER_NAMES: Record<SpecialTier, string> = {
  special: "Special",
  legendary: "Legendary",
  mythic: "Mythic",
  god: "A Quest From God",
};

export const MAX_SESSIONS = 10;
export const MIN_DURATION = 5;
export const MAX_DURATION = 240;

export function durationMultiplier(minutes: number): number {
  if (minutes <= 15) return 0.6;
  if (minutes <= 30) return 0.8;
  if (minutes <= 60) return 1.0;
  if (minutes <= 120) return 1.25;
  return 1.5;
}

export function clampSessions(n: number): number {
  if (!Number.isFinite(n)) return 1;
  return Math.max(1, Math.min(MAX_SESSIONS, Math.floor(n)));
}

export function computeQuestXp(input: {
  difficulty: Difficulty;
  durationMinutes: number;
  sessions: number;
  specialTier?: SpecialTier;
}): number {
  const base = DIFFICULTY_BASE[input.difficulty];
  const mult = durationMultiplier(input.durationMinutes);
  const sessions = clampSessions(input.sessions);
  const raw = base * mult * sessions * (input.specialTier ? SPECIAL_MULTIPLIER[input.specialTier] : 1);
  const cap = input.specialTier ? SPECIAL_XP_CAP : QUEST_XP_CAP;
  return Math.max(5, Math.min(cap, Math.round(raw)));
}

export function normalizeWeights(attrs: AttrWeight[]): AttrWeight[] {
  const clean = attrs.filter((a) => ATTRIBUTES.includes(a.key) && a.weight > 0);
  const total = clean.reduce((s, a) => s + a.weight, 0);
  if (total <= 0) return [];
  return clean.map((a) => ({ key: a.key, weight: a.weight / total }));
}

/** Divide integer XP by weights. Sum of shares always equals total. */
export function splitXp(total: number, attrs: AttrWeight[]): XpShare[] {
  const totalInt = Math.round(total);
  if (totalInt <= 0) return [];
  const normalized = normalizeWeights(attrs);
  if (normalized.length === 0) return [];
  const exact = normalized.map((a) => ({ attribute: a.key, raw: totalInt * a.weight }));
  const floors = exact.map((e) => ({ attribute: e.attribute, amount: Math.floor(e.raw), frac: e.raw - Math.floor(e.raw) }));
  let remainder = totalInt - floors.reduce((s, f) => s + f.amount, 0);
  const order = [...floors].sort((a, b) => b.frac - a.frac || (a.attribute < b.attribute ? -1 : 1));
  let i = 0;
  while (remainder > 0 && order.length > 0) {
    order[i % order.length].amount += 1;
    remainder -= 1;
    i += 1;
  }
  return floors
    .map((f) => ({ attribute: f.attribute as AttributeKey, amount: f.amount }))
    .filter((s) => s.amount > 0);
}

export function sumShares(shares: XpShare[]): number {
  return shares.reduce((s, x) => s + x.amount, 0);
}
