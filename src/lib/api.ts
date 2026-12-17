import { NextResponse, type NextRequest } from "next/server";
import { SESSION_COOKIE, verifySessionToken } from "./auth";
import { DomainError } from "./engine";
import { buildView } from "./view";
import type { ActionOutcome } from "./service";
import { getStore } from "./service";

/** Turns an action outcome into the standard API envelope carrying the fresh view. */
export function actionJson(outcome: ActionOutcome): NextResponse {
  return json({ ok: true, view: buildView(outcome.state, new Date()), result: outcome.result, replayed: outcome.replayed });
}

export function json(data: unknown, status = 200): NextResponse {
  return NextResponse.json(data, { status, headers: { "Cache-Control": "no-store" } });
}

export function errorResponse(e: unknown): NextResponse {
  if (e instanceof DomainError) return json({ ok: false, error: { code: e.code, message: e.message } }, e.status);
  console.error("API error", e);
  const message = "Something went wrong on our side. Please try again.";
  return json({ ok: false, error: { code: "INTERNAL", message } }, 500);
}

export async function requireUser(req: NextRequest): Promise<string> {
  const token = req.cookies.get(SESSION_COOKIE)?.value;
  const userId = verifySessionToken(token);
  if (!userId) throw new DomainError("UNAUTHORIZED", "Please sign in to continue.", 401);
  // Re-check the account record so a deleted account's old cookie stops working immediately.
  const auth = await getStore().getAuthByUserId(userId);
  if (!auth) throw new DomainError("UNAUTHORIZED", "Please sign in to continue.", 401);
  return userId;
}

export async function readBody<T = Record<string, unknown>>(req: NextRequest): Promise<T> {
  try {
    const data = await req.json();
    if (!data || typeof data !== "object" || Array.isArray(data)) throw new Error("not an object");
    return data as T;
  } catch {
    throw new DomainError("INVALID_JSON", "Request body must be a JSON object.");
  }
}

export function actionIdFrom(req: NextRequest, body?: Record<string, unknown>): string | undefined {
  const header = req.headers.get("idempotency-key");
  if (header) return header;
  const fromBody = body?.actionId;
  return typeof fromBody === "string" ? fromBody : undefined;
}

export function clientIp(req: NextRequest): string {
  return req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || req.headers.get("x-real-ip") || "local";
}

const buckets = new Map<string, { count: number; resetAt: number }>();

/** In-memory sliding window limiter for unauthenticated endpoints (per warm instance). */
export function checkRateLimit(key: string, limit: number, windowMs: number, nowMs = Date.now()): boolean {
  const b = buckets.get(key);
  if (!b || b.resetAt <= nowMs) {
    buckets.set(key, { count: 1, resetAt: nowMs + windowMs });
    if (buckets.size > 5000) {
      for (const [k, v] of buckets) if (v.resetAt <= nowMs) buckets.delete(k);
    }
    return true;
  }
  if (b.count >= limit) return false;
  b.count += 1;
  return true;
}

export function cookieOptions(req: NextRequest, maxAgeSeconds: number) {
  const isHttps = req.nextUrl.protocol === "https:" || req.headers.get("x-forwarded-proto") === "https";
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    secure: isHttps,
    path: "/",
    maxAge: maxAgeSeconds,
  };
}
