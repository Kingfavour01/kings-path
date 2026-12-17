import { beforeEach, describe, expect, it } from "vitest";
import { MemoryStore } from "@/lib/store";
import { authenticate, deleteAccountWithEmail, exportUser, getView, getUserState, loadGame, newActionId, registerUser, runAction } from "@/lib/service";
import {
  acceptQuest,
  addResearchLink,
  coachChatEvents,
  completeQuest,
  concludeInvestigation,
  createInvestigation,
  dismissQuest,
  DomainError,
  draftCoachQuests,
  drawOmen,
  editQuest,
  journalAchievement,
  logActivity,
  logResearchSession,
  precheckCoachChat,
  proposeQuest,
  reverseLedgerEntry,
  updateProfile,
} from "@/lib/engine";
import { deterministicReply } from "@/lib/ai";
import { hashPassword, SCRYPT_LEGACY } from "@/lib/auth";
import { fold } from "@/lib/fold";
import { computeStats } from "@/lib/stats";
import { buildView, VIEW_LIMITS } from "@/lib/view";
import { ACHIEVEMENTS } from "@/lib/achievements";
import type { EngineOutput } from "@/lib/engine";
import type { GameState } from "@/lib/fold";

let store: MemoryStore;
let now: Date;

const PASSWORD = "Pathw0rd!";

async function reg(email: string, name = "Tester", tz = "Africa/Lagos") {
  return registerUser({ email, password: PASSWORD, displayName: name, timezone: tz }, store, now);
}

async function act(userId: string, fn: (s: GameState, actionId: string, now: Date) => EngineOutput, actionId?: string) {
  return runAction(userId, actionId, fn, store, now);
}

async function expectDomainError(p: Promise<unknown>, code: string) {
  try {
    await p;
  } catch (e) {
    expect(e).toBeInstanceOf(DomainError);
    expect((e as DomainError).code).toBe(code);
    return;
  }
  throw new Error(`Expected DomainError ${code} but the call succeeded`);
}

beforeEach(() => {
  store = new MemoryStore();
  now = new Date("2026-12-17T10:00:00Z"); // 11:00 in Lagos
});

describe("registration and honest starting state", () => {
  it("creates a Level 1, 0 XP account with five suggested starter quests and no fake progress", async () => {
    const { userId } = await reg("king@example.com", "The King");
    const view = await getView(userId, store, now);
    expect(view.totalXp).toBe(0);
    expect(view.level.level).toBe(1);
    expect(view.stats.questsCompleted).toBe(0);
    expect(view.stats.currentStreak).toBe(0);
    expect(view.ledger).toHaveLength(0);
    expect(view.achievements.every((a) => !a.unlocked)).toBe(true);
    expect(view.quests).toHaveLength(5);
    expect(view.quests.every((q) => q.status === "suggested" && q.origin === "starter")).toBe(true);
    expect(view.profile.timezone).toBe("Africa/Lagos");
    for (const k of ["CONF", "STR", "SKL", "KNO", "CHA"] as const) expect(view.xp[k]).toBe(0);
  });

  it("rejects duplicate emails, weak passwords and bad timezones", async () => {
    await reg("dup@example.com");
    await expectDomainError(reg("DUP@example.com"), "EMAIL_TAKEN");
    await expectDomainError(registerUser({ email: "weak@example.com", password: "short", displayName: "A", timezone: "UTC" }, store, now), "WEAK_PASSWORD");
    await expectDomainError(registerUser({ email: "tz@example.com", password: PASSWORD, displayName: "A", timezone: "Nowhere/Nope" }, store, now), "INVALID_TIMEZONE");
    await expectDomainError(registerUser({ email: "not-an-email", password: PASSWORD, displayName: "A", timezone: "UTC" }, store, now), "INVALID_EMAIL");
  });

  it("authenticates with the right password only and stores no plaintext password", async () => {
    const { userId } = await reg("auth@example.com");
    expect(await authenticate("auth@example.com", PASSWORD, store)).toMatchObject({ userId });
    expect(await authenticate("auth@example.com", "WrongPass1", store)).toBeNull();
    expect(await authenticate("nobody@example.com", PASSWORD, store)).toBeNull();
    const auth = await store.getAuthByEmail("auth@example.com");
    expect(auth?.passwordHash).not.toContain(PASSWORD);
    expect(auth?.passwordParams?.N).toBe(1 << 17);
  });

  it("still signs in accounts created with the older scrypt cost", async () => {
    const legacy = await hashPassword("LegacyPass1", "legacy-salt", SCRYPT_LEGACY);
    await store.createAuth({
      userId: "u-legacy",
      email: "legacy@example.com",
      passwordHash: legacy.hash,
      salt: legacy.salt,
      createdAt: now.toISOString(),
    });
    expect(await authenticate("legacy@example.com", "LegacyPass1", store)).toMatchObject({ userId: "u-legacy" });
    expect(await authenticate("legacy@example.com", "WrongPass1", store)).toBeNull();
  });
});

