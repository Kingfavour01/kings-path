import { createHmac, randomBytes, scrypt, timingSafeEqual } from "node:crypto";

export const SESSION_COOKIE = "kp_session";
export const SESSION_TTL_DAYS = 30;

export interface ScryptParams {
  N: number;
  r: number;
  p: number;
}

/** Current password KDF settings (OWASP-recommended scrypt cost). */
export const SCRYPT_CURRENT: ScryptParams = { N: 1 << 17, r: 8, p: 1 };
/** Node's historic defaults, kept so existing accounts can still sign in. */
export const SCRYPT_LEGACY: ScryptParams = { N: 1 << 14, r: 8, p: 1 };

function derive(password: string, salt: string, keylen: number, params: ScryptParams): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const maxmem = Math.max(64 * 1024 * 1024, 512 * params.N * params.r);
    scrypt(password, salt, keylen, { N: params.N, r: params.r, p: params.p, maxmem }, (err, key) => {
      if (err) reject(err);
      else resolve(key as Buffer);
    });
  });
}

function secret(): string {
  const s = process.env.AUTH_SECRET;
  if (s && s.length >= 16) return s;
  if (process.env.NODE_ENV === "production") throw new Error("AUTH_SECRET is not configured");
  return "kings-path-local-development-secret-do-not-use-in-production";
}

export function normalizeEmail(email: string): string {
  return String(email ?? "").trim().toLowerCase();
}

export function isValidEmail(email: string): boolean {
  const e = normalizeEmail(email);
  return e.length >= 5 && e.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(e);
}

export function passwordProblem(password: string): string | null {
  const p = String(password ?? "");
  if (p.length < 8) return "Password must be at least 8 characters.";
  if (p.length > 200) return "Password is too long.";
  if (!/[A-Za-z]/.test(p) || !/[0-9]/.test(p)) return "Password must include at least one letter and one number.";
  return null;
}

/** True when a stored hash uses weaker parameters than the current standard. */
export function needsRehash(params?: ScryptParams): boolean {
  if (!params) return true;
  return params.N < SCRYPT_CURRENT.N || params.r < SCRYPT_CURRENT.r || params.p < SCRYPT_CURRENT.p;
}

export async function hashPassword(
  password: string,
  salt = randomBytes(16).toString("hex"),
  params: ScryptParams = SCRYPT_CURRENT,
): Promise<{ hash: string; salt: string; params: ScryptParams }> {
  const hash = (await derive(password, salt, 64, params)).toString("hex");
  return { hash, salt, params };
}

export async function verifyPassword(
  password: string,
  salt: string,
  expectedHash: string,
  params: ScryptParams = SCRYPT_LEGACY,
): Promise<boolean> {
  try {
    const actual = await derive(password, salt, 64, params);
    const expected = Buffer.from(expectedHash, "hex");
    return actual.length === expected.length && timingSafeEqual(actual, expected);
  } catch {
    return false;
  }
}

interface SessionPayload {
  uid: string;
  exp: number;
}

export function createSessionToken(userId: string, nowMs: number = Date.now()): string {
  const payload: SessionPayload = { uid: userId, exp: nowMs + SESSION_TTL_DAYS * 86400000 };
  const body = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
  const sig = createHmac("sha256", secret()).update(body).digest("base64url");
  return `${body}.${sig}`;
}

export function verifySessionToken(token: string | undefined | null, nowMs: number = Date.now()): string | null {
  if (!token) return null;
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [body, sig] = parts;
  const expected = createHmac("sha256", secret()).update(body).digest("base64url");
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
  try {
    const payload = JSON.parse(Buffer.from(body, "base64url").toString("utf8")) as SessionPayload;
    if (typeof payload.uid !== "string" || typeof payload.exp !== "number") return null;
    if (payload.exp < nowMs) return null;
    return payload.uid;
  } catch {
    return null;
  }
}
