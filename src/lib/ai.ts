import type { CoachMessage } from "./types";
import { ATTRIBUTES } from "./types";
import { ACHIEVEMENTS, RARITY_META, TITLES } from "./achievements";
import { deriveTitles, type GameState } from "./fold";
import { levelInfo } from "./leveling";
import { todayXpFor, weekXpFor } from "./review";
import { localDate } from "./time";

export interface AiProvider {
  name: string;
  complete(system: string, messages: { role: "user" | "assistant"; content: string }[]): Promise<string>;
}

/** Provider abstraction. If no key is configured the deterministic Coach answers. */
export function getAiProvider(env: NodeJS.ProcessEnv = process.env): AiProvider | null {
  const timeout = () => AbortSignal.timeout(20000);
  if (env.OPENAI_API_KEY) {
    const base = (env.OPENAI_BASE_URL || "https://api.openai.com/v1").replace(/\/$/, "");
    const model = env.AI_MODEL || "gpt-4o-mini";
    return {
      name: `openai:${model}`,
      async complete(system, messages) {
        const res = await fetch(`${base}/chat/completions`, {
          method: "POST",
          headers: { "content-type": "application/json", authorization: `Bearer ${env.OPENAI_API_KEY}` },
          body: JSON.stringify({ model, temperature: 0.4, max_tokens: 400, messages: [{ role: "system", content: system }, ...messages] }),
          signal: timeout(),
        });
        if (!res.ok) throw new Error(`AI provider error ${res.status}`);
        const data = await res.json();
        const text = data?.choices?.[0]?.message?.content;
        if (typeof text !== "string" || !text.trim()) throw new Error("Empty AI reply");
        return text.trim();
      },
    };
  }
  if (env.ANTHROPIC_API_KEY) {
    const model = env.AI_MODEL || "claude-3-5-haiku-latest";
    return {
      name: `anthropic:${model}`,
      async complete(system, messages) {
        const res = await fetch("https://api.anthropic.com/v1/messages", {
          method: "POST",
          headers: { "content-type": "application/json", "x-api-key": env.ANTHROPIC_API_KEY as string, "anthropic-version": "2023-06-01" },
          body: JSON.stringify({ model, max_tokens: 400, system, messages }),
          signal: timeout(),
        });
        if (!res.ok) throw new Error(`AI provider error ${res.status}`);
        const data = await res.json();
        const text = data?.content?.[0]?.text;
        if (typeof text !== "string" || !text.trim()) throw new Error("Empty AI reply");
        return text.trim();
      },
    };
  }
  if (env.GEMINI_API_KEY) {
    const model = env.AI_MODEL || "gemini-2.0-flash";
    return {
      name: `gemini:${model}`,
      async complete(system, messages) {
        const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${env.GEMINI_API_KEY}`, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            system_instruction: { parts: [{ text: system }] },
            contents: messages.map((m) => ({ role: m.role === "assistant" ? "model" : "user", parts: [{ text: m.content }] })),
            generationConfig: { temperature: 0.4, maxOutputTokens: 400 },
          }),
          signal: timeout(),
        });
        if (!res.ok) throw new Error(`AI provider error ${res.status}`);
        const data = await res.json();
        const text = data?.candidates?.[0]?.content?.parts?.map((p: { text?: string }) => p.text || "").join("");
        if (typeof text !== "string" || !text.trim()) throw new Error("Empty AI reply");
        return text.trim();
      },
    };
  }
  return null;
}

export function coachSnapshot(state: GameState, now: Date): Record<string, unknown> {
  const info = levelInfo(state.totalXp);
  const completed = Object.values(state.quests).filter((q) => q.status === "completed");
  const active = Object.values(state.quests).filter((q) => q.status === "active" && (!q.expiresAt || Date.parse(q.expiresAt) > now.getTime()));
  const suggested = Object.values(state.quests).filter((q) => q.status === "suggested");
  return {
    asOf: now.toISOString(),
    displayName: state.profile.displayName || "the user",
    overall: { level: info.level, totalXp: state.totalXp, xpIntoLevel: info.xpIntoLevel, xpForNext: info.xpForNext },
    attributes: Object.fromEntries(
      ATTRIBUTES.map((k) => [k, { ...levelInfo(state.xp[k]), xp: state.xp[k], name: k }]),
    ),
    streaks: { current: state.stats.currentStreak, longest: state.stats.longestStreak, activeDays: state.stats.activeDays },
    todayXp: todayXpFor(state, now),
    weekXp: weekXpFor(state, now),
    weeklyXpTarget: state.profile.weeklyXpTarget,
    quests: { completed: completed.length, active: active.map((q) => q.title), suggested: suggested.map((q) => q.title) },
    activities: { logged: state.stats.activitiesLogged, approved: state.stats.activitiesApproved, adjusted: state.stats.activitiesAdjusted },
    research: { sessions: state.stats.researchSessions, minutes: state.stats.researchMinutes, concluded: state.stats.investigationsConcluded },
    achievements: {
      unlocked: Object.keys(state.unlocked).length,
      total: ACHIEVEMENTS.length,
      recent: Object.entries(state.unlocked).sort((a, b) => (a[1] < b[1] ? 1 : -1)).slice(0, 5).map(([code]) => code),
    },
    titles: deriveTitles(state.unlocked).map((t) => t.title),
    season: { name: "Season of the Forge", xp: state.stats.seasonXp, quests: state.stats.seasonQuests },
    omen: { drawnToday: Boolean(state.rolls[localDate(now, state.profile.timezone)]) },
  };
}

export function buildCoachSystemPrompt(snapshot: Record<string, unknown>): string {
  return [
    "You are the Coach inside The King's Path, an iron-mind progression app.",
    "You may only use the PROGRESS DATA below. Never invent quests, achievements, XP, dates, streaks or numbers that are not in it.",
    "You never award XP, levels, achievements, titles or quest completions. Only the server does that.",
    "You never encourage overtraining, starving, sleep deprivation, self-harm or reckless behaviour. Rest and setbacks are never punished.",
    "Be direct, warm and concise: at most 120 words. Use plain language. If data needed to answer is missing, say so.",
    "Address the user by their display name if present.",
    "PROGRESS DATA (JSON):",
    JSON.stringify(snapshot),
  ].join("\n");
}

function pct(n: number): string {
  return `${Math.round(n * 100)}%`;
}

/** Deterministic Coach: every sentence is derived from real records in state. */
export function deterministicReply(state: GameState, message: string, now: Date): string {
  const text = message.toLowerCase();
  const info = levelInfo(state.totalXp);
  const name = state.profile.displayName?.trim() || "King";
  const tz = state.profile.timezone;
  const has = (...words: string[]) => words.some((w) => text.includes(w));
  const ranked = [...ATTRIBUTES].sort((a, b) => state.xp[a] - state.xp[b]);
  const weakest = ranked[0];
  const strongest = ranked[ranked.length - 1];
  const nextWeak = levelInfo(state.xp[weakest]);
  const suggests = Object.values(state.quests).filter((q) => q.status === "suggested");
  const active = Object.values(state.quests).filter((q) => q.status === "active" && (!q.expiresAt || Date.parse(q.expiresAt) > now.getTime()));

  if (has("rest", "sick", "ill ", "illness", "injured", "injury", "burnout", "burnt out", "exhausted", "tired", "can't today", "cant today", "missed")) {
    return `${name}, rest and setbacks are part of the path, not a debt. Nothing is subtracted from your ${state.totalXp} XP and your streak only counts active days, so it is not punished for rest. Log it honestly under Activity as Rest or Setback if you want a record, and come back to ${active.length > 0 ? `"${active[0].title}"` : "one small quest"} when you are able.`;
  }
  if (has("level", "progress", "how am i", "how am i doing", "stats", "overview", "summary")) {
    return `${name}, you are Level ${info.level} with ${state.totalXp} total XP. ${info.maxed ? "You have reached the current level cap." : `You need ${info.xpForNext - info.xpIntoLevel} more XP for Level ${info.level + 1} (${pct(info.progress)} of the way).`} Strongest attribute: ${strongest} at Level ${levelInfo(state.xp[strongest]).level}. Weakest: ${weakest} at Level ${nextWeak.level}, ${nextWeak.xpForNext - nextWeak.xpIntoLevel} XP from its next level.`;
  }
  if (has("what next", "what should i", "next step", "focus", "recommend", "advice", "what now", "suggest")) {
    const openLine = active.length > 0 ? `Finish "${active[0].title}" first; it is already on your board.` : suggests.length > 0 ? `Accept one of your ${suggests.length} waiting suggestions, starting with "${suggests[0].title}".` : "Draft a quest with the Coach or write your own proposal on the Quests page.";
    return `${name}, your lowest attribute is ${weakest} (Level ${nextWeak.level}, ${state.xp[weakest]} XP). ${openLine} Today you have earned ${todayXpFor(state, now)} XP; your week stands at ${weekXpFor(state, now)} of ${state.profile.weeklyXpTarget} XP.`;
  }
  if (has("achievement", "badge", "title", "unlock")) {
    const unlockedCount = Object.keys(state.unlocked).length;
    const nextUp = ACHIEVEMENTS.filter((a) => !state.unlocked[a.code]).sort((a, b) => b.threshold - a.threshold ? 0 : 0);
    const closest = ACHIEVEMENTS.filter((a) => !state.unlocked[a.code] && !a.hidden)
      .map((a) => ({ a, ratio: (state.stats[a.metric] ?? 0) / a.threshold }))
      .sort((x, y) => y.ratio - x.ratio)[0];
    const titles = deriveTitles(state.unlocked).map((t) => t.title);
    const titleLine = titles.length > 0 ? `Titles earned: ${titles.join(", ")}.` : "No titles earned yet.";
    const closeLine = closest ? `Closest visible achievement: "${closest.a.name}" (${RARITY_META[closest.a.tier].label}) at ${Math.min(100, Math.round(closest.ratio * 100))}%, needing ${closest.a.description.toLowerCase()}` : "Every visible achievement is unlocked.";
    void nextUp;
    return `${name}, you have unlocked ${unlockedCount} of ${ACHIEVEMENTS.length} achievements. ${closeLine} ${titleLine}`;
  }
  if (has("streak", "consistent", "consistency", "days in a row")) {
    return `${name}, your current streak is ${state.stats.currentStreak} day${state.stats.currentStreak === 1 ? "" : "s"} and your longest is ${state.stats.longestStreak}. You have earned XP on ${state.stats.activeDays} different days, with ${state.stats.questsCompleted} quests completed in total.`;
  }
  if (has("research", "investigation", "study", "knowledge")) {
    return `${name}, you have logged ${state.stats.researchSessions} research sessions totalling ${state.stats.researchMinutes} minutes, and concluded ${state.stats.investigationsConcluded} investigations. Knowledge is at Level ${levelInfo(state.xp.KNO).level} with ${state.xp.KNO} XP.`;
  }
  if (has("week", "target", "goal")) {
    const week = weekXpFor(state, now);
    const target = state.profile.weeklyXpTarget;
    return `${name}, this local week you have earned ${week} of your ${target} XP target (${pct(Math.min(1, week / target))}). ${week >= target ? "Target met. Anything more is surplus, not obligation." : `${target - week} XP remains.`} You have hit the target in ${state.stats.weeksHitTarget} week${state.stats.weeksHitTarget === 1 ? "" : "s"} so far.`;
  }
  if (has("attribute", "conf", "strength", "skill", "character", "weak")) {
    const lines = ATTRIBUTES.map((k) => `${k} Level ${levelInfo(state.xp[k]).level} (${state.xp[k]} XP)`).join(", ");
    return `${name}, your attributes stand at: ${lines}. Weakest is ${weakest}; strongest is ${strongest}. XP splits across attributes when a quest trains more than one, and the parts always add up to the same award.`;
  }
  if (has("omen", "roll", "special", "legendary", "mythic", "god")) {
    const today = localDate(now, tz);
    const roll = state.rolls[today];
    return roll ? `${name}, today's omen has been drawn: ${roll.tier === "none" ? "no special quest today" : `${roll.tier.toUpperCase()} omen`} on ${roll.localDate}. It happens once per local day on the server.` : `${name}, today's omen has not been drawn yet. Roll it on the Overview page: 2% Special, 1% Legendary, 0.1% Mythic, 0.01% A Quest From God. One roll per local day.`;
  }
  if (has("hello", "hi ", "hey", "good morning", "good evening") || text.trim().length < 4) {
    return `${name}. Level ${info.level}, ${state.totalXp} XP, ${state.stats.currentStreak}-day streak. Ask me about progress, your weakest attribute, achievements, research, this week's target, or what to do next.`;
  }
  return `${name}, from your real records: Level ${info.level} with ${state.totalXp} XP. Weakest attribute ${weakest} at Level ${nextWeak.level}. ${state.stats.currentStreak}-day streak, ${weekXpFor(state, now)}/${state.profile.weeklyXpTarget} XP this week, ${Object.keys(state.unlocked).length} of ${ACHIEVEMENTS.length} achievements unlocked. Ask about progress, what to do next, achievements, streaks, research or your weekly target.`;
}

export async function coachReply(state: GameState, message: string, now: Date, env: NodeJS.ProcessEnv = process.env): Promise<{ reply: string; provider: string }> {
  const provider = getAiProvider(env);
  if (!provider) return { reply: deterministicReply(state, message, now), provider: "deterministic" };
  try {
    const snapshot = coachSnapshot(state, now);
    const history: { role: "user" | "assistant"; content: string }[] = state.coach.slice(-10).map((m) => ({ role: m.role, content: m.content }));
    history.push({ role: "user", content: message });
    let reply = await provider.complete(buildCoachSystemPrompt(snapshot), history);
    reply = reply.slice(0, 2000);
    // Tiny numeric guard: the AI may not claim numbers absent from the snapshot.
    const allowed = JSON.stringify(snapshot).replace(/[^0-9]/g, " ");
    const allowedNums = new Set(allowed.split(/\s+/).filter(Boolean));
    const claimed = reply.match(/\b\d{1,6}\b/g) || [];
    const rogue = claimed.filter((n) => !allowedNums.has(n) && !["1", "2", "3", "4", "5", "10", "120"].includes(n));
    if (rogue.length > 2) return { reply: deterministicReply(state, message, now), provider: "deterministic-fallback" };
    return { reply, provider: provider.name };
  } catch {
    return { reply: deterministicReply(state, message, now), provider: "deterministic-fallback" };
  }
}

export type { CoachMessage };
export { TITLES };
