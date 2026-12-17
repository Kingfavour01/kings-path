import { promises as fs } from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { FileStore } from "@/lib/fileStore";
import { MemoryStore } from "@/lib/store";
import { authenticate, getView, newActionId, registerUser, runAction } from "@/lib/service";
import { DomainError, draftCoachQuests, proposeQuest } from "@/lib/engine";
import { fold } from "@/lib/fold";
import { hashPassword, needsRehash, SCRYPT_CURRENT, SCRYPT_LEGACY } from "@/lib/auth";
import { leaseFileName, leaseWinner, parseLease } from "@/lib/lease";
import { buildCsp } from "@/lib/csp";
import type { DomainEvent, StoredEvent } from "@/lib/types";

const PASSWORD = "Pathw0rd!";
const tempDirs: string[] = [];

async function tempStore(): Promise<FileStore> {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "kp-lease-"));
  tempDirs.push(dir);
  return new FileStore(dir);
}

afterAll(async () => {
  for (const dir of tempDirs) await fs.rm(dir, { recursive: true, force: true });
});

describe("lease helpers", () => {
  it("names, parses and orders claims by creation time then token", () => {
    const a = parseLease(leaseFileName(1000, 21000, "token-b"));
    const b = parseLease(leaseFileName(1000, 21000, "token-a"));
    const c = parseLease(leaseFileName(1001, 21001, "token-0"));
    expect(a && b && c).toBeTruthy();
    expect(parseLease("lock.json")).toBeNull();
    expect(parseLease("not-a-lease.json")).toBeNull();
    expect(leaseWinner([a!, b!, c!])?.token).toBe("token-a");
    expect(leaseWinner([c!, a!])?.token).toBe("token-b");
    expect(leaseWinner([])).toBeNull();
  });
});

describe("FileStore leases", () => {
  it("lets only one live holder in and ignores a late release from an older token", async () => {
    const store = await tempStore();
    expect(await store.acquireLock("u-1", "token-a", 5_000)).toBe(true);
    expect(await store.acquireLock("u-1", "token-b", 5_000)).toBe(false);
    expect(await store.renewLock("u-1", "token-b", 5_000)).toBe(false);
    expect(await store.renewLock("u-1", "token-a", 5_000)).toBe(true);
    await store.releaseLock("u-1", "token-b");
    // Token B's release must not have touched token A's lease.
    expect(await store.renewLock("u-1", "token-a", 5_000)).toBe(true);
    await store.releaseLock("u-1", "token-a");
    expect(await store.renewLock("u-1", "token-a", 5_000)).toBe(false);
    expect(await store.acquireLock("u-1", "token-b", 5_000)).toBe(true);
  });

  it("lets a newcomer take over an expired lease, and the stale holder cannot remove the new lease", async () => {
    const store = await tempStore();
    expect(await store.acquireLock("u-2", "stale-token", 25)).toBe(true);
    await new Promise((resolve) => setTimeout(resolve, 60));
    expect(await store.renewLock("u-2", "stale-token", 25)).toBe(false);
    expect(await store.acquireLock("u-2", "fresh-token", 5_000)).toBe(true);
    // Late release from the expired holder deletes only claims with its own token.
    await store.releaseLock("u-2", "stale-token");
    expect(await store.renewLock("u-2", "fresh-token", 5_000)).toBe(true);
    // And the fresh lease is the only one left on disk.
    const files = await fs.readdir(path.join(tempDirs[tempDirs.length - 1], "locks", "u-2"));
    expect(files).toHaveLength(1);
    expect(parseLease(files[0])?.token).toBe("fresh-token");
  });

  it("renewal keeps the original creation time so queue order does not change", async () => {
    const store = await tempStore();
    expect(await store.acquireLock("u-3", "token-renew", 1_000)).toBe(true);
    const before = parseLease((await fs.readdir(path.join(tempDirs[tempDirs.length - 1], "locks", "u-3")))[0])!;
    await new Promise((resolve) => setTimeout(resolve, 50));
    // Renew with a longer TTL than the lease started with, so a fresh claim is written.
    expect(await store.renewLock("u-3", "token-renew", 5_000)).toBe(true);
    const files = await fs.readdir(path.join(tempDirs[tempDirs.length - 1], "locks", "u-3"));
    // Old claim removed, renewed claim keeps createdAt and now expires far later.
    expect(files).toHaveLength(1);
    const after = parseLease(files[0])!;
    expect(after.createdAt).toBe(before.createdAt);
    expect(after.expiresAt).toBeGreaterThan(before.expiresAt);
  });
});

