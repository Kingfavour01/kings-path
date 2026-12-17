import type { NextRequest } from "next/server";
import { cookieOptions, json } from "@/lib/api";
import { SESSION_COOKIE } from "@/lib/auth";

export async function POST(req: NextRequest) {
  const res = json({ ok: true });
  res.cookies.set(SESSION_COOKIE, "", cookieOptions(req, 0));
  return res;
}
