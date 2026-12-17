import { createHash } from "node:crypto";
import { del, get, list, put } from "@vercel/blob";
import type { StoredEvent } from "./types";
import type { AuthUser, DataStore } from "./store";
import { leaseFileName, leaseWinner, parseLease, type ParsedLease } from "./lease";

function emailKey(email: string): string {
  return createHash("sha256").update(email.trim().toLowerCase()).digest("hex");
}

function isExistsError(e: unknown): boolean {
  const msg = String((e as Error)?.message || e);
  return /already exists|blob.*exists|overwrite|409/i.test(msg);
}

async function readJson<T>(pathname: string): Promise<T | null> {
  const res = await get(pathname, { access: "private", useCache: false });
  if (!res || res.statusCode !== 200 || !res.stream) return null;
  try {
    const text = await new Response(res.stream).text();
    return JSON.parse(text) as T;
  } catch {
    return null;
  }
}

async function deletePath(pathname: string): Promise<void> {
  const res = await get(pathname, { access: "private", useCache: false });
  if (res && res.statusCode === 200 && res.blob?.url) await del(res.blob.url);
}

async function listAll(prefix: string): Promise<{ pathname: string; url: string }[]> {
  const out: { pathname: string; url: string }[] = [];
  let cursor: string | undefined;
  for (let page = 0; page < 50; page++) {
    const res = await list({ prefix, limit: 1000, cursor });
    for (const b of res.blobs) out.push({ pathname: b.pathname, url: b.url });
    if (!res.hasMore || !res.cursor) break;
    cursor = res.cursor;
  }
  return out;
}

interface BlobLease extends ParsedLease {
  url: string;
}

/**
 * Production store on Vercel Blob. Each event is its own immutable, private blob
 * under kp/u/<userId>/ev/. The event stream is append-only and per-user; auth
 * records live under kp/auth/<sha256(email)>.json and never contain secrets in clear text.
 * Action leases are unique blobs under kp/u/<userId>/locks/ (see lease.ts).
 */
export class BlobStore implements DataStore {
  readonly kind = "vercel-blob";

  async listEvents(userId: string): Promise<StoredEvent[]> {
    const prefix = `kp/u/${userId}/ev/`;
    const blobs = await listAll(prefix);
    const out: StoredEvent[] = [];
    const concurrency = 8;
    for (let i = 0; i < blobs.length; i += concurrency) {
      const batch = blobs.slice(i, i + concurrency);
      const rows = await Promise.all(batch.map((b) => readJson<StoredEvent>(b.pathname)));
      for (const r of rows) if (r && r.type) out.push(r);
    }
    return out.filter((e) => e.userId === userId);
  }

  async appendEvents(userId: string, events: StoredEvent[]): Promise<void> {
    for (const ev of events) {
      const safe = ev.id.replace(/[^A-Za-z0-9_-]/g, "");
      const stamp = String(ev.at).replace(/[^0-9]/g, "").padStart(17, "0");
      await put(`kp/u/${userId}/ev/${stamp}-${safe}.json`, JSON.stringify(ev), {
        access: "private",
        addRandomSuffix: false,
        allowOverwrite: false,
        contentType: "application/json",
      });
    }
  }

  async deleteUserData(userId: string): Promise<void> {
    const blobs = await listAll(`kp/u/${userId}/`);
    for (let i = 0; i < blobs.length; i += 100) {
      await del(blobs.slice(i, i + 100).map((b) => b.url));
    }
  }

  private authPath(email: string): string {
    return `kp/auth/${emailKey(email)}.json`;
  }

  private authIndexPath(userId: string): string {
    return `kp/auth-by-user/${userId}.json`;
  }

  private leasesPrefix(userId: string): string {
    if (!/^[A-Za-z0-9_-]+$/.test(userId)) throw new Error("invalid userId");
    return `kp/u/${userId}/locks/`;
  }

  private async listLeases(prefix: string): Promise<{ live: BlobLease[]; expired: BlobLease[] }> {
    const blobs = await listAll(prefix);
    const now = Date.now();
    const live: BlobLease[] = [];
    const expired: BlobLease[] = [];
    for (const b of blobs) {
      const parsed = parseLease(b.pathname.slice(b.pathname.lastIndexOf("/") + 1));
      if (!parsed) continue;
      const lease: BlobLease = { ...parsed, url: b.url };
      if (lease.expiresAt > now) live.push(lease);
      else expired.push(lease);
    }
    return { live, expired };
  }