describe("quest loop, ledger and XP integrity", () => {
  it("completes a daily quest once per local day and awards split XP from the server", async () => {
    const { userId } = await reg("q@example.com");
    const aid1 = newActionId();
    await act(userId, (s, a) => acceptQuest(s, a, now, "starter-cold-open"), aid1);
    const done = await act(userId, (s, a) => completeQuest(s, a, now, "starter-cold-open"));
    expect(done.result.xpAwarded).toBe(12);
    const state = done.state;
    expect(state.totalXp).toBe(12);
    expect(state.xp.CONF).toBe(12);
    expect(state.ledger).toHaveLength(1);
    expect(state.ledger[0]).toMatchObject({ kind: "quest", attribute: "CONF", delta: 12, refId: "starter-cold-open" });
    expect(state.unlocked["first-quest"]).toBe(now.toISOString());

    // Same local day: refused, nothing appended.
    await expectDomainError(act(userId, (s, a) => completeQuest(s, a, now, "starter-cold-open")), "ALREADY_COMPLETED");
    // Just before Lagos midnight it is still the same day.
    now = new Date("2026-12-17T22:59:59Z");
    await expectDomainError(act(userId, (s, a) => completeQuest(s, a, now, "starter-cold-open")), "ALREADY_COMPLETED");
    const mid = await getUserState(userId, store, now);
    expect(mid.totalXp).toBe(12);
    // Next local day it returns once.
    now = new Date("2026-12-17T23:00:01Z"); // 00:00:01 on 18 Dec in Lagos
    const again = await act(userId, (s, a) => completeQuest(s, a, now, "starter-cold-open"));
    expect(again.result.xpAwarded).toBe(12);
    expect(again.state.totalXp).toBe(24);
    expect(again.state.ledger).toHaveLength(2);
  });

  it("cannot complete a suggested quest and a missed non-starter quest expires", async () => {
    const { userId } = await reg("exp@example.com");
    await expectDomainError(act(userId, (s, a) => completeQuest(s, a, now, "starter-cold-open")), "NOT_ACCEPTED");
    const proposed = await act(userId, (s, a) =>
      proposeQuest(s, a, now, {
        title: "Evening Recall",
        description: "Write down everything I remember from today's lecture without notes, then check the gaps against the slides.",
        cadence: "daily",
        difficulty: "standard",
        durationMinutes: 45,
        sessions: 1,
        attributes: [{ key: "KNO", weight: 1 }],
      }),
    );
    const qid = (proposed.result.quest as { id: string }).id;
    await act(userId, (s, a) => acceptQuest(s, a, now, qid));
    now = new Date("2026-12-17T23:30:00Z"); // next local day: active proposal quest expired
    await expectDomainError(act(userId, (s, a) => completeQuest(s, a, now, qid)), "EXPIRED");
    const view = await getView(userId, store, now);
    expect(view.quests.find((q) => q.id === qid)?.status).toBe("expired");
    expect(view.totalXp).toBe(0);
  });

  it("renews a missed recurring starter quest on the next local day instead of losing it", async () => {
    const { userId } = await reg("renew@example.com");
    await act(userId, (s, a) => acceptQuest(s, a, now, "starter-cold-open"));
    now = new Date("2026-12-17T23:30:00Z"); // 00:30 next local day in Lagos
    const before = await getView(userId, store, now);
    expect(before.quests.find((q) => q.id === "starter-cold-open")?.status).toBe("active");
    const done = await act(userId, (s, a) => completeQuest(s, a, now, "starter-cold-open"));
    expect(done.result.xpAwarded).toBe(12);
    expect(done.state.totalXp).toBe(12);
  });

  it("weekly quests complete once per local week and return next week", async () => {
    const { userId } = await reg("w@example.com");
    await act(userId, (s, a) => acceptQuest(s, a, now, "starter-check-in"));
    const first = await act(userId, (s, a) => completeQuest(s, a, now, "starter-check-in"));
    expect(first.result.xpAwarded).toBe(28);
    expect(first.state.xp.CHA + first.state.xp.CONF).toBe(28);
    await expectDomainError(act(userId, (s, a) => completeQuest(s, a, now, "starter-check-in")), "ALREADY_COMPLETED");
    now = new Date("2026-12-20T22:30:00Z"); // Sunday 23:30 Lagos, same ISO week
    await expectDomainError(act(userId, (s, a) => completeQuest(s, a, now, "starter-check-in")), "ALREADY_COMPLETED");
    now = new Date("2026-12-20T23:30:00Z"); // Monday 00:30 Lagos, new week
    const second = await act(userId, (s, a) => completeQuest(s, a, now, "starter-check-in"));
    expect(second.state.totalXp).toBe(56);
  });

  it("does not award XP twice for a retried submission with the same idempotency key", async () => {
    const { userId } = await reg("idem@example.com");
    await act(userId, (s, a) => acceptQuest(s, a, now, "starter-iron-body"));
    const key = "complete-iron-body-0001";
    const first = await act(userId, (s, a) => completeQuest(s, a, now, "starter-iron-body"), key);
    const second = await act(userId, (s, a) => completeQuest(s, a, now, "starter-iron-body"), key);
    expect(first.replayed).toBe(false);
    expect(second.replayed).toBe(true);
    expect(second.result.xpAwarded).toBe(28);
    const state = await getUserState(userId, store, now);
    expect(state.totalXp).toBe(28);
    expect(state.ledger).toHaveLength(1);
    const { events } = await loadGame(userId, store, now);
    expect(events.filter((e) => e.type === "quest.completed")).toHaveLength(1);
  });

  it("isolates users: one account cannot read or touch another's quests or ledger", async () => {
    const a = await reg("alice@example.com", "Alice");
    const b = await reg("bob@example.com", "Bob");
    await act(a.userId, (s, actId) => acceptQuest(s, actId, now, "starter-iron-body"));
    await act(a.userId, (s, actId) => completeQuest(s, actId, now, "starter-iron-body"));
    const bView = await getView(b.userId, store, now);
    expect(bView.totalXp).toBe(0);
    expect(bView.ledger).toHaveLength(0);
    expect(bView.quests.find((q) => q.id === "starter-iron-body")?.status).toBe("suggested");
    // Bob completing his own copy of the starter quest never touches Alice's ledger.
    await expectDomainError(act(b.userId, (s, actId) => completeQuest(s, actId, now, "starter-iron-body")), "NOT_ACCEPTED");
    // A unique quest created for Alice (her accepted proposal) is invisible to Bob.
    const proposal = await act(a.userId, (s, actId) =>
      proposeQuest(s, actId, now, {
        title: "Alice Private Quest",
        description: "Write one careful page summarising today's lecture and check every claim against the notes.",
        cadence: "daily",
        difficulty: "standard",
        durationMinutes: 30,
        sessions: 1,
        attributes: [{ key: "KNO", weight: 1 }],
      }),
    );
    const aliceQuestId = (proposal.result.quest as { id: string }).id;
    await expectDomainError(act(b.userId, (s, actId) => acceptQuest(s, actId, now, aliceQuestId)), "NOT_FOUND");
    await expectDomainError(act(b.userId, (s, actId) => completeQuest(s, actId, now, aliceQuestId)), "NOT_FOUND");
    await expectDomainError(act(b.userId, (s, actId) => dismissQuest(s, actId, now, aliceQuestId)), "NOT_FOUND");
    const aState = await getUserState(a.userId, store, now);
    expect(aState.totalXp).toBe(28);
    expect(aState.quests[aliceQuestId].status).toBe("suggested");
    expect((await loadGame(b.userId, store, now)).events.every((e) => e.userId === b.userId)).toBe(true);
    const bState = await getUserState(b.userId, store, now);
    expect(bState.totalXp).toBe(0);
    expect(bState.quests[aliceQuestId]).toBeUndefined();
  });

  it("keeps ledger entries append-only and corrects only through reversals", async () => {
    const { userId } = await reg("rev@example.com");
    await act(userId, (s, a) => acceptQuest(s, a, now, "starter-iron-body"));
    const done = await act(userId, (s, a) => completeQuest(s, a, now, "starter-iron-body"));
    const entryId = done.state.ledger[0].id;
    const rev = await act(userId, (s, a) => reverseLedgerEntry(s, a, now, entryId, "test correction"));
    expect(rev.state.ledger).toHaveLength(2);
    expect(rev.state.ledger[0].delta).toBe(28);
    expect(rev.state.ledger[1]).toMatchObject({ kind: "reversal", delta: -28, refId: entryId });
    expect(rev.state.totalXp).toBe(0);
    await expectDomainError(act(userId, (s, a) => reverseLedgerEntry(s, a, now, entryId, "again")), "ALREADY_REVERSED");
  });
});

