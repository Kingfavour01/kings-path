import type { NextRequest } from "next/server";
import { actionIdFrom, actionJson, errorResponse, readBody, requireUser } from "@/lib/api";
import { runAction } from "@/lib/service";
import { acceptQuest } from "@/lib/engine";

export async function POST(req: NextRequest) {
  try {
    const userId = await requireUser(req);
    const body = await readBody<{ questId?: string }>(req);
    const outcome = await runAction(userId, actionIdFrom(req, body), (s, a, now) => acceptQuest(s, a, now, String(body.questId ?? "")));
    return actionJson(outcome);
  } catch (e) {
    return errorResponse(e);
  }
}
