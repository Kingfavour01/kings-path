import { randomUUID } from "node:crypto";
import type { DataStore, AuthUser } from "./store";
import { MemoryStore } from "./store";
import { FileStore } from "./fileStore";
import { BlobStore } from "./blobStore";
import { fold, type GameState } from "./fold";
import type { DomainEvent, StoredEvent } from "./types";
import { createSessionToken, hashPassword, isValidEmail, normalizeEmail, passwordProblem, verifyPassword } from "./auth";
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

  const { hash, salt } = hashPassword(input.password);
  const userId = `u-${randomUUID()}`;
  const auth: AuthUser = { userId, email, passwordHash: hash, salt, createdAt: now.toISOString() };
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
    hashPassword(String(password));
    return null;
  }
  if (!verifyPassword(password, auth.salt, auth.passwordHash)) return null;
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

export async function runAction(
  userId: string,
  actionIdRaw: string | undefined,
  fn: (state: GameState, actionId: string, now: Date) => EngineOutput | Promise<EngineOutput>,
  store: DataStore = getStore(),
  now: Date = new Date(),
): Promise<ActionOutcome> {
  const actionId = actionIdRaw && /^[A-Za-z0-9_.:-]{8,120}$/.test(actionIdRaw) ? actionIdRaw : newActionId();
  const { state, events } = await loadGame(userId, store, now);
  const prior = state.actions[actionId];
  if (prior) return { state, result: prior.result, replayed: true };
  const output = await fn(state, actionId, now);
  if (output.events.length === 0) {
    return { state, result: output.result, replayed: false };
  }
  const toStore: StoredEvent[] = output.events.map((e) => ({ ...(e as DomainEvent), userId } as StoredEvent));
  await store.appendEvents(userId, toStore);
  const fresh = await loadGame(userId, store, now);
  return { state: fresh.state, result: output.result, replayed: false };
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
  const auth = await store.getAuthByEmail(email);
  if (!auth || auth.userId !== userId) throw new DomainError("NOT_FOUND", "Account not found.", 404);
  if (!verifyPassword(password, auth.salt, auth.passwordHash)) throw new DomainError("BAD_PASSWORD", "Password is incorrect.", 401);
  await store.deleteUserData(userId);
  await store.deleteAuth(email);
}
