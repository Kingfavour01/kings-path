import type { NextRequest } from "next/server";
import { errorResponse, json, requireUser } from "@/lib/api";
import { getView } from "@/lib/service";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const userId = await requireUser(req);
    const view = await getView(userId);
    return json({ ok: true, view });
  } catch (e) {
    return errorResponse(e);
  }
}
