import type { NextRequest } from "next/server";
import { checkRateLimit, clientIp, cookieOptions, errorResponse, json, readBody } from "@/lib/api";
import { SESSION_COOKIE, SESSION_TTL_DAYS } from "@/lib/auth";
import { authenticate } from "@/lib/service";
import { DomainError } from "@/lib/engine";

export async function POST(req: NextRequest) {
  try {
    if (!checkRateLimit(`login:${clientIp(req)}`, 20, 10 * 60 * 1000)) {
      return json({ ok: false, error: { code: "RATE_LIMIT", message: "Too many sign-in attempts. Please wait a few minutes." } }, 429);
    }
    const body = await readBody<{ email?: string; password?: string }>(req);
    const result = await authenticate(String(body.email ?? ""), String(body.password ?? ""));
    if (!result) throw new DomainError("BAD_CREDENTIALS", "Email or password is incorrect.", 401);
    const res = json({ ok: true, userId: result.userId });
    res.cookies.set(SESSION_COOKIE, result.token, cookieOptions(req, SESSION_TTL_DAYS * 86400));
    return res;
  } catch (e) {
    return errorResponse(e);
  }
}