class LostLeaseStore extends MemoryStore {
  override async renewLock(): Promise<boolean> {
    return false;
  }
}

describe("action lease handling", () => {
  let store: MemoryStore;
  let now: Date;
  beforeEach(() => {
    store = new MemoryStore();
    now = new Date("2026-12-17T10:00:00Z");
  });

  it("saves nothing when the lease cannot be confirmed before the write", async () => {
    const { userId } = await registerUser({ email: "lost@example.com", password: PASSWORD, displayName: "Tester", timezone: "UTC" }, store, now);
    const before = await store.listEvents(userId);
    const lost = new LostLeaseStore();
    await lost.appendEvents(userId, before);
    const actionId = newActionId();
    let threw: unknown = null;
    try {
      await runAction(userId, actionId, (state, aid, at) => proposeQuest(state, aid, at, validProposal()), lost, now);
    } catch (e) {
      threw = e;
    }
    expect(threw).toBeInstanceOf(DomainError);
    expect((threw as DomainError).code).toBe("BUSY");
    const after = await lost.listEvents(userId);
    expect(after).toHaveLength(before.length);
  });
});

function validProposal() {
  return {
    title: "Read one chapter",
    description: "Read one chapter of a serious book and write five honest sentences about what it argued.",
    cadence: "daily" as const,
    difficulty: "standard" as const,
    durationMinutes: 30,
    sessions: 1,
    attributes: [{ key: "KNO" as const, weight: 1 }],
  };
}

