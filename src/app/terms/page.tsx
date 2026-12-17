import { LegalH2, LegalList, LegalShell } from "@/components/legal";

export const metadata = { title: "Terms of use · The King's Path" };

export default function TermsPage() {
  return (
    <LegalShell title="Terms of use" updated="17 December 2026">
      <p>By creating an account on The King&apos;s Path you agree to these terms. If you do not agree, do not use the app.</p>

      <LegalH2>What the service is</LegalH2>
      <p>The King&apos;s Path is a self-improvement and habit-tracking tool with a rule-based or AI-assisted Coach. It is provided for personal organisation and encouragement. It is not medical, psychological, financial or legal advice, and it is not a crisis service.</p>

      <LegalH2>Your account</LegalH2>
      <LegalList
        items={[
          "Provide a real email address you control and keep your password private. You are responsible for activity under your account.",
          "One account per person. Do not attempt to access another person's account or data.",
          "You may export or delete your account at any time from Settings.",
        ]}
      />

      <LegalH2>Honest use</LegalH2>
      <p>The Coach verifies effort using server-side rules. You agree not to submit false, duplicated or automated entries to inflate XP, and not to attack, scrape or overload the service. XP, levels, achievements and titles are a personal record with no monetary value and no cash prize.</p>

      <LegalH2>Health and safety</LegalH2>
      <p>Exercise, fasting, study and social challenges carry risk. Nothing in the app asks you to push through pain, injure yourself, starve, deprive yourself of sleep or harm yourself. The Coach refuses to reward such behaviour, but you remain responsible for your decisions. If you are in danger or in crisis, contact your local emergency services or a person you trust immediately.</p>

      <LegalH2>Coach limitations</LegalH2>
      <p>The Coach can be wrong, incomplete or unhelpful. It only reflects stored records and simple rules, or a configured AI model that may make mistakes. Use your own judgement and professional advice where it matters.</p>

      <LegalH2>Availability and changes</LegalH2>
      <p>The app is provided &ldquo;as is&rdquo; and may change, pause or stop. We aim to keep your data safe and exportable but do not guarantee uninterrupted availability. Paid features are switched off on this deployment; if subscriptions are enabled later, prices and terms will be shown before any purchase.</p>

      <LegalH2>Ending use</LegalH2>
      <p>You can stop using the app and delete your account at any time. We may suspend accounts that abuse the service or break these terms. Provisions about liability and governing law that by their nature survive will survive termination.</p>

      <LegalH2>Liability</LegalH2>
      <p>To the fullest extent permitted by law, the operator is not liable for indirect or consequential loss, loss of data caused by circumstances outside our control, or decisions you make based on the app. Nothing here excludes liability that cannot lawfully be excluded.</p>
    </LegalShell>
  );
}