describe("activity review by the Coach", () => {
  it("approves a detailed log and divides XP across attributes", async () => {
    const { userId } = await reg("train@example.com");
    const out = await act(userId, (s, a) =>
      logActivity(s, a, now, { description: "Completed a 45 minute gym session with squats and presses", category: "training", durationMinutes: 45, effort: 3 }),
    );
    const activity = out.result.activity as { verdict: string; xpAwarded: number; split: { attribute: string; amount: number }[] };
    expect(activity.verdict).toBe("approved");
    expect(activity.xpAwarded).toBe(30);
    expect(activity.split).toEqual([{ attribute: "STR", amount: 24 }, { attribute: "CONF", amount: 6 }]);
    expect(out.state.totalXp).toBe(30);
    expect(out.state.xp.STR).toBe(24);
    expect(out.state.unlocked["activities-1"]).toBeTruthy();
  });

  it("asks for detail on vague or out-of-range logs", async () => {
    const { userId } = await reg("vague@example.com");
    const vague = await act(userId, (s, a) => logActivity(s, a, now, { description: "did stuff", category: "study", durationMinutes: 30, effort: 3 }));
    expect(vague.result.verdict).toBe("needs_detail");
    expect(vague.state.totalXp).toBe(0);
    now = new Date(now.getTime() + 60000);
    const range = await act(userId, (s, a) => logActivity(s, a, now, { description: "Read two chapters of the economics textbook carefully", category: "study", durationMinutes: 2, effort: 3 }));
    expect(range.result.verdict).toBe("needs_detail");
    expect(range.state.totalXp).toBe(0);
  });

  it("rejects duplicates so activity cannot be farmed", async () => {
    const { userId } = await reg("dupe@example.com");
    const input = { description: "Read two chapters of the economics textbook carefully", category: "study" as const, durationMinutes: 40, effort: 3 };
    const first = await act(userId, (s, a) => logActivity(s, a, now, input));
    expect(first.result.verdict).toBe("approved");
    // Same category and duration within 45 minutes of an approved log is refused.
    now = new Date(now.getTime() + 20 * 60000);
    const quickDup = await act(userId, (s, a) => logActivity(s, a, now, { ...input, description: "Studied economics with active recall flashcards at my desk" }));
    expect(quickDup.result.verdict).toBe("rejected");
    expect(quickDup.state.totalXp).toBe(first.state.totalXp);
    // The same claim reworded later the same day is also refused.
    now = new Date(now.getTime() + 40 * 60000);
    const dup = await act(userId, (s, a) => logActivity(s, a, now, { ...input, description: "read two chapters of the economics textbook, carefully!" }));
    expect(dup.result.verdict).toBe("rejected");
    expect(dup.state.totalXp).toBe(first.state.totalXp);
  });

  it("caps extreme durations and marks the verdict adjusted", async () => {
    const { userId } = await reg("cap@example.com");
    const out = await act(userId, (s, a) => logActivity(s, a, now, { description: "Studied advanced calculus problems for four hours straight", category: "study", durationMinutes: 240, effort: 5 }));
    const activity = out.result.activity as { verdict: string; durationMinutes: number; xpAwarded: number };
    expect(activity.verdict).toBe("adjusted");
    expect(activity.durationMinutes).toBe(120);
    expect(activity.xpAwarded).toBeLessThanOrEqual(80);
    expect(out.state.unlocked["adjusted-1"]).toBeTruthy();
  });

  it("never rewards risky, disordered or self-harm behaviour and never punishes rest", async () => {
    const { userId } = await reg("care@example.com");
    const risky = await act(userId, (s, a) => logActivity(s, a, now, { description: "Pushed through injury and trained for 6 hours with no rest", category: "training", durationMinutes: 180, effort: 5 }));
    expect(risky.result.verdict).toBe("rejected");
    expect(risky.state.totalXp).toBe(0);
    now = new Date(now.getTime() + 60000);
    const eating = await act(userId, (s, a) => logActivity(s, a, now, { description: "Skipping meals all day to lose weight fast", category: "character", durationMinutes: 60, effort: 4 }));
    expect(eating.result.verdict).toBe("rejected");
    expect(eating.state.totalXp).toBe(0);
    now = new Date(now.getTime() + 60000);
    const rest = await act(userId, (s, a) => logActivity(s, a, now, { description: "Took a full rest day because I felt unwell and feverish", category: "rest", durationMinutes: 60, effort: 1 }));
    expect(rest.result.verdict).toBe("approved");
    expect(rest.state.totalXp).toBe(0);
    expect(rest.state.stats.activitiesLogged).toBe(3);
  });
});

