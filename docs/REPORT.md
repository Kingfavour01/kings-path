# The King's Path: consolidated delivery report

Prepared by MARK for the King. Final figures are filled in after the live deployment passes its smoke test; see the live URL below.

## 1. Live URL

https://the-kings-path.vercel.app

## 2. Repository and deployment identifiers

- GitHub: https://github.com/Kingfavour01/kings-path (branch `main`)
- Vercel project: `the-kings-path` (production alias above)
- Details are updated in the final chat report with the exact commit and deployment that passed the live smoke test.

## 3. What was built, section by section

Nine signed-in sections plus public pages:

- **Overview:** level ring, today's omen card with draw button and special quest, today's XP, weekly target, active quests with quick completion, suggestions with quick accept, pinned showcase.
- **Attributes:** CONF, STR, SKL, KNO, CHA with level rings, XP bars, virtues and comparison bars.
- **Quests:** active board (recurring daily and weekly, long-term, challenge, special omen quests), suggestions (starter, Coach drafts, your proposals) with accept, edit and dismiss, proposal form with Coach verdict card and proposal history, expired list.
- **Research:** self-contained investigations with questions, sittings that award KNO XP under a daily cap, a one-time conclusion bonus, external reference links, optional import-style link interface. No personal Research OS data is touched.
- **Achievements:** 73 achievements with rarity tiers, hidden masking, chains, 19 titles, journal notes per achievement, pinned showcase up to 6, Season of the Forge progress.
- **Activity Log:** description, category, minutes and effort sent to the Coach; approved, adjusted, rejected or needs-detail verdicts with notes and XP splits; full history.
- **Analytics:** XP per day (30 days), cumulative XP line, XP per month (6 months), XP per week (8 weeks) against target, progression rate, consistency heatmap (12 weeks), attribute comparison, weekly target progress.
- **AI Coach:** chat grounded only in the signed-in user's snapshot, quick prompts, deterministic default and optional LLM provider; never awards XP.
- **Settings:** display name, timezone detection, weekly XP target, animation intensity, sound toggle, title equip, plan status (paid off), JSON export, account deletion.
- **Public:** landing page, register, login, offline shell, privacy policy, terms, AI disclosure, support, public account-deletion page.
- **PWA:** manifest, 192/512/maskable icons, service worker caching the shell and static assets only, never API responses.

## 4. Services used

- Hosting: Vercel (Next.js 16.5.3, React 19.3.1, Node runtime), production alias above.
- Storage: private Vercel Blob store `kings-path-events`, one immutable JSON blob per event plus hashed auth records.
- Auth: own implementation, scrypt password hashing and HMAC-signed HttpOnly session cookie.
- Coach: deterministic rules engine in production; OpenAI, Anthropic and Gemini adapters compiled in and dormant until a key is configured.
- Paid plans: entitlement structure present and switched off. No Stripe calls.
- Database: Supabase not connected. Prepared, untested Postgres + RLS migration is in `supabase/migrations/20261217000000_init.sql`.
- Error tracking: server-side structured logging only; no Sentry account connected.

## 5. Environment variables

Configured on Vercel (values withheld): `AUTH_SECRET`, `BLOB_READ_WRITE_TOKEN` (injected by the Blob store). Not configured: AI provider keys, Stripe keys, `SENTRY_DSN`. Paid plans and AI provider stay off until those are supplied.

## 6. Tests and results

Filled in after the final verification run (see chat report and README for commands).

## 7. Acceptance checklist

| Requirement | Status | Evidence |
| --- | --- | --- |
| Public multi-user web app, not a mock | Pass | Live deployment; fresh-account smoke test |
| Five attributes, overall and attribute levels | Pass | Unit tests + UI screens |
| Daily, weekly, long-term, challenge, special quests | Pass | Unit and HTTP tests |
| Five starter quests | Pass | Registration test; authored list in docs |
| Coach-reviewed proposals and Coach drafts | Pass | Unit + HTTP tests |
| Daily omen 2% / 1% / 0.1% / 0.01%, once per local day | Pass | Band tests, repeat-roll test |
| Quest XP framework with caps and dividing splits | Pass | Unit tests |
| Activity verdicts; no direct positive XP logging | Pass | Unit + HTTP tests, injected XP ignored |
| Append-only ledger with reversals | Pass | Unit tests |
| Local timezone rollover | Pass | Timezone and flow tests including DST |
| Research investigations, sessions, KNO XP | Pass | Unit + HTTP tests |
| 73 achievements, rarities, hidden, chains, titles, pin, journal, season | Pass | Catalogue test; flow tests; UI |
| Analytics set | Pass | UI + analytics derived from ledger |
| AI Coach grounded in real data | Pass | Deterministic tests; live chat |
| Settings sound, animation, target, export, deletion | Pass | Unit + HTTP + browser tests |
| Responsive mobile and desktop | Pass | Browser test at 390px and desktop |
| PWA manifest, icons, service worker | Pass (installability not device-tested) | Files shipped; Lighthouse/install not run |
| Server decides XP, levels, achievements, rolls, entitlement | Pass | Architecture + tests |
| Per-user isolation | Pass (server-enforced) | Cross-user tests; RLS only prepared |
| Idempotency keys | Pass | Unit + HTTP tests |
| Duplicate activity farming guard | Pass | Tests |
| Supabase PostgreSQL + RLS live | Not done | No Supabase account; migration prepared |
| Stripe | Deliberately off | No account/pricing approval |
| Email verification / password reset | Not done | No email provider connected |
| Sentry, spend alerts | Not done | No account; logging only |
| Platform backup + restore test | Not run on live Blob store | Runbook written; per-user export tested |

## 8. Known limitations

- No Supabase, Stripe, AI provider, Sentry or email provider is connected; those integrations are either substituted (storage/auth) or dormant.
- Live site aliases resolve to Vercel's newer edge IPs which the build machine's network could not reach directly; verification used another Vercel anycast IP for the same hostname. Public DNS may or may not hit the same issue depending on the visitor's network.
- Rate limits on login/register are per warm serverless instance.
- Installing the PWA was not tested on a physical device.
- Password reset and email verification are absent; losing a password means losing access to that account.

## 9. Owner-only actions still required

1. Connect Supabase (project + keys) if the primary Postgres/RLS path is required; apply the prepared migration and port the store adapter.
2. Provide AI provider key(s) if LLM-generated Coach chat is wanted; otherwise deterministic Coach continues.
3. Stripe account and pricing approval before enabling paid plans.
4. Sentry project DSN (or equivalent) and spend alerts.
5. Email provider (e.g. Resend) for verification and password reset.
6. Custom domain/DNS if wanted instead of the vercel.app alias.

## 10. Run, deploy, back up, restore

See README.md and docs/RUNBOOK.md.