  async getAuthByEmail(email: string): Promise<AuthUser | null> {
    return readJson<AuthUser>(this.authPath(email));
  }

  async getAuthByUserId(userId: string): Promise<AuthUser | null> {
    if (!/^[A-Za-z0-9_-]+$/.test(userId)) return null;
    const idx = await readJson<{ email?: string }>(this.authIndexPath(userId));
    if (!idx?.email) return null;
    const auth = await this.getAuthByEmail(idx.email);
    return auth && auth.userId === userId ? auth : null;
  }

  async createAuth(user: AuthUser): Promise<boolean> {
    const pathname = this.authPath(user.email);
    try {
      await put(pathname, JSON.stringify(user), {
        access: "private",
        addRandomSuffix: false,
        allowOverwrite: false,
        contentType: "application/json",
      });
    } catch (e) {
      if (isExistsError(e)) return false;
      throw e;
    }
    try {
      await put(this.authIndexPath(user.userId), JSON.stringify({ email: user.email }), {
        access: "private",
        addRandomSuffix: false,
        allowOverwrite: true,
        contentType: "application/json",
      });
    } catch (e) {
      await deletePath(pathname);
      throw e;
    }
    return true;
  }

  async updateAuth(user: AuthUser): Promise<void> {
    await put(this.authPath(user.email), JSON.stringify(user), {
      access: "private",
      addRandomSuffix: false,
      allowOverwrite: true,
      contentType: "application/json",
    });
  }

  async deleteAuth(email: string): Promise<void> {
    const auth = await this.getAuthByEmail(email);
    await deletePath(this.authPath(email));
    if (auth?.userId) await deletePath(this.authIndexPath(auth.userId));
  }

  async acquireLock(userId: string, token: string, ttlMs: number): Promise<boolean> {
    const prefix = this.leasesPrefix(userId);
    const now = Date.now();
    const expiresAt = now + ttlMs;
    const ownPath = `${prefix}${leaseFileName(now, expiresAt, token)}`;
    // Create-only write: our claim is always a brand-new blob nobody else can overwrite.
    await put(ownPath, JSON.stringify({ token, createdAt: now, expiresAt }), {
      access: "private",
      addRandomSuffix: false,
      allowOverwrite: false,
      contentType: "application/json",
    });
    const { live, expired } = await this.listLeases(prefix);
    const winner = leaseWinner(live);
    if (winner && winner.token === token && winner.createdAt === now) {
      if (expired.length > 0) await del(expired.map((e) => e.url)).catch(() => {});
      return true;
    }
    // Another worker claimed earlier, or the same token already has an earlier live lease.
    if (winner && winner.token === token) return true;
    const own = live.find((l) => l.name === ownPath.slice(prefix.length));
    if (own) await del(own.url).catch(() => undefined);
    else await deletePath(ownPath).catch(() => undefined);
    return false;
  }

  async renewLock(userId: string, token: string, ttlMs: number): Promise<boolean> {
    const prefix = this.leasesPrefix(userId);
    const { live } = await this.listLeases(prefix);
    const now = Date.now();
    const mine = live.filter((l) => l.token === token);
    if (mine.length === 0) return false;
    const earliest = mine.reduce((a, b) => (a.createdAt <= b.createdAt ? a : b));
    const latestExpires = Math.max(...mine.map((l) => l.expiresAt));
    if (latestExpires - now >= Math.floor(ttlMs * 0.75)) return true;
    // Keep the original creation time so renewing never changes queue order.
    const expiresAt = now + ttlMs;
    const nextName = leaseFileName(earliest.createdAt, expiresAt, token);
    if (nextName !== earliest.name || mine.length > 1) {
      await put(`${prefix}${nextName}`, JSON.stringify({ token, createdAt: earliest.createdAt, expiresAt }), {
        access: "private",
        addRandomSuffix: false,
        allowOverwrite: true,
        contentType: "application/json",
      });
      const superseded = mine.filter((l) => l.name !== nextName);
      if (superseded.length > 0) await del(superseded.map((s) => s.url)).catch(() => undefined);
    }
    return true;
  }

  async releaseLock(userId: string, token: string): Promise<void> {
    if (!/^[A-Za-z0-9_-]+$/.test(userId) || !token) return;
    const prefix = this.leasesPrefix(userId);
    const blobs = await listAll(prefix);
    // Delete only leases that literally carry this caller's token.
    const mine = blobs.filter((b) => parseLease(b.pathname.slice(b.pathname.lastIndexOf("/") + 1))?.token === token);
    if (mine.length > 0) await del(mine.map((m) => m.url));
  }
}