describe("quest proposals and Coach drafts", () => {
  const good = {
    title: "Morning Lecture Review",
    description: "Review my lecture notes from the day and write a one-page summary in my own words, then check it against the slides.",
    cadence: "daily" as const,
    difficulty: "standard" as const,
    durationMinutes: 45,
    sessions: 1,
    attributes: [{ key: "KNO" as const, weight: 1 }],
  };

  it("sends weak proposals back for detail and rejects dangerous ones", async () => {
    const { userId } = await reg("prop@example.com");
    const weak = await act(userId, (s, a) => proposeQuest(s, a, now, { ...good, description: "study more" }));
    expect(weak.result.verdict).toBe("needs_detail");
    expect(weak.state.quests && Object.keys(weak.state.quests)).toHaveLength(5);
    now = new Date(now.getTime() + 60000);
    const danger = await act(userId, (s, a) => proposeQuest(s, a, now, { ...good, title: "Starve", description: "Skip meals for three days and train until I faint from hunger." }));
    expect(danger.result.verdict).toBe("rejected");
    expect(danger.state.ledger).toHaveLength(0);
  });

  it("approves a sound proposal, lets the user edit, accept and complete it", async () => {
    const { userId } = await reg("prop2@example.com");
    const out = await act(userId, (s, a) => proposeQuest(s, a, now, good));
    expect(out.result.verdict).toBe("approved");
    const quest = out.result.quest as { id: string; status: string; origin: string };
    expect(quest.status).toBe("suggested");
    expect(quest.origin).toBe("proposal");
    expect(out.state.totalXp).toBe(0);
    // Editing a daily quest cannot inflate its workload: the Coach rules run again on edit.
    const edited = await act(userId, (s, a) => editQuest(s, a, now, quest.id, { sessions: 2, title: "Morning Lecture Review, Twice" }));
    expect(edited.result.quest).toMatchObject({ sessions: 1, title: "Morning Lecture Review, Twice" });
    await act(userId, (s, a) => acceptQuest(s, a, now, quest.id));
    await expectDomainError(act(userId, (s, a) => editQuest(s, a, now, quest.id, { title: "Nope" })), "NOT_EDITABLE");
    const done = await act(userId, (s, a) => completeQuest(s, a, now, quest.id, 2));
    expect(done.result.xpAwarded).toBe(35);
    expect(done.state.xp.KNO).toBe(35);
    expect(done.state.unlocked["proposals-1"]).toBeTruthy();
  });

  it("blocks editing a modest suggestion into an inflated one before acceptance", async () => {
    const { userId } = await reg("prop-edit@example.com");
    const out = await act(userId, (s, a) => proposeQuest(s, a, now, good));
    const quest = out.result.quest as { id: string };
    const edited = await act(userId, (s, a) =>
      editQuest(s, a, now, quest.id, { durationMinutes: 240, difficulty: "legendary", sessions: 4, description: "Too short to be detailed." }),
    );
    const q = edited.result.quest as { durationMinutes: number; difficulty: string; sessions: number; coachNote: string };
    expect(q.durationMinutes).toBe(180);
    expect(q.difficulty).toBe("hard");
    expect(q.sessions).toBe(1);
    expect(q.coachNote).toContain("Adjusted on edit");
  });

  it("adjusts inflated proposals instead of accepting them as written", async () => {
    const { userId } = await reg("prop3@example.com");
    const out = await act(userId, (s, a) =>
      proposeQuest(s, a, now, { ...good, cadence: "daily", difficulty: "legendary", durationMinutes: 240, sessions: 3 }),
    );
    expect(out.result.verdict).toBe("adjusted");
    const quest = out.result.quest as { durationMinutes: number; sessions: number; difficulty: string };
    expect(quest.durationMinutes).toBe(180);
    expect(quest.sessions).toBe(1);
    expect(quest.difficulty).toBe("hard");
  });

  it("drafts at most two Coach quests per day and lets the user dismiss them", async () => {
    const { userId } = await reg("draft@example.com");
    const out = await act(userId, (s, a) => draftCoachQuests(s, a, now));
    const quests = out.result.quests as { id: string; origin: string; status: string }[];
    expect(quests).toHaveLength(2);
    expect(quests.every((q) => q.origin === "coach" && q.status === "suggested")).toBe(true);
    await expectDomainError(act(userId, (s, a) => draftCoachQuests(s, a, now)), "DRAFT_LIMIT");
    const dismissed = await act(userId, (s, a) => dismissQuest(s, a, now, quests[0].id));
    expect(dismissed.result.dismissed).toBe(true);
    expect(out.state.totalXp).toBe(0);
  });
});

