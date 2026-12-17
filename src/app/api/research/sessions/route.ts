import type { NextRequest } from "next/server";
import { actionIdFrom, actionJson, errorResponse, readBody, requireUser } from "@/lib/api";
import { runAction } from "@/lib/service";
import { logResearchSession } from "@/lib/engine";

export async function POST(req: NextRequest) {
  try {
    const userId = await requireUser(req);
    const body = await readBody<{ investigationId?: string; minutes?: number; notes?: string }>(req);
    const outcome = await runAction(userId, actionIdFrom(req, body), (s, a, now) =>
      logResearchSession(s, a, now, String(body.investigationId ?? ""), { minutes: Number(body.minutes), notes: body.notes ? String(body.notes) : "" }),
    );
    return actionJson(outcome);
  } catch (e) {
    return errorResponse(e);
  }
}
