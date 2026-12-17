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
  deleteAuth(email: string): Promise<void>;
  /** Atomically claims a short-lived per-user action lock. Returns false when another worker holds it. */
  acquireLock(userId: string, token: string, ttlMs: number): Promise<boolean>;
  /** Releases the lock only if the caller still owns it. */
  releaseLock(userId: string, token: string): Promise<void>;
}

/** In-memory store for unit tests and local experiments. */
export class MemoryStore implements DataStore {
  readonly kind = "memory";
  private events = new Map<string, StoredEvent[]>();
  private auth = new Map<string, AuthUser>();
  private locks = new Map<string, string>();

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
  async deleteAuth(email: string): Promise<void> {
    this.auth.delete(email.toLowerCase());
  }
  async acquireLock(userId: string, token: string): Promise<boolean> {
    if (this.locks.has(userId)) return false;
    this.locks.set(userId, token);
    return true;
  }
  async releaseLock(userId: string, token: string): Promise<void> {
    if (this.locks.get(userId) === token) this.locks.delete(userId);
  }
}