describe("daily omen roll", () => {
  it("rolls once per local day on the server and returns the stored roll on repeats", async () => {
    const { userId } = await reg("roll@example.com");
    const first = await act(userId, (s, a) => drawOmen(s, a, now, () => 50)); // god band
    expect(first.result.tier).toBe("god");
    const quest = first.result.quest as { id: string; specialTier: string; status: string; xpPreview?: number };
    expect(quest.specialTier).toBe("god");
    expect(quest.status).toBe("active");
    const second = await act(userId, (s, a) => drawOmen(s, a, now, () => 999999));
    expect(second.replayed).toBe(false);
    expect(second.result.replayed).toBe(true);
    expect(second.result.tier).toBe("god");
    expect((second.state.rolls["2026-12-17"] as { tier: string }).tier).toBe("god");
    const { events } = await loadGame(userId, store, now);
    expect(events.filter((e) => e.type === "roll.drawn")).toHaveLength(1);
    // Complete the god quest for 1500 XP (capped) spread over all five attributes.
    const done = await act(userId, (s, a) => completeQuest(s, a, now, quest.id));
    expect(done.result.xpAwarded).toBe(1500);
    const split = done.result.split as { attribute: string; amount: number }[];
    expect(split).toHaveLength(5);
    expect(split.reduce((s, x) => s + x.amount, 0)).toBe(1500);
    expect(done.state.unlocked["god-complete"]).toBeTruthy();
    expect(done.state.unlocked["special-complete"]).toBeTruthy();
    expect(done.state.unlocked["rare-roll"]).toBeTruthy();
    // Next local day: a fresh roll.
    now = new Date("2026-12-18T10:00:00Z");
    const nextDay = await act(userId, (s, a) => drawOmen(s, a, now, () => 500000));
    expect(nextDay.replayed).toBe(false);
    expect(nextDay.result.tier).toBe("none");
    expect(nextDay.result.quest).toBeNull();
  });

  it("awards no quest for the common outcome and cannot claim another day's omen quest", async () => {
    const { userId } = await reg("roll2@example.com");
    const none = await act(userId, (s, a) => drawOmen(s, a, now, () => 999999));
    expect(none.result.tier).toBe("none");
    expect(none.state.totalXp).toBe(0);
    now = new Date("2026-12-18T10:00:00Z");
    const special = await act(userId, (s, a) => drawOmen(s, a, now, () => 20000));
    expect(special.result.tier).toBe("special");
    const q = special.result.quest as { id: string; expiresAt: string };
    // The omen quest expires at the end of its own local day and cannot be claimed later.
    expect(q.expiresAt).toBe("2026-12-18T23:00:00.000Z");
    now = new Date("2026-12-19T10:00:00Z");
    await expectDomainError(act(userId, (s, a) => completeQuest(s, a, now, q.id)), "EXPIRED");
  });
});

