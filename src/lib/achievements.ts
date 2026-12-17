/**
 * 73-achievement catalogue, authored for this build because the handoff JSON
 * (09-ACHIEVEMENT-CATALOGUE.json) was not supplied. Rules:
 *  - Each achievement unlocks once from real records; evaluation is idempotent.
 *  - Hidden achievements are evaluated normally but shown as "???" until earned.
 *  - "title" grants an equippable title.
 */
export type Rarity = "common" | "uncommon" | "rare" | "epic" | "legendary" | "mythic";

export interface AchievementDef {
  code: string;
  name: string;
  description: string;
  tier: Rarity;
  category: "quests" | "consistency" | "xp" | "attributes" | "body" | "mind" | "character" | "omen" | "season" | "hidden";
  metric: string;
  threshold: number;
  hidden?: boolean;
  title?: string;
  chain?: string;
}

export const RARITY_META: Record<Rarity, { label: string; color: string }> = {
  common: { label: "Common", color: "#9aa3ad" },
  uncommon: { label: "Uncommon", color: "#69b36b" },
  rare: { label: "Rare", color: "#4f9de0" },
  epic: { label: "Epic", color: "#a678e8" },
  legendary: { label: "Legendary", color: "#e8a13a" },
  mythic: { label: "Mythic", color: "#ef5d5d" },
};

export const SEASON = {
  name: "Season of the Forge",
  startsAt: "2026-12-01T00:00:00.000Z",
  endsAt: "2027-03-20T23:59:59.999Z",
};

