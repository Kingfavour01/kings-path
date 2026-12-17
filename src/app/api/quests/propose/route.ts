import type { NextRequest } from "next/server";
import { actionIdFrom, actionJson, errorResponse, readBody, requireUser } from "@/lib/api";
import { runAction } from "@/lib/service";
import { proposeQuest } from "@/lib/engine";
import type { ProposalInput } from "@/lib/review";

export async function POST(req: NextRequest) {
  try {
    const userId = await requireUser(req);
    const body = await readBody<ProposalInput>(req);
    const outcome = await runAction(userId, actionIdFrom(req, body as unknown as Record<string, unknown>), (s, a, now) => proposeQuest(s, a, now, body));
    return actionJson(outcome);
  } catch (e) {
    return errorResponse(e);
  }
}
