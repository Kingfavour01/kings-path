import type { ScryptParams } from "./auth";
import type { StoredEvent } from "./types";

export interface AuthUser {
  userId: string;
  email: string;
  passwordHash: string;
  salt: string;
  passwordParams?: ScryptParams;
  createdAt: string;
}

export interface DataStore {
  readonly kind: string;
  listEvents(userId: string): Promise<StoredEvent[]>;
  appendEvents(userId: string, events: StoredEvent[]): Promise<void>;
  deleteUserData(userId: string): Promise<void>;
  getAuthByEmail(email: string): Promise<AuthUser | null>;
  getAuthByUserId(userId: string): Promise<AuthUser | null>;
  createAuth(user: AuthUser): Promise<boolean>;
  /** Replaces an existing auth record, used to upgrade password hashes on sign-in. */
  updateAuth(user: AuthUser): Promise<void>;
  deleteAuth(email: string): Promise<void>;
  /** Atomically claims a short-lived per-user action lease. Returns false when another worker holds an earlier live claim. */
  acquireLock(userId: string, token: string, ttlMs: number): Promise<boolean>;
  /** Extends a lease the caller still holds. Returns false when the lease is gone or expired. */
  renewLock(userId: string, token: string, ttlMs: number): Promise<boolean>;
  /** Releases every lease carrying this exact token. Never touches another holder's lease. */
  releaseLock(userId: string, token: string): Promise<void>;
}

/** In-memory store for unit tests and local experiments. */
export class MemoryStore implements DataStore {
  readonly kind = "memory";
  private events = new Map<string, StoredEvent[]>();
  private auth = new Map<string, AuthUser>();
  private locks = new Map<string, { token: string; expiresAt: number }>();

  async listEvents(userId: string): Promise<StoredEvent[]> {
    return [...(this.events.get(userId) ?? [])];
  }
  async appendEvents(userId: string, events: StoredEvent[]): Promise<void> {
    const list = this.events.get(userId) ?? [];
    list.push(...events);
    this.events.set(userId, list);
  }
  async deleteUserData(userId: string): Promise<void> {
    this.events.delete(userId);
  }
  async getAuthByEmail(email: string): Promise<AuthUser | null> {
    return this.auth.get(email.toLowerCase()) ?? null;
  }
  async getAuthByUserId(userId: string): Promise<AuthUser | null> {
    for (const a of this.auth.values()) if (a.userId === userId) return a;
    return null;
  }
  async createAuth(user: AuthUser): Promise<boolean> {
    const key = user.email.toLowerCase();
    if (this.auth.has(key)) return false;
    this.auth.set(key, user);
    return true;
  }
  async updateAuth(user: AuthUser): Promise<void> {
    this.auth.set(user.email.toLowerCase(), user);
  }
  async deleteAuth(email: string): Promise<void> {
    this.auth.delete(email.toLowerCase());
  }
  async acquireLock(userId: string, token: string, ttlMs: number): Promise<boolean> {
    const now = Date.now();
    const current = this.locks.get(userId);
    if (current && current.expiresAt > now) return false;
    this.locks.set(userId, { token, expiresAt: now + ttlMs });
    return true;
  }
  async renewLock(userId: string, token: string, ttlMs: number): Promise<boolean> {
    const now = Date.now();
    const current = this.locks.get(userId);
    if (!current || current.token !== token || current.expiresAt <= now) return false;
    current.expiresAt = now + ttlMs;
    return true;
  }
  async releaseLock(userId: string, token: string): Promise<void> {
    const current = this.locks.get(userId);
    if (current && current.token === token) this.locks.delete(userId);
  }
}