export const ACHIEVEMENTS: AchievementDef[] = [
  // Quests (12)
  { code: "first-quest", name: "First Step", description: "Complete your first quest.", tier: "common", category: "quests", metric: "questsCompleted", threshold: 1, title: "The One Who Began", chain: "path" },
  { code: "ten-quests", name: "Tenfold", description: "Complete 10 quests.", tier: "uncommon", category: "quests", metric: "questsCompleted", threshold: 10, chain: "path" },
  { code: "twenty-five-quests", name: "The Relentless", description: "Complete 25 quests.", tier: "rare", category: "quests", metric: "questsCompleted", threshold: 25, title: "Relentless", chain: "path" },
  { code: "fifty-quests", name: "Half Hundred", description: "Complete 50 quests.", tier: "epic", category: "quests", metric: "questsCompleted", threshold: 50, chain: "path" },
  { code: "hundred-quests", name: "Centurion of Effort", description: "Complete 100 quests.", tier: "legendary", category: "quests", metric: "questsCompleted", threshold: 100, title: "Centurion", chain: "path" },
  { code: "dailies-7", name: "Seven Dawns", description: "Complete 7 daily quests.", tier: "common", category: "quests", metric: "dailyCompleted", threshold: 7 },
  { code: "dailies-30", name: "Thirty Mornings", description: "Complete 30 daily quests.", tier: "rare", category: "quests", metric: "dailyCompleted", threshold: 30 },
  { code: "dailies-100", name: "Hundred Days of Showing Up", description: "Complete 100 daily quests.", tier: "epic", category: "quests", metric: "dailyCompleted", threshold: 100 },
  { code: "weeklies-8", name: "Weekly Standard", description: "Complete 8 weekly quests.", tier: "uncommon", category: "quests", metric: "weeklyCompleted", threshold: 8 },
  { code: "weeklies-25", name: "Keeper of Weeks", description: "Complete 25 weekly quests.", tier: "epic", category: "quests", metric: "weeklyCompleted", threshold: 25 },
  { code: "long-term-first", name: "The Long Road", description: "Complete your first long-term quest.", tier: "uncommon", category: "quests", metric: "longTermCompleted", threshold: 1 },
  { code: "challenges-5", name: "Five Trials", description: "Complete 5 challenge quests.", tier: "rare", category: "quests", metric: "challengeCompleted", threshold: 5, title: "Trailblazer" },

  // Consistency (10)
  { code: "streak-3", name: "Three in a Row", description: "Reach a 3-day streak.", tier: "common", category: "consistency", metric: "currentStreak", threshold: 3, chain: "streak" },
  { code: "streak-7", name: "Seven-Day Forge", description: "Reach a 7-day streak.", tier: "uncommon", category: "consistency", metric: "currentStreak", threshold: 7, title: "Forged", chain: "streak" },
  { code: "streak-30", name: "Thirty-Day Iron", description: "Reach a 30-day streak.", tier: "epic", category: "consistency", metric: "currentStreak", threshold: 30, title: "Iron Will", chain: "streak" },
  { code: "streak-100", name: "Hundred-Day Unbroken", description: "Reach a 100-day streak.", tier: "legendary", category: "consistency", metric: "currentStreak", threshold: 100, title: "Unbroken", chain: "streak" },
  { code: "longest-14", name: "Fortnight of Fire", description: "Hold a 14-day streak.", tier: "rare", category: "consistency", metric: "longestStreak", threshold: 14 },
  { code: "active-days-30", name: "Thirty Days on the Path", description: "Earn XP on 30 different days.", tier: "uncommon", category: "consistency", metric: "activeDays", threshold: 30 },
  { code: "active-days-100", name: "A Hundred Days on the Path", description: "Earn XP on 100 different days.", tier: "rare", category: "consistency", metric: "activeDays", threshold: 100, title: "Pathwalker" },
  { code: "active-days-200", name: "Two Hundred Days on the Path", description: "Earn XP on 200 different days.", tier: "epic", category: "consistency", metric: "activeDays", threshold: 200 },
  { code: "comeback-1", name: "The Return", description: "Come back after three or more quiet days.", tier: "uncommon", category: "consistency", metric: "comebacks", threshold: 1 },
  { code: "comeback-5", name: "Phoenix Habit", description: "Return to the path five separate times.", tier: "rare", category: "consistency", metric: "comebacks", threshold: 5, hidden: true },

  // XP milestones (8)
  { code: "xp-100", name: "The First Hundred", description: "Earn 100 total XP.", tier: "common", category: "xp", metric: "totalXp", threshold: 100, chain: "xp" },
  { code: "xp-500", name: "Five Hundred Stains", description: "Earn 500 total XP.", tier: "uncommon", category: "xp", metric: "totalXp", threshold: 500, chain: "xp" },
  { code: "xp-1000", name: "The Thousand Mark", description: "Earn 1,000 total XP.", tier: "uncommon", category: "xp", metric: "totalXp", threshold: 1000, title: "Marked", chain: "xp" },
  { code: "xp-2500", name: "Two and a Half Thousand", description: "Earn 2,500 total XP.", tier: "rare", category: "xp", metric: "totalXp", threshold: 2500, chain: "xp" },
  { code: "xp-5000", name: "Five Thousand Stains", description: "Earn 5,000 total XP.", tier: "epic", category: "xp", metric: "totalXp", threshold: 5000, title: "Stain Bearer", chain: "xp" },
  { code: "xp-10000", name: "Ten Thousand Marks", description: "Earn 10,000 total XP.", tier: "legendary", category: "xp", metric: "totalXp", threshold: 10000, title: "The Stained", chain: "xp" },
  { code: "level-5", name: "Level Five", description: "Reach overall Level 5.", tier: "uncommon", category: "xp", metric: "levelOverall", threshold: 5 },
  { code: "level-10", name: "Level Ten", description: "Reach overall Level 10.", tier: "rare", category: "xp", metric: "levelOverall", threshold: 10, title: "King's Own" },

  // Attributes (10)
  { code: "conf-5", name: "Steady Voice", description: "Reach Confidence Level 5.", tier: "common", category: "attributes", metric: "levelCONF", threshold: 5 },
  { code: "str-5", name: "Strength Begins", description: "Reach Strength Level 5.", tier: "common", category: "attributes", metric: "levelSTR", threshold: 5 },
  { code: "skl-5", name: "Sharpened", description: "Reach Skill Level 5.", tier: "common", category: "attributes", metric: "levelSKL", threshold: 5 },
  { code: "kno-5", name: "Open Book", description: "Reach Knowledge Level 5.", tier: "common", category: "attributes", metric: "levelKNO", threshold: 5 },
  { code: "cha-5", name: "Solid Ground", description: "Reach Character Level 5.", tier: "common", category: "attributes", metric: "levelCHA", threshold: 5 },
  { code: "all-attrs-5", name: "Well-Rounded", description: "Bring every attribute to Level 5.", tier: "rare", category: "attributes", metric: "attrsAtLevel5", threshold: 5, title: "Well-Rounded" },
  { code: "attrs-touched", name: "Five Fronts", description: "Earn XP in all five attributes.", tier: "uncommon", category: "attributes", metric: "attrsTouched", threshold: 5 },
  { code: "str-10", name: "Iron Body", description: "Reach Strength Level 10.", tier: "rare", category: "attributes", metric: "levelSTR", threshold: 10, title: "Iron Body" },
  { code: "kno-10", name: "Renewed Mind", description: "Reach Knowledge Level 10.", tier: "rare", category: "attributes", metric: "levelKNO", threshold: 10, title: "Renewed Mind" },
  { code: "attrs-10-2", name: "Two Pillars", description: "Bring two attributes to Level 10.", tier: "epic", category: "attributes", metric: "attrsAtLevel10", threshold: 2 },

  // Body and logged effort (6)
  { code: "activities-1", name: "Logged and Verified", description: "Have your first activity approved by the Coach.", tier: "common", category: "body", metric: "activitiesApproved", threshold: 1 },
  { code: "activities-10", name: "Ten Honest Logs", description: "Have 10 activities approved by the Coach.", tier: "uncommon", category: "body", metric: "activitiesApproved", threshold: 10 },
  { code: "activities-50", name: "Fifty Verified", description: "Have 50 activities approved by the Coach.", tier: "rare", category: "body", metric: "activitiesApproved", threshold: 50 },
  { code: "activities-100", name: "Hundred Verified", description: "Have 100 activities approved by the Coach.", tier: "epic", category: "body", metric: "activitiesApproved", threshold: 100 },
  { code: "early-5", name: "Before the World Wakes", description: "Complete 5 quests before 7am local time.", tier: "common", category: "body", metric: "earlyCompletions", threshold: 5 },
  { code: "night-10", name: "The Quiet Hours", description: "Complete 10 quests after 10pm local time.", tier: "uncommon", category: "body", metric: "nightCompletions", threshold: 10, hidden: true },

  // Mind and research (8)
  { code: "research-1", name: "First Inquiry", description: "Log your first research session.", tier: "common", category: "mind", metric: "researchSessions", threshold: 1, chain: "scholar" },
  { code: "research-10", name: "Ten Sittings", description: "Log 10 research sessions.", tier: "uncommon", category: "mind", metric: "researchSessions", threshold: 10, chain: "scholar" },
  { code: "research-50", name: "Fifty Sittings", description: "Log 50 research sessions.", tier: "rare", category: "mind", metric: "researchSessions", threshold: 50, chain: "scholar" },
  { code: "research-min-300", name: "Five Hours of Thought", description: "Spend 300 minutes in research sessions.", tier: "uncommon", category: "mind", metric: "researchMinutes", threshold: 300 },
  { code: "research-min-1500", name: "Twenty-Five Hours of Thought", description: "Spend 1,500 minutes in research sessions.", tier: "rare", category: "mind", metric: "researchMinutes", threshold: 1500 },
  { code: "investigations-3", name: "Investigator", description: "Conclude 3 investigations.", tier: "uncommon", category: "mind", metric: "investigationsConcluded", threshold: 3 },
  { code: "investigations-10", name: "Scholar", description: "Conclude 10 investigations.", tier: "rare", category: "mind", metric: "investigationsConcluded", threshold: 10, title: "Scholar", chain: "scholar" },
  { code: "investigations-25", name: "Dean of Questions", description: "Conclude 25 investigations.", tier: "epic", category: "mind", metric: "investigationsConcluded", threshold: 25 },

  // Character, proposals and journal (6)
  { code: "proposals-1", name: "Self-Authored", description: "Write a quest proposal the Coach approves and you complete.", tier: "common", category: "character", metric: "proposalsAccepted", threshold: 1 },
  { code: "proposals-10", name: "Own Compass", description: "Complete 10 of your own Coach-approved quests.", tier: "uncommon", category: "character", metric: "proposalsAccepted", threshold: 10 },
  { code: "journal-1", name: "Written in the Margin", description: "Write your first achievement journal note.", tier: "common", category: "character", metric: "journalEntries", threshold: 1 },
  { code: "journal-10", name: "Keeper of the Chronicle", description: "Write 10 achievement journal notes.", tier: "uncommon", category: "character", metric: "journalEntries", threshold: 10 },
  { code: "adjusted-1", name: "Humbly Adjusted", description: "Accept a Coach adjustment to a logged activity.", tier: "common", category: "character", metric: "activitiesAdjusted", threshold: 1, hidden: true },
  { code: "research-25", name: "Deep Diver", description: "Log 25 research sessions.", tier: "rare", category: "character", metric: "researchSessions", threshold: 25, hidden: true },

  // Omen and special rolls (6)
  { code: "roll-first", name: "First Draw", description: "Roll an omen quest (Special or better) on the daily roll.", tier: "uncommon", category: "omen", metric: "specialRolls", threshold: 1, chain: "omen" },
  { code: "roll-30", name: "Thirty Omens", description: "Roll an omen quest (Special or better) on 30 different days.", tier: "rare", category: "omen", metric: "specialRolls", threshold: 30, chain: "omen" },
  { code: "special-complete", name: "Chosen Burden", description: "Complete a special quest from the daily roll.", tier: "rare", category: "omen", metric: "specialCompleted", threshold: 1 },
  { code: "rare-roll", name: "The Rare Omen", description: "Roll Legendary or better on the daily omen.", tier: "epic", category: "omen", metric: "rareRolls", threshold: 1, hidden: true },
  { code: "mythic-complete", name: "Myth-Bearer", description: "Complete a Mythic quest.", tier: "legendary", category: "omen", metric: "mythicCompleted", threshold: 1, title: "Myth-Bearer" },
  { code: "god-complete", name: "God's Own Errand", description: "Complete A Quest From God.", tier: "mythic", category: "omen", metric: "godCompleted", threshold: 1, hidden: true, title: "God's Own Errand" },

  // Season of the Forge (4)
  { code: "season-spark", name: "Season of the Forge: Spark", description: "Earn 500 XP during the season.", tier: "uncommon", category: "season", metric: "seasonXp", threshold: 500, chain: "season" },
  { code: "season-flame", name: "Season of the Forge: Flame", description: "Earn 2,000 XP during the season.", tier: "rare", category: "season", metric: "seasonXp", threshold: 2000, chain: "season" },
  { code: "season-white-heat", name: "Season of the Forge: White Heat", description: "Earn 5,000 XP during the season.", tier: "epic", category: "season", metric: "seasonXp", threshold: 5000, chain: "season" },
  { code: "season-deeds", name: "Season of the Forge: Twenty Deeds", description: "Complete 20 quests during the season.", tier: "rare", category: "season", metric: "seasonQuests", threshold: 20, chain: "season" },

  // Targets and the long horizon (3)
  { code: "weeks-target-4", name: "Four Weeks True", description: "Hit your weekly XP target in 4 different weeks.", tier: "uncommon", category: "consistency", metric: "weeksHitTarget", threshold: 4 },
  { code: "dailies-50-hidden", name: "The Quiet Habit", description: "Complete 50 daily quests without chasing the spotlight.", tier: "rare", category: "hidden", metric: "dailyCompleted", threshold: 50, hidden: true },
  { code: "xp-25000", name: "The Living Legend", description: "Earn 25,000 total XP.", tier: "mythic", category: "hidden", metric: "totalXp", threshold: 25000, hidden: true, title: "The Living Legend" },
];

export const ACHIEVEMENT_BY_CODE: Record<string, AchievementDef> = Object.fromEntries(ACHIEVEMENTS.map((a) => [a.code, a]));

export const TITLES: Record<string, string> = Object.fromEntries(
  ACHIEVEMENTS.filter((a) => a.title).map((a) => [a.code, a.title as string]),
);