describe("research module", () => {
  it("awards KNO XP for sessions, caps daily research XP, and gives one conclusion bonus", async () => {
    const { userId } = await reg("research@example.com");
    const created = await act(userId, (s, a) => createInvestigation(s, a, now, { title: "Roman stoicism", question: "How did Marcus Aurelius handle setback?" }));
    const inv = created.result.investigation as { id: string };
    await expectDomainError(act(userId, (s, a) => concludeInvestigation(s, a, now, inv.id)), "NEEDS_SESSION");
    const s1 = await act(userId, (s, a) => logResearchSession(s, a, now, inv.id, { minutes: 60, notes: "Read Book 5" }));
    expect(s1.result.xpAwarded).toBe(20);
    expect(s1.state.xp.KNO).toBe(20);
    const s2 = await act(userId, (s, a) => logResearchSession(s, a, now, inv.id, { minutes: 180, notes: "Long sitting" }));
    expect(s2.result.xpAwarded).toBe(60);
    const s3 = await act(userId, (s, a) => logResearchSession(s, a, now, inv.id, { minutes: 180, notes: "Third sitting" }));
    expect(s3.result.xpAwarded).toBe(40); // hits the 120 daily cap: 20 + 60 + 40
    const s4 = await act(userId, (s, a) => logResearchSession(s, a, now, inv.id, { minutes: 30, notes: "One more" }));
    expect(s4.result.xpAwarded).toBe(0);
    expect(s4.result.dailyCapReached).toBe(true);
    const concluded = await act(userId, (s, a) => concludeInvestigation(s, a, now, inv.id));
    expect(concluded.result.bonusXp).toBe(25);
    expect(concluded.state.xp.KNO).toBe(145);
    await expectDomainError(act(userId, (s, a) => concludeInvestigation(s, a, now, inv.id)), "ALREADY_CONCLUDED");
    await expectDomainError(act(userId, (s, a) => logResearchSession(s, a, now, inv.id, { minutes: 30 })), "CLOSED");
  });

  it("stores optional external links safely and allows only http(s)", async () => {
    const { userId } = await reg("links@example.com");
    const created = await act(userId, (s, a) => createInvestigation(s, a, now, { title: "Sleep science", question: "What does sleep debt do to memory?" }));
    const inv = created.result.investigation as { id: string };
    const ok = await act(userId, (s, a) => addResearchLink(s, a, now, inv.id, { url: "https://example.org/paper", label: "Nature review" }));
    expect(ok.state.investigations[0].externalLinks).toHaveLength(1);
    await expectDomainError(act(userId, (s, a) => addResearchLink(s, a, now, inv.id, { url: "javascript:alert(1)" })), "INVALID_URL");
    await expectDomainError(act(userId, (s, a) => addResearchLink(s, a, now, "inv-missing", { url: "https://example.org" })), "NOT_FOUND");
  });
});

describe("achievements, journal and titles", () => {
  it("evaluates achievements idempotently from real records", async () => {
    const { userId } = await reg("ach@example.com");
    await act(userId, (s, a) => acceptQuest(s, a, now, "starter-feed-the-mind"));
    await act(userId, (s, a) => completeQuest(s, a, now, "starter-feed-the-mind"));
    const { events } = await loadGame(userId, store, now);
    const once = fold(userId, events, now);
    const twice = fold(userId, events, now);
    expect(once.unlocked).toEqual(twice.unlocked);
    expect(Object.keys(once.unlocked)).toEqual(["first-quest"]);
    expect(once.unlocked["first-quest"]).toBe(now.toISOString());
    expect(Object.keys(once.unlocked).length).toBeLessThan(ACHIEVEMENTS.length);
  });

  it("supports journal notes, equipping earned titles and pinning unlocked achievements only", async () => {
    const { userId } = await reg("title@example.com");
    await expectDomainError(act(userId, (s, a) => journalAchievement(s, a, now, "first-quest", "note")), "LOCKED");
    await act(userId, (s, a) => acceptQuest(s, a, now, "starter-feed-the-mind"));
    await act(userId, (s, a) => completeQuest(s, a, now, "starter-feed-the-mind"));
    const note = await act(userId, (s, a) => journalAchievement(s, a, now, "first-quest", "The first honest step."));
    expect(note.state.journal["first-quest"]).toHaveLength(1);
    const title = await act(userId, (s, a) => updateProfile(s, a, now, { equippedTitle: "The One Who Began", pinned: ["first-quest"] }));
    expect(title.state.profile.equippedTitle).toBe("The One Who Began");
    await expectDomainError(act(userId, (s, a) => updateProfile(s, a, now, { equippedTitle: "The Living Legend" })), "TITLE_LOCKED");
    await expectDomainError(act(userId, (s, a) => updateProfile(s, a, now, { pinned: ["hundred-quests"] })), "PIN_LOCKED");
  });

  it("masks hidden achievements in the public view until unlocked", async () => {
    const { userId } = await reg("hidden@example.com");
    const view = await getView(userId, store, now);
    const hidden = view.achievements.filter((a) => a.hidden);
    expect(hidden.length).toBeGreaterThanOrEqual(5);
    for (const h of hidden) {
      expect(h.unlocked).toBe(false);
      expect(h.name).toBe("Hidden achievement");
      expect(h.description).not.toMatch(/Mythic|25,000|10pm/i);
    }
  });
});

