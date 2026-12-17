import { randomUUID } from "node:crypto";
import type { DataStore, AuthUser } from "./store";
import { MemoryStore } from "./store";
import { FileStore } from "./fileStore";
import { BlobStore } from "./blobStore";
import { fold, type GameState } from "./fold";
import type { DomainEvent, StoredEvent } from "./types";
import { createSessionToken, hashPassword, isValidEmail, needsRehash, normalizeEmail, passwordProblem, verifyPassword } from "./auth";
import { DomainError, type EngineOutput } from "./engine";
import { starterQuests } from "./starters";
import { isValidTimezone } from "./time";
import { buildView, type StateView } from "./view";

declare global {
  // eslint-disable-next-line no-var
  var __kpMemoryStore: MemoryStore | undefined;
  // eslint-disable-next-line no-var
  var __kpFileStore: FileStore | undefined;
  // eslint-disable-next-line no-var
  var __kpBlobStore: BlobStore | undefined;
}

export function getStore(): DataStore {
  if (process.env.KP_STORE === "memory") {
    if (!globalThis.__kpMemoryStore) globalThis.__kpMemoryStore = new MemoryStore();
    return globalThis.__kpMemoryStore;
  }
  if (process.env.BLOB_READ_WRITE_TOKEN) {
    if (!globalThis.__kpBlobStore) globalThis.__kpBlobStore = new BlobStore();
    return globalThis.__kpBlobStore;
  }
  if (!globalThis.__kpFileStore) globalThis.__kpFileStore = new FileStore();
  return globalThis.__kpFileStore;
}

export function newActionId(): string {
  return `act-${randomUUID()}`;
}

export interface RegistrationInput {
  email: string;
  password: string;
  displayName: string;
  timezone: string;
}

export async function registerUser(input: RegistrationInput, store: DataStore = getStore(), now: Date = new Date()): Promise<{ userId: string; token: string }> {
  const email = normalizeEmail(input?.email ?? "");
  if (!isValidEmail(email)) throw new DomainError("INVALID_EMAIL", "Enter a valid email address.");
  const pwProblem = passwordProblem(input?.password ?? "");
  if (pwProblem) throw new DomainError("WEAK_PASSWORD", pwProblem);
  const displayName = String(input?.displayName ?? "").trim();
  if (displayName.length < 1 || displayName.length > 40) throw new DomainError("INVALID_NAME", "Display name must be 1 to 40 characters.");
  const timezone = String(input?.timezone ?? "UTC");
  if (!isValidTimezone(timezone)) throw new DomainError("INVALID_TIMEZONE", "Timezone is not recognised.");

  const { hash, salt, params } = await hashPassword(input.password);
  const userId = `u-${randomUUID()}`;
  const auth: AuthUser = { userId, email, passwordHash: hash, salt, passwordParams: params, createdAt: now.toISOString() };
  const created = await store.createAuth(auth);
  if (!created) throw new DomainError("EMAIL_TAKEN", "An account with that email already exists. Sign in instead.", 409);
  const actionId = newActionId();
  const iso = now.toISOString();
  const events: StoredEvent[] = [];
  const mkId = () => `ev-${randomUUID()}`;
  events.push({
    id: `${now.getTime().toString(36).padStart(9, "0")}-${mkId()}`,
    at: iso,
    userId,
    actionId,
    type: "profile.updated",
    patch: { displayName, timezone },
    result: { registered: true },
  });
  let offset = 1;
  for (const q of starterQuests(iso)) {
    events.push({
      id: `${(now.getTime() + offset).toString(36).padStart(9, "0")}-${mkId()}`,
      at: new Date(now.getTime() + offset).toISOString(),
      userId,
      type: "quest.suggested",
      quest: q,
    });
    offset += 1;
  }
  try {
    await store.appendEvents(userId, events);
  } catch (e) {
    await store.deleteAuth(email);
    await store.deleteUserData(userId);
    throw e;
  }
  return { userId, token: createSessionToken(userId, now.getTime()) };
}

export async function authenticate(emailRaw: string, password: string, store: DataStore = getStore()): Promise<{ userId: string; token: string } | null> {
  const email = normalizeEmail(emailRaw ?? "");
  if (!isValidEmail(email) || typeof password !== "string") return null;
  const auth = await store.getAuthByEmail(email);
  if (!auth) {
    // Equalise work a little for unknown emails.
    await hashPassword(String(password));
    return null;
  }
  if (!(await verifyPassword(password, auth.salt, auth.passwordHash, auth.passwordParams))) return null;
  if (needsRehash(auth.passwordParams)) {
    try {
      // Upgrade legacy-cost hashes to the current scrypt cost on the next successful sign-in.
      const upgraded = await hashPassword(password);
      await store.updateAuth({ ...auth, passwordHash: upgraded.hash, salt: upgraded.salt, passwordParams: upgraded.params });
    } catch {
      // The old hash stays valid; the next sign-in tries the upgrade again.
    }
  }
  return { userId: auth.userId, token: createSessionToken(auth.userId) };
}

export async function loadGame(userId: string, store: DataStore = getStore(), now: Date = new Date()): Promise<{ state: GameState; events: StoredEvent[] }> {
  const events = await store.listEvents(userId);
  return { state: fold(userId, events, now), events };
}

