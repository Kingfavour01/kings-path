import type { NextRequest } from "next/server";
import { actionIdFrom, actionJson, errorResponse, readBody, requireUser } from "@/lib/api";
import { runAction } from "@/lib/service";
import { createInvestigation } from "@/lib/engine";

export async function POST(req: NextRequest) {
  try {
    const userId = await requireUser(req);
    const body = await readBody<{ title?: string; question?: string }>(req);
    const outcome = await runAction(userId, actionIdFrom(req, body), (s, a, now) =>
      createInvestigation(s, a, now, { title: String(body.title ?? ""), question: String(body.question ?? "") }),
    );
    return actionJson(outcome);
  } catch (e) {
    return errorResponse(e);
  }
}