describe("Coach chat and settings", () => {
  it("answers from real records only and never changes XP", async () => {
    const { userId } = await reg("coach@example.com", "Favour");
    const state = await getUserState(userId, store, now);
    const reply = deterministicReply(state, "How am I doing on my progress?", now);
    expect(reply).toContain("Level 1");
    expect(reply).toContain("0 total XP");
    expect(reply).toContain("Favour");
    const text = precheckCoachChat(state, now, "What should I do next?");
    const out = await act(userId, (s, a) => coachChatEvents(s, a, now, text, deterministicReply(s, text, now), "deterministic"));
    expect(out.state.totalXp).toBe(0);
    expect(out.state.coach).toHaveLength(2);
    expect(out.state.ledger).toHaveLength(0);
  });

  it("updates profile settings with validation and exports the account", async () => {
    const { userId } = await reg("set@example.com");
    const out = await act(userId, (s, a) => updateProfile(s, a, now, { weeklyXpTarget: 500, soundEnabled: false, animationIntensity: "full", timezone: "Europe/London" }));
    expect(out.state.profile).toMatchObject({ weeklyXpTarget: 500, soundEnabled: false, animationIntensity: "full", timezone: "Europe/London" });
    await expectDomainError(act(userId, (s, a) => updateProfile(s, a, now, { weeklyXpTarget: 99999 })), "INVALID_TARGET");
    await expectDomainError(act(userId, (s, a) => updateProfile(s, a, now, { animationIntensity: "wild" })), "INVALID_ANIMATION");
    const exported = await exportUser(userId, store, now);
    expect(exported.app).toBe("The King's Path");
    expect(Array.isArray(exported.rawEvents)).toBe(true);
    expect(JSON.stringify(exported)).not.toContain(PASSWORD);
  });

  it("deletes the account and all events after password confirmation", async () => {
    const { userId } = await reg("bye@example.com");
    await act(userId, (s, a) => acceptQuest(s, a, now, "starter-iron-body"));
    await expectDomainError(deleteAccountWithEmail(userId, "bye@example.com", "WrongPass1", store), "BAD_PASSWORD");
    await deleteAccountWithEmail(userId, "bye@example.com", PASSWORD, store);
    expect(await store.getAuthByEmail("bye@example.com")).toBeNull();
    expect(await store.getAuthByUserId(userId)).toBeNull();
    expect(await store.listEvents(userId)).toHaveLength(0);
    expect(await authenticate("bye@example.com", PASSWORD, store)).toBeNull();
  });
});

