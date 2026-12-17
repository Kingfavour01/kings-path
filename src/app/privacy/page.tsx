import { LegalH2, LegalList, LegalShell } from "@/components/legal";

export const metadata = { title: "Privacy policy · The King's Path" };

export default function PrivacyPage() {
  return (
    <LegalShell title="Privacy policy" updated="17 December 2026">
      <p>The King&apos;s Path is a personal progression app. This policy explains, in plain words, what data the app stores, why, where it lives, and how you remove it.</p>

      <LegalH2>What we store</LegalH2>
      <LegalList
        items={[
          "Account data: your email address, display name, a salted scrypt hash of your password (never the password itself), and the time you registered.",
          "Progression data: profile preferences, quests and proposals, XP ledger entries, activity logs and Coach verdicts, research investigations and sessions, achievements, journal notes and Coach chat messages.",
          "Settings: timezone, weekly XP target, sound and animation preferences, equipped title and pinned achievements.",
        ]}
      />
      <p>We do not collect your phone number, address, payment details, contacts, location or device identifiers. Paid subscriptions are switched off, so no payment processor is used on this deployment.</p>

      <LegalH2>Where it lives and who can read it</LegalH2>
      <p>Data is stored in a private cloud object store (Vercel Blob) operated for this app. Every request is scoped to the signed-in account; there is no public feed, leaderboard or social profile. Our hosting and storage providers process data on our behalf to run the service.</p>

      <LegalH2>Cookies</LegalH2>
      <p>We use one essential cookie, <code>kp_session</code>, to keep you signed in. It is HttpOnly, lasts up to 30 days and contains only an account reference and an expiry signed with the server secret. We use no advertising or third-party tracking cookies.</p>

      <LegalH2>Coach and AI processing</LegalH2>
      <p>The default Coach runs on our own server using your stored progression data and does not send anything to a third-party AI provider. If the operator configures an AI provider key, your message and a summary of your real progression numbers are sent to that provider to generate the reply. Passwords, email addresses and raw ledger events are not included in that summary. See the AI disclosure page for details.</p>

      <LegalH2>Your choices</LegalH2>
      <LegalList
        items={[
          "Export: Settings → Export my data downloads your profile, computed state and raw event history as JSON.",
          "Delete: Settings → Burn the ledger, or the public delete-account page, permanently removes your login record and every stored event. This cannot be undone.",
          "Accuracy: the Coach never edits your records; you can log corrections, and the app records reversals instead of rewriting history.",
        ]}
      />

      <LegalH2>Retention and security</LegalH2>
      <p>Data stays until you delete your account. Passwords are hashed with scrypt; sessions are signed cookies; traffic is encrypted with HTTPS. No system is perfectly secure, so treat the app as a personal record rather than a vault for secrets, and do not type sensitive secrets into activity logs or Coach chat.</p>

      <LegalH2>Children</LegalH2>
      <p>The app is intended for people old enough to manage their own account responsibly under the laws where they live. If you are a minor, use it with the involvement of a parent or guardian.</p>

      <LegalH2>Changes and contact</LegalH2>
      <p>If this policy changes, the updated date at the top changes with it. For privacy questions or requests, use the support route described on the Support page.</p>
    </LegalShell>
  );
}