describe("single-event atomic actions", () => {
  let store: MemoryStore;
  let now: Date;
  beforeEach(() => {
    store = new MemoryStore();
    now = new Date("2026-12-17T10:00:00Z");
  });

  it("stores a proposal and its approved quest in one event, and replays without duplicating either", async () => {
    const { userId } = await registerUser({ email: "prop@example.com", password: PASSWORD, displayName: "Tester", timezone: "UTC" }, store, now);
    const actionId = "act-propose-single-1";
    const first = await runAction(userId, actionId, (s, a, at) => proposeQuest(s, a, at, validProposal()), store, now);
    const eventsAfterFirst = await store.listEvents(userId);
    const proposalEvents = eventsAfterFirst.filter((e) => e.type === "quest.proposed");
    expect(proposalEvents).toHaveLength(1);
    expect(proposalEvents[0].actionId).toBe(actionId);
    const embedded = (proposalEvents[0] as Extract<DomainEvent, { type: "quest.proposed" }>).suggestedQuests ?? [];
    expect(embedded).toHaveLength(1);
    expect(proposalEvents[0].result?.proposal).toBeTruthy();

    const second = await runAction(userId, actionId, (s, a, at) => proposeQuest(s, a, at, validProposal()), store, now);
    expect(second.replayed).toBe(true);
    expect((second.result.proposal as { id: string }).id).toBe((first.result.proposal as { id: string }).id);
    expect((await store.listEvents(userId)).length).toBe(eventsAfterFirst.length);
    const state = fold(userId, await store.listEvents(userId), now);
    expect(state.proposals).toHaveLength(1);
    expect(Object.keys(state.quests).filter((id) => state.quests[id].origin === "proposal")).toHaveLength(1);
  });

  it("still folds legacy proposal events that stored the quest as a separate follow-up", async () => {
    const { userId } = await registerUser({ email: "legacy@example.com", password: PASSWORD, displayName: "Tester", timezone: "UTC" }, store, now);
    const out = proposeQuest(fold(userId, await store.listEvents(userId), now), "act-legacy-1", now, validProposal());
    const combined = out.events[0] as Extract<DomainEvent, { type: "quest.proposed" }>;
    const quest = combined.suggestedQuests?.[0];
    expect(quest).toBeTruthy();
    const legacy: StoredEvent[] = [
      { ...combined, suggestedQuests: undefined, userId } as StoredEvent,
      { id: "legacy-follow-up", at: now.toISOString(), userId, type: "quest.suggested", quest: quest! },
    ];
    const state = fold(userId, legacy, now);
    expect(state.proposals).toHaveLength(1);
    expect(state.quests[quest!.id]?.status).toBe("suggested");
  });

  it("stores a Coach draft batch as one event and replays it cleanly", async () => {
    const { userId } = await registerUser({ email: "draft@example.com", password: PASSWORD, displayName: "Tester", timezone: "UTC" }, store, now);
    const actionId = "act-draft-single-1";
    const first = await runAction(userId, actionId, (s, a, at) => draftCoachQuests(s, a, at), store, now);
    const events = await store.listEvents(userId);
    const draftEvents = events.filter((e) => e.actionId === actionId);
    expect(draftEvents).toHaveLength(1);
    expect(draftEvents[0].type).toBe("quests.drafted");
    const drafted = (first.result.quests as { id: string }[]) ?? [];
    expect(drafted.length).toBeGreaterThan(0);
    const viewAfterFirst = await getView(userId, store, now);
    for (const q of drafted) expect(viewAfterFirst.quests.some((vq) => vq.id === q.id)).toBe(true);

    const second = await runAction(userId, actionId, (s, a, at) => draftCoachQuests(s, a, at), store, now);
    expect(second.replayed).toBe(true);
    expect((await store.listEvents(userId)).length).toBe(events.length);
    const viewAfterSecond = await getView(userId, store, now);
    expect(viewAfterSecond.quests.filter((q) => q.origin === "coach")).toHaveLength(drafted.length);
  });
});

describe("password hash upgrade and CSP", () => {
  it("upgrades a legacy scrypt hash to the current cost on the next successful sign-in", async () => {
    const store = new MemoryStore();
    const legacy = await hashPassword(PASSWORD, undefined, SCRYPT_LEGACY);
    await store.createAuth({
      userId: "u-legacy",
      email: "old@example.com",
      passwordHash: legacy.hash,
      salt: legacy.salt,
      passwordParams: legacy.params,
      createdAt: "2026-01-01T00:00:00Z",
    });
    expect(needsRehash(legacy.params)).toBe(true);
    const session = await authenticate("old@example.com", PASSWORD, store);
    expect(session?.userId).toBe("u-legacy");
    const updated = await store.getAuthByEmail("old@example.com");
    expect(updated?.passwordParams?.N).toBe(SCRYPT_CURRENT.N);
    expect(needsRehash(updated?.passwordParams)).toBe(false);
    expect((await authenticate("old@example.com", PASSWORD, store))?.userId).toBe("u-legacy");
    expect(await authenticate("old@example.com", "wrong-password-1", store)).toBeNull();
  });

  it("builds a production CSP that requires nonces for scripts and never allows unsafe-inline scripts", () => {
    const prod = buildCsp("abc123", false);
    expect(prod).toContain("script-src 'self' 'nonce-abc123' 'strict-dynamic'");
    expect(prod).not.toContain("unsafe-eval");
    expect(prod).not.toMatch(/script-src[^;]*unsafe-inline/);
    expect(prod).toContain("object-src 'none'");
    expect(prod).toContain("frame-ancestors 'none'");
    expect(prod).toContain("upgrade-insecure-requests");
    const dev = buildCsp("zzz", true);
    expect(dev).toContain("'unsafe-eval'");
    expect(dev).not.toContain("upgrade-insecure-requests");
  });
});
