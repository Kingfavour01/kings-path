/**
 * Per-user action leases. Each claim writes its own file/blob named
 * `<createdAt>-<expiresAt>-<token>.json` in a shared per-user folder. The live
 * claim with the earliest creation time (token breaks ties) wins; every other
 * contender withdraws its own claim. Releasing only ever deletes claims that
 * carry the caller's own token, so a late worker can never remove a lease a
 * newer worker holds.
 */
export interface ParsedLease {
  name: string;
  createdAt: number;
  expiresAt: number;
  token: string;
}

const LEASE_RE = /^(\d{13})-(\d{13})-([A-Za-z0-9-]+)\.json$/;

export function leaseFileName(createdAt: number, expiresAt: number, token: string): string {
  const safe = String(token).replace(/[^A-Za-z0-9-]/g, "");
  if (!safe) throw new Error("invalid lease token");
  return `${String(Math.max(0, Math.trunc(createdAt))).padStart(13, "0")}-${String(Math.max(0, Math.trunc(expiresAt))).padStart(13, "0")}-${safe}.json`;
}

export function parseLease(name: string): ParsedLease | null {
  const m = LEASE_RE.exec(name);
  if (!m) return null;
  const createdAt = Number(m[1]);
  const expiresAt = Number(m[2]);
  if (!Number.isSafeInteger(createdAt) || !Number.isSafeInteger(expiresAt)) return null;
  return { name, createdAt, expiresAt, token: m[3] };
}

/** Earliest live claim wins; token lexicographic order is the deterministic tie-break. */
export function leaseWinner<T extends ParsedLease>(live: T[]): T | null {
  let best: T | null = null;
  for (const l of live) {
    if (!best || l.createdAt < best.createdAt || (l.createdAt === best.createdAt && l.token < best.token)) best = l;
  }
  return best;
}
