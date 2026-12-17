import type { NextRequest } from "next/server";
import { cookieOptions, errorResponse, json, readBody, requireUser } from "@/lib/api";
import { SESSION_COOKIE } from "@/lib/auth";
import { deleteAccountWithEmail } from "@/lib/service";
import { DomainError } from "@/lib/engine";

export async function POST(req: NextRequest) {
  try {
    const userId = await requireUser(req);
    const body = await readBody<{ email?: string; password?: string; confirm?: string }>(req);
    if (String(body.confirm ?? "").trim().toUpperCase() !== "DELETE") {
      throw new DomainError("CONFIRM_REQUIRED", 'Type DELETE to confirm you want the account removed.');
    }
    await deleteAccountWithEmail(userId, String(body.email ?? ""), String(body.password ?? ""));
    const res = json({ ok: true, deleted: true });
    res.cookies.set(SESSION_COOKIE, "", cookieOptions(req, 0));
    return res;
  } catch (e) {
    return errorResponse(e);
  }
}
