import type { NextRequest } from "next/server";
import { actionIdFrom, actionJson, errorResponse, readBody, requireUser } from "@/lib/api";
import { runAction } from "@/lib/service";
import { editQuest, type QuestEditInput } from "@/lib/engine";

export async function POST(req: NextRequest) {
  try {
    const userId = await requireUser(req);
    const body = await readBody<{ questId?: string; patch?: QuestEditInput }>(req);
    const patch = (body.patch ?? {}) as QuestEditInput;
    const outcome = await runAction(userId, actionIdFrom(req, body), (s, a, now) => editQuest(s, a, now, String(body.questId ?? ""), patch));
    return actionJson(outcome);
  } catch (e) {
    return errorResponse(e);
  }
}
