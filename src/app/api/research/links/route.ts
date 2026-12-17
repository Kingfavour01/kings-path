import type { NextRequest } from "next/server";
import { actionIdFrom, actionJson, errorResponse, readBody, requireUser } from "@/lib/api";
import { runAction } from "@/lib/service";
import { addResearchLink } from "@/lib/engine";

export async function POST(req: NextRequest) {
  try {
    const userId = await requireUser(req);
    const body = await readBody<{ investigationId?: string; url?: string; label?: string }>(req);
    const outcome = await runAction(userId, actionIdFrom(req, body), (s, a, now) =>
      addResearchLink(s, a, now, String(body.investigationId ?? ""), { url: String(body.url ?? ""), label: body.label ? String(body.label) : undefined }),
    );
    return actionJson(outcome);
  } catch (e) {
    return errorResponse(e);
  }
}
