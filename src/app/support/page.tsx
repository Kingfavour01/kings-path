import Link from "next/link";
import { LegalH2, LegalList, LegalShell } from "@/components/legal";

export const metadata = { title: "Support · The King's Path" };

export default function SupportPage() {
  return (
    <LegalShell title="Support" updated="17 December 2026">
      <p>Something not working, a verdict that seems unfair, or a question about your data? Start here.</p>

      <LegalH2>Common fixes</LegalH2>
      <LegalList
        items={[
          "Forgot your password: password reset email is not enabled on this deployment. Contact the operator through the channel that gave you access and they can help you create a new account; your data cannot be moved without the old password.",
          "A quest says expired: daily quests end at midnight in your timezone and weekly quests end on Sunday night. Check Settings → Timezone.",
          "An activity was rejected as duplicate: the same claim was already logged within the last 36 hours, or the same category and duration within 45 minutes.",
          "An activity needs detail: write a full sentence saying what you did and for how long, at least 20 characters.",
          "The Coach answer looks generic: it only knows your records. Ask about progress, weakest attribute, achievements, research, streaks or the weekly target.",
        ]}
      />

      <LegalH2>Contacting support</LegalH2>
      <p>This deployment is operated by the person or team who gave you access to it. Send support requests, data questions or bug reports through that same channel and include the email on your account, what you tried and what you expected to happen. Do not include your password in any message.</p>

      <LegalH2>Data requests</LegalH2>
      <p>You do not need to wait for support to get or remove your data:</p>
      <LegalList
        items={[
          "Export everything as JSON from Settings → Export my data.",
          "Delete your account permanently from Settings → Burn the ledger, or from the public delete-account page.",
        ]}
      />

      <LegalH2>If you are in crisis</LegalH2>
      <p>This app cannot help with emergencies. If you might harm yourself or someone else, contact your local emergency number or a trusted person near you right now.</p>

      <div className="!mt-8 flex flex-wrap gap-2">
        <Link href="/delete-account" className="btn btn-sm">
          Delete account page
        </Link>
        <Link href="/" className="btn btn-ghost btn-sm">
          Back to home
        </Link>
      </div>
    </LegalShell>
  );
}
