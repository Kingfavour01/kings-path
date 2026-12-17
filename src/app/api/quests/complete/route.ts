import type { NextRequest } from "next/server";
import { actionIdFrom, actionJson, errorResponse, readBody, requireUser } from "@/lib/api";
import { runAction } from "@/lib/service";
import { completeQuest } from "@/lib/engine";

export async function POST(req: NextRequest) {
  try {
    const userId = await requireUser(req);
    const body = await readBody<{ questId?: string; sessionsDone?: number }>(req);
    const sessionsDone = body.sessionsDone === undefined ? undefined : Number(body.sessionsDone);
    const outcome = await runAction(userId, actionIdFrom(req, body), (s, a, now) => completeQuest(s, a, now, String(body.questId ?? ""), sessionsDone));
    return actionJson(outcome);
  } catch (e) {
    return errorResponse(e);
  }
}