describe("review hardening", () => {
  it("serialises concurrent actions so double-submits cannot pay twice", async () => {
    const { userId } = await reg("race@example.com");
    await act(userId, (s, a) => acceptQuest(s, a, now, "starter-iron-body"));
    const results = await Promise.allSettled([
      act(userId, (s, a) => completeQuest(s, a, now, "starter-iron-body"), "race-complete-key-0001"),
      act(userId, (s, a) => completeQuest(s, a, now, "starter-iron-body"), "race-complete-key-0002"),
    ]);
    const ok = results.filter((r) => r.status === "fulfilled");
    const failed = results.filter((r) => r.status === "rejected");
    expect(ok).toHaveLength(1);
    expect(failed).toHaveLength(1);
    expect((failed[0] as PromiseRejectedResult).reason).toBeInstanceOf(DomainError);
    const state = await getUserState(userId, store, now);
    expect(state.totalXp).toBe(28);
    expect(state.ledger).toHaveLength(1);
  });

  it("draws at most one omen quest when two roll requests race", async () => {
    const { userId } = await reg("raceroll@example.com");
    await Promise.allSettled([
      act(userId, (s, a) => drawOmen(s, a, now, () => 50), "race-roll-key-0001"),
      act(userId, (s, a) => drawOmen(s, a, now, () => 50), "race-roll-key-0002"),
    ]);
    const { events, state } = await loadGame(userId, store, now);
    expect(events.filter((e) => e.type === "roll.drawn")).toHaveLength(1);
    expect(Object.values(state.quests).filter((q) => q.origin === "roll")).toHaveLength(1);
    expect(state.totalXp).toBe(0);
  });

  it("rate-limits timezone changes and anchors daily quests to the timezone they were accepted in", async () => {
    store = new MemoryStore();
    const t0 = new Date("2026-12-17T22:30:00Z"); // 12:30 in Honolulu, 23:30 in Lagos
    const { userId } = await registerUser({ email: "tz@example.com", password: PASSWORD, displayName: "Traveler", timezone: "Pacific/Honolulu" }, store, t0);
    await runAction(userId, undefined, (s, a) => acceptQuest(s, a, t0, "starter-cold-open"), store, t0);
    const first = await runAction(userId, undefined, (s, a) => completeQuest(s, a, t0, "starter-cold-open"), store, t0);
    expect(first.result.xpAwarded).toBe(12);
    // One change is allowed, then a 7-day cooldown holds.
    await runAction(userId, undefined, (s, a) => updateProfile(s, a, t0, { timezone: "Africa/Lagos" }), store, t0);
    await expectDomainError(runAction(userId, undefined, (s, a) => updateProfile(s, a, t0, { timezone: "UTC" }), store, t0), "TIMEZONE_COOLDOWN");
    const later = new Date(t0.getTime() + 7 * 86400000 + 1000);
    const moved = await runAction(userId, undefined, (s, a) => updateProfile(s, a, later, { timezone: "UTC" }), store, later);
    expect(moved.state.profile.timezone).toBe("UTC");
    // In Lagos it is now 18 Dec, but the quest was accepted in Honolulu where it is still 17 Dec.
    const t1 = new Date("2026-12-17T23:30:00Z");
    await expectDomainError(runAction(userId, undefined, (s, a) => completeQuest(s, a, t1, "starter-cold-open"), store, t1), "ALREADY_COMPLETED");
    const state = await getUserState(userId, store, t1);
    expect(state.totalXp).toBe(12);
  });

  it("caps view history while keeping full history in the export", async () => {
    const { userId } = await reg("cap@example.com");
    const state = await getUserState(userId, store, now);
    const mk = (i: number) => ({ id: `e-${i}`, at: now.toISOString(), kind: "activity" as const, refId: `r-${i}`, attribute: "STR" as const, delta: 1, note: "n", actionId: `a-${i}` });
    state.ledger = Array.from({ length: VIEW_LIMITS.ledger + 25 }, (_, i) => mk(i));
    const actView = buildView(state, now);
    expect(actView.ledger).toHaveLength(VIEW_LIMITS.ledger);
    expect(actView.ledger[0].id).toBe(`e-${VIEW_LIMITS.ledger + 24}`);
    state.activities = Array.from({ length: VIEW_LIMITS.activities + 5 }, (_, i) => ({
      id: `a-${i}`,
      at: now.toISOString(),
      localDate: "2026-12-17",
      description: "d",
      category: "training" as const,
      durationMinutes: 10,
      effort: 3,
      verdict: "approved" as const,
      coachNote: "",
      xpAwarded: 5,
      split: [],
      actionId: `act-${i}`,
    }));
    expect(buildView(state, now).activities).toHaveLength(VIEW_LIMITS.activities);
    const exported = await exportUser(userId, store, now);
    expect(Array.isArray(exported.rawEvents)).toBe(true);
  });

  it("rejects fractional effort and catches duplicates using capped duration", async () => {
    const { userId } = await reg("effort@example.com");
    const fractional = await act(userId, (s, a) => logActivity(s, a, now, { description: "Read two chapters of the economics textbook carefully", category: "study", durationMinutes: 30, effort: 3.5 }));
    expect(fractional.result.verdict).toBe("needs_detail");
    const first = await act(userId, (s, a) => logActivity(s, a, now, { description: "Studied advanced calculus problems for four hours straight", category: "study", durationMinutes: 240, effort: 3 }));
    expect((first.result.activity as { durationMinutes: number }).durationMinutes).toBe(180);
    const dup = await act(userId, (s, a) => logActivity(s, a, now, { description: "Worked through calculus integrals and derivatives without notes", category: "study", durationMinutes: 240, effort: 4 }));
    expect(dup.result.verdict).toBe("rejected");
  });

  it("keeps past weeks measured against the target that was active then", async () => {
    const entry = (id: string, at: string, delta: number) => ({ id, at, kind: "activity" as const, refId: id, attribute: "STR" as const, delta, note: "n", actionId: `h-${id}` });
    const ledger = [entry("w1", "2026-12-08T10:00:00Z", 100), entry("w2", "2026-12-15T10:00:00Z", 100)];
    const changes = [
      { at: "2026-12-01T00:00:00Z", target: 300 },
      { at: "2026-12-14T10:00:00Z", target: 50 },
    ];
    const stats = computeStats({
      ledger,
      activities: [],
      sessions: [],
      investigations: [],
      quests: [],
      rolls: [],
      journal: {},
      weeklyXpTarget: 50,
      weeklyTargetChanges: changes,
      timezone: "UTC",
      now: new Date("2026-12-17T10:00:00Z"),
    });
    // Week 1 had 100 XP against a 300 target; week 2 had 100 XP against the new 50 target.
    expect(stats.weeksHitTarget).toBe(1);
  });
});
