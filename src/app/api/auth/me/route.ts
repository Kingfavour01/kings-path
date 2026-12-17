import type { NextRequest } from "next/server";
import { errorResponse, json } from "@/lib/api";
import { SESSION_COOKIE, verifySessionToken } from "@/lib/auth";

export async function GET(req: NextRequest) {
  try {
    const userId = verifySessionToken(req.cookies.get(SESSION_COOKIE)?.value);
    if (!userId) return json({ ok: true, user: null }, 200);
    return json({ ok: true, user: { userId } });
  } catch (e) {
    return errorResponse(e);
  }
}
