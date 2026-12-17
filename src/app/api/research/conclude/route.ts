import type { NextRequest } from "next/server";
import { actionIdFrom, actionJson, errorResponse, readBody, requireUser } from "@/lib/api";
import { runAction } from "@/lib/service";
import { concludeInvestigation } from "@/lib/engine";

export async function POST(req: NextRequest) {
  try {
    const userId = await requireUser(req);
    const body = await readBody<{ investigationId?: string }>(req);
    const outcome = await runAction(userId, actionIdFrom(req, body), (s, a, now) => concludeInvestigation(s, a, now, String(body.investigationId ?? "")));
    return actionJson(outcome);
  } catch (e) {
    return errorResponse(e);
  }
}
