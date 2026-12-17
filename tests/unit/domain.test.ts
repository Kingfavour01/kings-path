import { describe, expect, it } from "vitest";
import { levelForXp, levelInfo, thresholdForLevel } from "@/lib/leveling";
import { computeQuestXp, DIFFICULTY_BASE, durationMultiplier, splitXp, sumShares, normalizeWeights } from "@/lib/xp";
import { ACHIEVEMENTS, TITLES } from "@/lib/achievements";
import { STARTER_QUESTS } from "@/lib/starters";
import { tierForRoll } from "@/lib/review";
import { endOfLocalDay, endOfLocalWeek, isValidTimezone, isoWeekKeyForCalendarDate, localDate, localHour, localWeekKey, periodKeyFor, startOfLocalWeek, zonedTimeToUtc } from "@/lib/time";
import { ATTRIBUTES } from "@/lib/types";

describe("level curve", () => {
  it("starts at level 1 with 0 XP and follows 25*(L-1)*(L+2)", () => {
    expect(thresholdForLevel(1)).toBe(0);
    expect(thresholdForLevel(2)).toBe(100);
    expect(thresholdForLevel(3)).toBe(250);
    expect(thresholdForLevel(4)).toBe(450);
    expect(thresholdForLevel(5)).toBe(700);
    expect(levelForXp(0)).toBe(1);
    expect(levelForXp(99)).toBe(1);
    expect(levelForXp(100)).toBe(2);
    expect(levelForXp(249)).toBe(2);
    expect(levelForXp(250)).toBe(3);
  });
  it("reports progress within a level", () => {
    const i = levelInfo(175);
    expect(i.level).toBe(2);
    expect(i.xpIntoLevel).toBe(75);
    expect(i.xpForNext).toBe(150);
    expect(i.progress).toBeCloseTo(0.5);
    expect(levelInfo(0).level).toBe(1);
    expect(levelInfo(10_000_000).maxed).toBe(true);
  });
});

describe("quest XP framework", () => {
  it("multiplies difficulty base by duration multiplier and sessions", () => {
    expect(durationMultiplier(15)).toBe(0.6);
    expect(durationMultiplier(16)).toBe(0.8);
    expect(durationMultiplier(60)).toBe(1.0);
    expect(durationMultiplier(120)).toBe(1.25);
    expect(durationMultiplier(121)).toBe(1.5);
    expect(computeQuestXp({ difficulty: "standard", durationMinutes: 45, sessions: 1 })).toBe(35);
    expect(computeQuestXp({ difficulty: "hard", durationMinutes: 90, sessions: 2 })).toBe(Math.round(55 * 1.25 * 2));
    expect(computeQuestXp({ difficulty: "light", durationMinutes: 10, sessions: 1 })).toBe(12);
  });
  it("caps normal quests at 600 and special quests at 1500", () => {
    expect(computeQuestXp({ difficulty: "legendary", durationMinutes: 240, sessions: 10 })).toBe(600);
    expect(computeQuestXp({ difficulty: "legendary", durationMinutes: 60, sessions: 1, specialTier: "god" })).toBe(1200);
    expect(computeQuestXp({ difficulty: "legendary", durationMinutes: 120, sessions: 1, specialTier: "god" })).toBe(1500);
    expect(computeQuestXp({ difficulty: "legendary", durationMinutes: 240, sessions: 10, specialTier: "god" })).toBe(1500);
    expect(computeQuestXp({ difficulty: "light", durationMinutes: 5, sessions: 1 })).toBeGreaterThanOrEqual(5);
  });
  it("clamps sessions to 1..10", () => {
    const one = computeQuestXp({ difficulty: "standard", durationMinutes: 60, sessions: 1 });
    expect(computeQuestXp({ difficulty: "standard", durationMinutes: 60, sessions: 0 })).toBe(one);
    expect(computeQuestXp({ difficulty: "standard", durationMinutes: 60, sessions: 99 })).toBe(Math.min(600, 35 * 10));
  });
});