export interface ActionOutcome {
  state: GameState;
  result: Record<string, unknown>;
  replayed: boolean;
}

const LOCK_TTL_MS = 20_000;
const LOCK_RENEW_MS = 5_000;
const LOCK_WAIT_MS = 8_000;
const LEASE_LOST_MESSAGE = "This change took too long and lost its place in the queue. Nothing was saved. Please try again.";
const localQueues = new Map<string, Promise<void>>();

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function acquireStoreLock(store: DataStore, userId: string): Promise<string> {
  const token = randomUUID();
  const deadline = Date.now() + LOCK_WAIT_MS;
  for (let attempt = 0; ; attempt++) {
    if (await store.acquireLock(userId, token, LOCK_TTL_MS)) return token;
    if (Date.now() >= deadline) {
      throw new DomainError("BUSY", "Another change is still being saved. Please wait a moment and try again.", 409);
    }
    await sleep(Math.min(400, 60 + attempt * 40 + Math.floor(Math.random() * 60)));
  }
}

/**
 * Serialises every write for one user inside this process and, across serverless
 * instances, through a short-lived, token-owned lease in the shared store. The
 * lease is renewed while a slow action runs, and `assertLease` re-checks it
 * before anything is written so a worker that lost its lease saves nothing.
 */
async function withUserLock<T>(store: DataStore, userId: string, fn: (assertLease: () => Promise<void>) => Promise<T>): Promise<T> {
  const key = `${store.kind}:${userId}`;
  const prev = localQueues.get(key) ?? Promise.resolve();
  let release!: () => void;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  const chained = prev.then(() => gate);
  localQueues.set(key, chained);
  await prev.catch(() => undefined);
  try {
    const token = await acquireStoreLock(store, userId);
    let lost = false;
    const timer = setInterval(() => {
      store
        .renewLock(userId, token, LOCK_TTL_MS)
        .then((ok) => {
          if (!ok) lost = true;
        })
        .catch(() => undefined);
    }, LOCK_RENEW_MS);
    timer.unref?.();
    const assertLease = async () => {
      if (lost) throw new DomainError("BUSY", LEASE_LOST_MESSAGE, 409);
      let ok = false;
      try {
        ok = await store.renewLock(userId, token, LOCK_TTL_MS);
      } catch {
        ok = false;
      }
      if (!ok) {
        lost = true;
        throw new DomainError("BUSY", LEASE_LOST_MESSAGE, 409);
      }
    };
    try {
      return await fn(assertLease);
    } finally {
      clearInterval(timer);
      try {
        await store.releaseLock(userId, token);
      } catch {
        // The lease expires on its own if release fails.
      }
    }
  } finally {
    release();
    if (localQueues.get(key) === chained) localQueues.delete(key);
  }
}

export async function runAction(
  userId: string,
  actionIdRaw: string | undefined,
  fn: (state: GameState, actionId: string, now: Date) => EngineOutput | Promise<EngineOutput>,
  store: DataStore = getStore(),
  now: Date = new Date(),
): Promise<ActionOutcome> {
  const actionId = actionIdRaw && /^[A-Za-z0-9_.:-]{8,120}$/.test(actionIdRaw) ? actionIdRaw : newActionId();
  return withUserLock(store, userId, async (assertLease) => {
    const { state } = await loadGame(userId, store, now);
    const prior = state.actions[actionId];
    if (prior) return { state, result: prior.result, replayed: true };
    const output = await fn(state, actionId, now);
    if (output.events.length === 0) {
      return { state, result: output.result, replayed: false };
    }
    await assertLease();
    const toStore: StoredEvent[] = output.events.map((e) => ({ ...(e as DomainEvent), userId } as StoredEvent));
    await store.appendEvents(userId, toStore);
    const fresh = await loadGame(userId, store, now);
    return { state: fresh.state, result: output.result, replayed: false };
  });
}

export async function getView(userId: string, store: DataStore = getStore(), now: Date = new Date()): Promise<StateView> {
  const { state } = await loadGame(userId, store, now);
  return buildView(state, now);
}

export async function getUserState(userId: string, store: DataStore = getStore(), now: Date = new Date()): Promise<GameState> {
  return (await loadGame(userId, store, now)).state;
}

export async function exportUser(userId: string, store: DataStore = getStore(), now: Date = new Date()): Promise<Record<string, unknown>> {
  const { state, events } = await loadGame(userId, store, now);
  return {
    exportedAt: now.toISOString(),
    app: "The King's Path",
    formatVersion: 1,
    profile: state.profile,
    view: buildView(state, now),
    rawEvents: events,
  };
}

export async function deleteAccountWithEmail(userId: string, email: string, password: string, store: DataStore = getStore()): Promise<void> {
  return withUserLock(store, userId, async () => {
    const auth = await store.getAuthByEmail(email);
    if (!auth || auth.userId !== userId) throw new DomainError("NOT_FOUND", "Account not found.", 404);
    if (!(await verifyPassword(password, auth.salt, auth.passwordHash, auth.passwordParams))) throw new DomainError("BAD_PASSWORD", "Password is incorrect.", 401);
    await store.deleteUserData(userId);
    await store.deleteAuth(email);
  });
}
