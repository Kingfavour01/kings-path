import type { NextRequest } from "next/server";
import { actionIdFrom, checkRateLimit, clientIp, cookieOptions, errorResponse, json, readBody } from "@/lib/api";
import { SESSION_COOKIE, SESSION_TTL_DAYS } from "@/lib/auth";
import { registerUser } from "@/lib/service";
import { DomainError } from "@/lib/engine";

export async function POST(req: NextRequest) {
  try {
    if (!checkRateLimit(`register:${clientIp(req)}`, 10, 10 * 60 * 1000)) {
      return json({ ok: false, error: { code: "RATE_LIMIT", message: "Too many sign-up attempts. Please wait a few minutes." } }, 429);
    }
    const body = await readBody<{ email?: string; password?: string; displayName?: string; timezone?: string }>(req);
    const { token, userId } = await registerUser({
      email: String(body.email ?? ""),
      password: String(body.password ?? ""),
      displayName: String(body.displayName ?? ""),
      timezone: String(body.timezone ?? "UTC"),
    });
    void actionIdFrom(req, body);
    const res = json({ ok: true, created: true, userId });
    res.cookies.set(SESSION_COOKIE, token, cookieOptions(req, SESSION_TTL_DAYS * 86400));
    return res;
  } catch (e) {
    // Do not reveal whether an email is already registered through the API response.
    if (e instanceof DomainError && e.code === "EMAIL_TAKEN") {
      return json({ ok: true, created: false });
    }
    return errorResponse(e);
  }
}