describe("XP splits divide, never multiply", () => {
  it("shares always sum to the awarded total", () => {
    for (const total of [5, 12, 28, 35, 53, 99, 100, 137, 600, 1200]) {
      const shares = splitXp(total, [{ key: "CHA", weight: 0.7 }, { key: "CONF", weight: 0.3 }]);
      expect(sumShares(shares)).toBe(total);
      for (const s of shares) expect(s.amount).toBeGreaterThan(0);
    }
  });
  it("renormalises weights before splitting", () => {
    const n = normalizeWeights([{ key: "STR", weight: 2 }, { key: "CONF", weight: 2 }]);
    expect(n[0].weight).toBe(0.5);
    expect(splitXp(35, [{ key: "STR", weight: 8 }, { key: "CONF", weight: 2 }])).toEqual([
      { attribute: "STR", amount: 28 },
      { attribute: "CONF", amount: 7 },
    ]);
  });
  it("gives the full award to a single attribute and ignores invalid keys", () => {
    expect(splitXp(28, [{ key: "STR", weight: 1 }])).toEqual([{ attribute: "STR", amount: 28 }]);
    expect(splitXp(10, [{ key: "NOPE" as never, weight: 1 }])).toEqual([]);
    expect(splitXp(0, [{ key: "STR", weight: 1 }])).toEqual([]);
  });
});

describe("catalogue and starters", () => {
  it("has exactly 73 achievements with unique codes and valid metrics", () => {
    expect(ACHIEVEMENTS).toHaveLength(73);
    expect(new Set(ACHIEVEMENTS.map((a) => a.code)).size).toBe(73);
    expect(ACHIEVEMENTS.filter((a) => a.hidden).length).toBeGreaterThanOrEqual(5);
    const chains = new Set(ACHIEVEMENTS.map((a) => a.chain).filter(Boolean));
    expect(chains.size).toBeGreaterThanOrEqual(4);
    expect(Object.keys(TITLES).length).toBeGreaterThanOrEqual(10);
  });
  it("ships five starter quests covering all five attributes", () => {
    expect(STARTER_QUESTS).toHaveLength(5);
    const covered = new Set(STARTER_QUESTS.flatMap((q) => q.attributes.map((a) => a.key)));
    expect([...covered].sort()).toEqual([...ATTRIBUTES].sort());
  });
});

describe("daily omen probabilities", () => {
  it("uses the stated 0.01% god, 0.1% mythic, 1% legendary, 2% special bands", () => {
    expect(tierForRoll(0)).toBe("god");
    expect(tierForRoll(99)).toBe("god");
    expect(tierForRoll(100)).toBe("mythic");
    expect(tierForRoll(1099)).toBe("mythic");
    expect(tierForRoll(1100)).toBe("legendary");
    expect(tierForRoll(11099)).toBe("legendary");
    expect(tierForRoll(11100)).toBe("special");
    expect(tierForRoll(31099)).toBe("special");
    expect(tierForRoll(31100)).toBe("none");
    expect(tierForRoll(999999)).toBe("none");
    expect(() => tierForRoll(1_000_000)).toThrow();
  });
});

describe("timezones and rollover boundaries", () => {
  const tz = "Africa/Lagos";
  it("computes local dates and hours", () => {
    expect(isValidTimezone(tz)).toBe(true);
    expect(isValidTimezone("Mars/Olympus")).toBe(false);
    const d = new Date("2026-12-17T23:30:00Z"); // 00:30 next day in Lagos (UTC+1)
    expect(localDate(d, tz)).toBe("2026-12-18");
    expect(localHour(d, tz)).toBe(0);
    expect(localDate(d, "America/New_York")).toBe("2026-12-17");
  });
  it("finds local day and week ends", () => {
    const d = new Date("2026-12-17T12:00:00Z");
    expect(endOfLocalDay(d, tz).toISOString()).toBe("2026-12-17T23:00:00.000Z");
    expect(localWeekKey(d, tz)).toBe("2026-W51");
    expect(isoWeekKeyForCalendarDate(2027, 1, 1)).toBe("2026-W53");
    const start = startOfLocalWeek(d, tz);
    expect(start.toISOString()).toBe("2026-12-13T23:00:00.000Z"); // Monday 00:00 Lagos
    expect(endOfLocalWeek(d, tz).toISOString()).toBe("2026-12-20T23:00:00.000Z");
  });
  it("handles a DST spring-forward day in New York", () => {
    const noon = zonedTimeToUtc(2026, 3, 8, 12, 0, 0, "America/New_York");
    expect(noon.toISOString()).toBe("2026-03-08T16:00:00.000Z");
    const end = endOfLocalDay(noon, "America/New_York");
    expect(end.toISOString()).toBe("2026-03-09T04:00:00.000Z"); // 23 hours later
  });
  it("builds cadence period keys", () => {
    const d = new Date("2026-12-17T12:00:00Z");
    expect(periodKeyFor("daily", "q1", d, tz)).toBe("2026-12-17");
    expect(periodKeyFor("weekly", "q2", d, tz)).toBe("2026-W51");
    expect(periodKeyFor("challenge", "q3", d, tz)).toBe("once:q3");
  });
});
