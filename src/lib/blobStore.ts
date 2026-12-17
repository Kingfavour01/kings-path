import { createHash } from "node:crypto";
import { del, get, list, put } from "@vercel/blob";
import type { StoredEvent } from "./types";
import type { AuthUser, DataStore } from "./store";

function emailKey(email: string): string {
  return createHash("sha256").update(email.trim().toLowerCase()).digest("hex");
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

/**
 * Production store on Vercel Blob. Each event is its own immutable, private blob
 * under kp/u/<userId>/ev/. The event stream is append-only and per-user; auth
 * records live under kp/auth/<sha256(email)>.json and never contain secrets in clear text.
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

  async getAuthByEmail(email: string): Promise<AuthUser | null> {
    return readJson<AuthUser>(this.authPath(email));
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
      return true;
    } catch (e) {
      const msg = String((e as Error)?.message || e);
      if (/already exists|blob.*exists|overwrite/i.test(msg)) return false;
      throw e;
    }
  }

  async deleteAuth(email: string): Promise<void> {
    const pathname = this.authPath(email);
    const res = await get(pathname, { access: "private", useCache: false });
    if (res && res.statusCode === 200 && res.blob?.url) await del(res.blob.url);
  }
}
