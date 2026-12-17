/**
 * Level curve used by The King's Path (authored for this build; the original
 * handoff curve was not supplied). Cumulative XP to REACH level L:
 *   threshold(L) = 25 * (L - 1) * (L + 2)
 * Level 1 = 0 XP, Level 2 = 100, Level 3 = 250, Level 4 = 450, Level 5 = 700 ...
 * The step from L to L+1 costs 50 * (L + 1) XP, so each level asks a little more.
 */
export const MAX_LEVEL = 100;

export function thresholdForLevel(level: number): number {
  if (level <= 1) return 0;
  const l = Math.min(level, MAX_LEVEL);
  return 25 * (l - 1) * (l + 2);
}

export function levelForXp(xp: number): number {
  const safe = Math.max(0, Math.floor(xp));
  let lo = 1;
  let hi = MAX_LEVEL;
  while (lo < hi) {
    const mid = Math.floor((lo + hi + 1) / 2);
    if (thresholdForLevel(mid) <= safe) lo = mid;
    else hi = mid - 1;
  }
  return lo;
}

export interface LevelInfo {
  level: number;
  xp: number;
  currentLevelXp: number;
  nextLevelXp: number;
  xpIntoLevel: number;
  xpForNext: number;
  progress: number;
  maxed: boolean;
}

export function levelInfo(xp: number): LevelInfo {
  const safe = Math.max(0, Math.floor(xp));
  const level = levelForXp(safe);
  const currentLevelXp = thresholdForLevel(level);
  const maxed = level >= MAX_LEVEL;
  const nextLevelXp = maxed ? currentLevelXp : thresholdForLevel(level + 1);
  const xpForNext = Math.max(1, nextLevelXp - currentLevelXp);
  const xpIntoLevel = safe - currentLevelXp;
  return {
    level,
    xp: safe,
    currentLevelXp,
    nextLevelXp,
    xpIntoLevel,
    xpForNext,
    progress: maxed ? 1 : Math.min(1, xpIntoLevel / xpForNext),
    maxed,
  };
}
