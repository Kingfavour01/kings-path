import type { StoredEvent } from "./types";

export interface AuthUser {
  userId: string;
  email: string;
  passwordHash: string;
  salt: string;
  createdAt: string;
}

export interface DataStore {
  readonly kind: string;
  listEvents(userId: string): Promise<StoredEvent[]>;
  appendEvents(userId: string, events: StoredEvent[]): Promise<void>;
  deleteUserData(userId: string): Promise<void>;
  getAuthByEmail(email: string): Promise<AuthUser | null>;
  createAuth(user: AuthUser): Promise<boolean>;
  deleteAuth(email: string): Promise<void>;
}

/** In-memory store for unit tests and local experiments. */
export class MemoryStore implements DataStore {
  readonly kind = "memory";
  private events = new Map<string, StoredEvent[]>();
  private auth = new Map<string, AuthUser>();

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
  async createAuth(user: AuthUser): Promise<boolean> {
    const key = user.email.toLowerCase();
    if (this.auth.has(key)) return false;
    this.auth.set(key, user);
    return true;
  }
  async deleteAuth(email: string): Promise<void> {
    this.auth.delete(email.toLowerCase());
  }
}
