import type { NextRequest } from "next/server";
import { actionIdFrom, actionJson, errorResponse, readBody, requireUser } from "@/lib/api";
import { runAction } from "@/lib/service";
import { coachChatEvents, precheckCoachChat } from "@/lib/engine";
import { coachReply } from "@/lib/ai";

export const maxDuration = 30;

export async function POST(req: NextRequest) {
  try {
    const userId = await requireUser(req);
    const body = await readBody<{ message?: string }>(req);
    const rawMessage = String(body.message ?? "");
    const outcome = await runAction(userId, actionIdFrom(req, body), async (s, a, now) => {
      const text = precheckCoachChat(s, now, rawMessage);
      const { reply, provider } = await coachReply(s, text, now);
      return coachChatEvents(s, a, now, text, reply, provider);
    });
    return actionJson(outcome);
  } catch (e) {
    return errorResponse(e);
  }
}
