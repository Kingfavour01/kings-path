import type { NextRequest } from "next/server";
import { actionIdFrom, actionJson, errorResponse, readBody, requireUser } from "@/lib/api";
import { runAction } from "@/lib/service";
import { updateProfile, type ProfilePatch } from "@/lib/engine";

export async function POST(req: NextRequest) {
  try {
    const userId = await requireUser(req);
    const body = await readBody<ProfilePatch>(req);
    const outcome = await runAction(userId, actionIdFrom(req, body as Record<string, unknown>), (s, a, now) => updateProfile(s, a, now, body));
    return actionJson(outcome);
  } catch (e) {
    return errorResponse(e);
  }
}
