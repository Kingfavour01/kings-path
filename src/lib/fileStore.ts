import { promises as fs } from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";
import type { StoredEvent } from "./types";
import type { AuthUser, DataStore } from "./store";

function emailKey(email: string): string {
  return createHash("sha256").update(email.trim().toLowerCase()).digest("hex");
}

/** Local development store (JSON files under .data/). Not used on Vercel. */
export class FileStore implements DataStore {
  readonly kind = "file";
  private root: string;
  constructor(root = process.env.KP_DATA_DIR || path.join(process.cwd(), ".data")) {
    this.root = root;
  }
  private dir(userId: string): string {
    if (!/^[A-Za-z0-9_-]+$/.test(userId)) throw new Error("invalid userId");
    return path.join(this.root, "users", userId);
  }
  private authPath(email: string): string {
    return path.join(this.root, "auth", `${emailKey(email)}.json`);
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
  async createAuth(user: AuthUser): Promise<boolean> {
    const file = this.authPath(user.email);
    await fs.mkdir(path.dirname(file), { recursive: true });
    try {
      await fs.writeFile(file, JSON.stringify(user), { encoding: "utf8", flag: "wx" });
      return true;
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code === "EEXIST") return false;
      throw e;
    }
  }
  async deleteAuth(email: string): Promise<void> {
    await fs.rm(this.authPath(email), { force: true });
  }
}
