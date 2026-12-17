import type { NextRequest } from "next/server";
import { actionIdFrom, actionJson, errorResponse, readBody, requireUser } from "@/lib/api";
import { runAction } from "@/lib/service";
import { journalAchievement } from "@/lib/engine";

export async function POST(req: NextRequest) {
  try {
    const userId = await requireUser(req);
    const body = await readBody<{ code?: string; note?: string }>(req);
    const outcome = await runAction(userId, actionIdFrom(req, body), (s, a, now) => journalAchievement(s, a, now, String(body.code ?? ""), String(body.note ?? "")));
    return actionJson(outcome);
  } catch (e) {
    return errorResponse(e);
  }
}
