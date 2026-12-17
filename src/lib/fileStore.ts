import { promises as fs } from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";
import type { StoredEvent } from "./types";
import type { AuthUser, DataStore } from "./store";
import { leaseFileName, leaseWinner, parseLease, type ParsedLease } from "./lease";

function emailKey(email: string): string {
  return createHash("sha256").update(email.trim().toLowerCase()).digest("hex");
}

function ignoreMissing(e: unknown): void {
  if ((e as NodeJS.ErrnoException)?.code !== "ENOENT") throw e;
}

/** Local development store (JSON files under .data/). Not used on Vercel. */
export class FileStore implements DataStore {
  readonly kind = "file";
  private root: string;
  constructor(root = process.env.KP_DATA_DIR || path.join(process.cwd(), ".data")) {
    this.root = root;
  }
  private checkId(userId: string): string {
    if (!/^[A-Za-z0-9_-]+$/.test(userId)) throw new Error("invalid userId");
    return userId;
  }
  private dir(userId: string): string {
    return path.join(this.root, "users", this.checkId(userId));
  }
  private authPath(email: string): string {
    return path.join(this.root, "auth", `${emailKey(email)}.json`);
  }
  private authIndexPath(userId: string): string {
    return path.join(this.root, "auth-by-user", `${this.checkId(userId)}.json`);
  }
  private leaseDir(userId: string): string {
    return path.join(this.root, "locks", this.checkId(userId));
  }
  async listEvents(userId: string): Promise<StoredEvent[]> {
    const dir = this.dir(userId);
    let files: string[] = [];
    try {
      files = (await fs.readdir(dir)).filter((f) => f.endsWith(".json")).sort();
    } catch {
      return [];
    }
    const out: StoredEvent[] = [];
    for (const f of files) {
      try {
        out.push(JSON.parse(await fs.readFile(path.join(dir, f), "utf8")) as StoredEvent);
      } catch {
        // A partially written file should not take down the whole history.
      }
    }
    return out;
  }
  async appendEvents(userId: string, events: StoredEvent[]): Promise<void> {
    const dir = this.dir(userId);
    await fs.mkdir(dir, { recursive: true });
    for (const ev of events) {
      const name = `${String(ev.at).replace(/[^0-9]/g, "").padStart(17, "0")}-${ev.id.replace(/[^A-Za-z0-9_-]/g, "")}.json`;
      const tmp = path.join(dir, `${name}.${process.pid}.tmp`);
      await fs.writeFile(tmp, JSON.stringify(ev), "utf8");
      await fs.rename(tmp, path.join(dir, name));
    }
  }
  async deleteUserData(userId: string): Promise<void> {
    await fs.rm(this.dir(userId), { recursive: true, force: true });
  }
  async getAuthByEmail(email: string): Promise<AuthUser | null> {
    try {
      return JSON.parse(await fs.readFile(this.authPath(email), "utf8")) as AuthUser;
    } catch {
      return null;
    }
  }
  async getAuthByUserId(userId: string): Promise<AuthUser | null> {
    try {
      const idx = JSON.parse(await fs.readFile(this.authIndexPath(userId), "utf8")) as { email?: string };
      if (!idx.email) return null;
      const auth = await this.getAuthByEmail(idx.email);
      return auth && auth.userId === userId ? auth : null;
    } catch {
      return null;
    }
  }
  async createAuth(user: AuthUser): Promise<boolean> {
    const file = this.authPath(user.email);
    await fs.mkdir(path.dirname(file), { recursive: true });
    try {
      await fs.writeFile(file, JSON.stringify(user), { encoding: "utf8", flag: "wx" });
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code === "EEXIST") return false;
      throw e;
    }
    const idx = this.authIndexPath(user.userId);
    await fs.mkdir(path.dirname(idx), { recursive: true });
    await fs.writeFile(idx, JSON.stringify({ email: user.email }), "utf8");
    return true;
  }
  async updateAuth(user: AuthUser): Promise<void> {
    const file = this.authPath(user.email);
    await fs.mkdir(path.dirname(file), { recursive: true });
    await fs.writeFile(file, JSON.stringify(user), "utf8");
  }
  async deleteAuth(email: string): Promise<void> {
    const auth = await this.getAuthByEmail(email);
    await fs.rm(this.authPath(email), { force: true });
    if (auth?.userId) await fs.rm(this.authIndexPath(auth.userId), { force: true });
  }
  private async listLeases(dir: string): Promise<{ live: (ParsedLease & { file: string })[]; expired: string[] }> {
    let names: string[] = [];
    try {
      names = await fs.readdir(dir);
    } catch {
      return { live: [], expired: [] };
    }
    const now = Date.now();
    const live: (ParsedLease & { file: string })[] = [];
    const expired: string[] = [];
    for (const name of names) {
      const parsed = parseLease(name);
      if (!parsed) continue;
      const entry = { ...parsed, file: path.join(dir, name) };
      if (entry.expiresAt > now) live.push(entry);
      else expired.push(entry.file);
    }
    return { live, expired };
  }
  async acquireLock(userId: string, token: string, ttlMs: number): Promise<boolean> {
    const dir = this.leaseDir(userId);
    await fs.mkdir(dir, { recursive: true });
    const now = Date.now();
    const expiresAt = now + ttlMs;
    const ownFile = path.join(dir, leaseFileName(now, expiresAt, token));
    // Exclusive create: each claim has its own file name, nobody can overwrite it.
    await fs.writeFile(ownFile, JSON.stringify({ token, createdAt: now, expiresAt }), { encoding: "utf8", flag: "wx" });
    const { live, expired } = await this.listLeases(dir);
    const winner = leaseWinner(live);
    if (winner && winner.token === token) {
      await Promise.all(expired.map((f) => fs.rm(f, { force: true }).catch(() => undefined)));
      return true;
    }
    await fs.rm(ownFile, { force: true });
    return false;
  }
  async renewLock(userId: string, token: string, ttlMs: number): Promise<boolean> {
    const dir = this.leaseDir(userId);
    const { live } = await this.listLeases(dir);
    const now = Date.now();
    const mine = live.filter((l) => l.token === token);
    if (mine.length === 0) return false;
    const earliest = mine.reduce((a, b) => (a.createdAt <= b.createdAt ? a : b));
    const latestExpires = Math.max(...mine.map((l) => l.expiresAt));
    if (latestExpires - now >= Math.floor(ttlMs * 0.75)) return true;
    const expiresAt = now + ttlMs;
    const nextFile = path.join(dir, leaseFileName(earliest.createdAt, expiresAt, token));
    await fs.writeFile(nextFile, JSON.stringify({ token, createdAt: earliest.createdAt, expiresAt }), { encoding: "utf8" });
    for (const old of mine) {
      if (old.file !== nextFile) await fs.rm(old.file, { force: true }).catch(() => undefined);
    }
    return true;
  }
  async releaseLock(userId: string, token: string): Promise<void> {
    if (!token) return;
    const dir = this.leaseDir(userId);
    let names: string[] = [];
    try {
      names = await fs.readdir(dir);
    } catch (e) {
      ignoreMissing(e);
      return;
    }
    for (const name of names) {
      if (parseLease(name)?.token === token) {
        await fs.rm(path.join(dir, name), { force: true }).catch(() => undefined);
      }
    }
  }
}
