import { json } from "@/lib/api";
import { getStore } from "@/lib/service";
import { getAiProvider } from "@/lib/ai";
import { paidPlansEnabled } from "@/lib/plan";

export async function GET() {
  const store = getStore();
  const ai = getAiProvider();
  return json({
    ok: true,
    app: "The King's Path",
    store: store.kind,
    coach: ai ? ai.name : "deterministic",
    paidPlansEnabled: paidPlansEnabled(),
  });
}
