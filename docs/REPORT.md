# The King's Path: consolidated delivery report

Prepared by MARK for the King. This is the single consolidated report the build brief asked for.

## 1. Live URL

https://the-kings-path.vercel.app

Live and verified with fresh accounts: health reports the production Blob store, and 70/70 HTTP checks plus 2/2 browser journeys passed against this URL on the hardened deployment (`355b027`).

## 2. Repository and deployment identifiers

- GitHub repository: https://github.com/Kingfavour01/kings-path (branch `main`).
- Base commit tested live: `cd4360b32f3cff15138a309d087aa18941d7a20c`; follow-up docs commit `dcd2767`; hardening commit `355b027b9783049d13049a6a3f2875afcf66be3a`.
- Vercel project: `the-kings-path` (`prj_hDVR5OKCEiFPXWHyA9rVYehOqMk0`).
- Production deployment currently serving `the-kings-path.vercel.app`: `dpl_HSn16XKHxvgBtShpYG9tUTUNSaqU` at commit `355b027`, READY.
- Earlier deployments: `dpl_FvVYjXiKumwLLLSkDieqbCea2cKp` at `dcd2767`; first deployment `dpl_EXFSw9TJwkuT7NRM2bNca2LKaUUm` was replaced because it started before the Blob store token was attached and reported store `file`.
- Storage: private Vercel Blob store `kings-path-events` (`store_pXnV6piFV1OI5G4A`, iad1).

## 3. What was built, section by section

- **Overview:** level ring, today's omen card (draw button, odds, omen quest with claim), today's XP, weekly target bar, lowest attribute, active quests with quick completion, suggestions with quick accept, pinned showcase.
- **Attributes:** CONF, STR, SKL, KNO and CHA with level rings, XP progress, virtue names, comparison bars and a plain note on how divisions work.
- **Quests:** active board across special, daily, weekly, long-term and challenge cadences; suggestions from starters, Coach drafts and user proposals with accept, edit and dismiss; proposal form with Coach verdict card; proposal history; expired list and recent completions.
- **Research:** self-contained investigations with questions, sittings that award KNO XP (up to 60 per sitting, 120 per local day), one-time +25 conclusion bonus, external reference links (http/https only, up to 20), no access to or duplication of the owner's personal Research OS.
- **Achievements:** 73 achievements across six rarities and ten categories, 7 hidden and masked until earned, chains, 19 equippable titles, up to 3 pinned on the showcase on the free plan (6 on Pro when paid plans are enabled), journal notes per achievement, Season of the Forge seasonal progress.
- **Activity Log:** one honest description plus category, minutes and effort. The Coach returns approved, adjusted, rejected or needs-detail with a note and an XP split. No input for XP exists.
- **Analytics:** XP per day (30 days), cumulative XP line, XP per month (6 months), XP per week (8 weeks) against the weekly target, progression rate, 12-week consistency heatmap, attribute comparison, weekly target and streak stats, table fallback for daily bars.
- **AI Coach:** chat transcript with quick prompts. Deterministic rules by default; OpenAI, Anthropic or Gemini adapters activate only when a key is set. Uses only the signed-in user's snapshot and never writes XP.
- **Settings:** display name, timezone with detect button, weekly XP target, animation intensity (off, subtle, full), sound toggle, title equip, plan status, JSON export, full account deletion with typed confirmation.
- **Public pages:** landing, register, login, offline fallback, privacy policy, terms, AI disclosure, support, public delete-account page.
- **PWA:** manifest, 192 and 512 icons plus maskable icon, service worker caching only the shell and static assets (API responses are never cached).

## 4. Services used

- Hosting: Vercel, Next.js 16.5.3, React 19.3.1, TypeScript 5.9, Tailwind CSS 4.
- Storage: private Vercel Blob store; one immutable private JSON blob per event plus hashed auth records.
- Auth: own implementation, async scrypt password hashing at N=2^17 (existing hashes at the old cost still verify), account-existence check on every authenticated request, and HMAC-signed HttpOnly session cookie (30 days).
- Coach: deterministic rules in production; provider adapters compiled but inactive (no key configured).
- Paid plans: entitlement structure present; switched off. No Stripe call is made.
- Database: Supabase not connected. Prepared but unapplied Postgres + RLS migration lives at `supabase/migrations/20261217000000_init.sql`.
- Error tracking: server-side structured logging in `src/lib/api.ts`; no Sentry account connected.

## 5. Environment variables

| Name | State | Purpose |
| --- | --- | --- |
| `AUTH_SECRET` | Set on Vercel (encrypted) | Signs session cookies. |
| `BLOB_READ_WRITE_TOKEN` | Set on Vercel by the Blob store | Private event store access. |
| `OPENAI_API_KEY`, `ANTHROPIC_API_KEY`, `GEMINI_API_KEY`, `OPENAI_BASE_URL`, `AI_MODEL` | Not set | Optional LLM chat provider. |
| `ENABLE_PAID_PLANS`, `STRIPE_SECRET_KEY`, `STRIPE_PRICE_PRO_MONTHLY` | Not set | Keep paid plans off. |
| `SENTRY_DSN` | Not set | Reserved for error tracking. |

No secret values are recorded here or in the repository.

## 6. Test commands and results

| Command | Result |
| --- | --- |
| `npm run typecheck` | Pass, zero errors. |
| `npm test` | Pass, 52/52 Vitest tests in 2 files. |
| `npm run build` | Pass, production build with all routes generated. |
| `node tests/e2e/api-smoke.mjs http://localhost:3100` | Pass, 70/70 HTTP checks on local production build with file store, including a concurrent complete race, timezone cooldown and stale-cookie rejection. |
| `npx playwright test` (local) | Pass, 4/4 browser tests: full desktop flow with modal Escape and focus restore, 390px mobile overflow on all nine screens, failed-load retry screen, and 44px touch targets. |
| `node tests/e2e/api-smoke.mjs https://the-kings-path.vercel.app` | Pass, 70/70 against live Vercel + private Blob store, fresh accounts, race and stale-cookie checks included, accounts deleted at the end. |
| `npx playwright test` (live URL) | Pass, 2/2 browser journeys against the live site on commit `355b027`. |

Note on the live runs: the build machine's network could not reach the anycast IP `216.198.79.131` that local DNS returned for the alias. Another Vercel anycast IP (`76.76.21.21`) serves the same hostname and certificate, so the smoke script accepted `SMOKE_IP=76.76.21.21` and Playwright used a Chromium host-resolver rule. The app itself was not modified for this; the alias answers normally from the public internet edge and from other Vercel IPs. Two browser-test accounts remain in the live store as harmless test records.

## 7. Acceptance-test checklist

| Requirement | Status | Evidence |
| --- | --- | --- |
| Public multi-user web app, not static mock or partial CRUD | Pass | Live deployment; full journey on production |
| Five attributes | Pass | Unit tests, UI, production screenshot |
| Overall and attribute levels on a supplied-style curve | Pass with authored curve | `docs/ASSUMPTIONS.md`; capacity for Level 100 |
| Five starter quests | Pass with authored quests | Registration test, production UI |
| Daily, weekly, long-term, challenge quests | Pass | Engine + HTTP tests |
| Coach-reviewed proposals, Coach drafts, accept/edit/dismiss | Pass | Unit + HTTP + browser tests |
| Omen roll 2% / 1% / 0.1% / 0.01%, once per user per local day | Pass | Band tests at every boundary, repeat-roll tests |
| Quest XP base x duration x sessions with caps | Pass | Unit tests |
| Splits divide XP and always sum to the award | Pass | Unit tests over many totals |
| Activity approved, adjusted, rejected, needs-detail; logs count record | Pass | Unit + HTTP tests |
| No direct positive XP logging | Pass | No endpoint accepts XP; injected XP ignored in HTTP test |
| Append-only ledger; corrections by reversal | Pass | Flow tests; no update/delete path exists |
| Daily/weekly rollover in user's timezone, DST-safe | Pass | Timezone tests including New York spring-forward |
| Research investigations and sessions award KNO XP | Pass | Unit + HTTP + browser tests |
| 73-achievement catalogue with rarities, hidden, chains, titles, pin, journal, season | Pass with authored catalogue | Count test, unlock tests, hidden masking test, UI |
| Analytics: daily, cumulative, monthly, attribute comparison, heatmap, weekly target, progression rate | Pass | UI and ledger-derived calculations |
| AI Coach uses only signed-in user's real data | Pass | Deterministic tests and live reply citing real Level/XP |
| Settings: sound, animation, target, export, deletion | Pass | Unit + HTTP + browser tests |
| Responsive mobile and desktop | Pass | 390px and 1360px Playwright runs, no horizontal overflow |
| Installable PWA behaviour | Pass for files; install not device-tested | Manifest, icons, service worker shipped |
| Server decides XP, levels, achievements, rolls, entitlement | Pass | Architecture and tests |
| User isolation and Row Level Security | Partial: isolation enforced server-side, RLS prepared only | Cross-user HTTP/unit tests pass; live RLS awaits Supabase |
| Idempotency keys prevent double XP | Pass | Unit + HTTP tests |
| Duplicate activity cannot be farmed | Pass | Unit + HTTP tests |
| Coach never invents progress; refuses unsafe rewards; does not punish rest | Pass | Care tests, rest test, deterministic rules |
| Production DB migrations and seed | Partial | App store needs no migration; Supabase migration prepared, not applied |
| Auth email configuration | Not done | No email provider; password reset absent |
| Privacy, terms, AI disclosure, support, deletion pages | Pass | Shipped and linked |
| Error tracking and spend alerts | Not done | No Sentry account, no billing alerting |
| Platform backup and restore test | Not run on Blob store | Runbook written; per-user export and restore format tested |
| Production deployment | Pass | Live URL above |
| Stripe subscriptions | Deliberately off | No account or pricing approval |

## 8. Known limitations and deferred items

- Supabase, Stripe, Sentry, AI provider and email provider are not connected. See substitutions in the README and the migration path in the runbook.
- Live URLs on the new Vercel anycast range may be unreachable from some networks (including this build machine until pointed at another Vercel IP); that is a network routing issue, not an app error.
- Login and registration rate limits are kept in memory per warm serverless instance, so they are approximate under horizontal scaling. Authenticated limits are counted from the user's own records and hold across instances.
- No email verification, password reset or change-password flow exists on this deployment.
- The service worker install flow was not tested on a physical mobile device.
- The two tabs of an engineer inspecting the store can see event ordering only by append time; events within one millisecond rely on insertion order.
- Coach drafted quests return a random UUID id, so ordering of two drafts created in the same millisecond is not guaranteed.

## 9. Exact owner-only actions still required

1. Supabase: create the project, run the prepared migration, provide project URL/keys if the primary Supabase stack is mandatory.
2. AI provider: provide one key if LLM-generated Coach replies are wanted; the app works without it.
3. Stripe: account, product and price approval before enabling paid plans.
4. Sentry (or equivalent): DSN and spend/usage alerts.
5. Email provider for verification and password reset.
6. Custom domain/DNS if the vercel.app alias is not wanted.

Nothing in that list blocks using the live app today.

## 10. How to run, deploy, back up and restore

See `README.md` for local setup, environment variables and architecture, and `docs/RUNBOOK.md` for deployment, backup, restore, secret rotation and the future Supabase move.

## 11. Hardening pass after Finn's review (commit `355b027`)

- **Write races:** every action now runs under a per-user in-process queue plus an atomic store lock (Blob create-only lock with TTL, file lock for local). Fold guards ignore duplicate rewards, so concurrent completes or omen rolls pay once. Proven by unit tests and the live concurrent-complete HTTP check.
- **Timezone hopping:** timezone changes are limited to once every 7 days, and accepted quests keep the timezone active at acceptance for their reset window. A second immediate change returns 429 with `TIMEZONE_COOLDOWN`.
- **Supabase migration:** browser roles have only SELECT policies and every INSERT/UPDATE/DELETE grant on gameplay tables is revoked. Service-role account-deletion cascades can remove ledger rows, while the append-only trigger still blocks updates.
- **Failed load screen:** `/api/state` failures now show an error panel with a working Try again button instead of an endless "Opening your ledger" spinner. Covered by a Playwright test.
- **Payload cap:** the state view returns at most 100 ledger entries, 200 activities, 200 sessions, 100 Coach messages and 50 proposals; full history remains in the JSON export.
- **Accessibility:** `--color-faint` is now `#938771`, modal is a native `<dialog>` with Escape, focus trap and focus restore, touch targets are at least 44px on coarse pointers, inputs are 16px on phones, and journal keys are stable.
- **Sessions:** `requireUser` re-checks the account record, so a token from a deleted account is rejected immediately, including `/api/auth/me`.
- **Coach rules on edit:** editing a suggestion re-runs the daily-session, duration and legendary-detail adjustment rules.
- **Other fixes:** async scrypt at N=2^17 with legacy hash support, plan limits enforced for active quests, pinned achievements and daily drafts, expired recurring starter quests renew next period, duplicate-activity checks use capped minutes, fractional effort is rejected, omen achievement copy matches its metrics, past weeks keep the weekly target active at the time, 404 and error pages exist, login/register/delete-account have metadata, registration no longer reveals whether an email exists, and the app sends a Content-Security-Policy header.
- **Still open and non-blocking:** login and registration rate limits remain in memory per warm instance (authenticated limits read the user's records and hold across instances), there is no password reset or email verification, and Supabase, Stripe, Sentry and an AI key are still not connected.

## 12. Remaining findings closed (commit `e8e9774`)

- **Script CSP:** `src/proxy.ts` puts a fresh nonce on every page request; production `script-src` is `'self' 'nonce-…' 'strict-dynamic'` with no `unsafe-inline`. `src/app/layout.tsx` reads request headers so every route renders per request, and every script tag in the served HTML carries the matching nonce. Confirmed locally and live: CSP header, matching nonces, and zero `securitypolicyviolation` events or console security errors across all nine app screens. Styles keep `'unsafe-inline'` because progress bars and attribute colours are inline style attributes.
- **Action leases:** each claim is its own store file (`src/lib/lease.ts`) named `<createdAt>-<expiresAt>-<token>.json`. The earliest live claim wins, contenders withdraw their own claim, and a release deletes only files carrying the caller's own token. Leases renew every 5 seconds while an action runs and are re-checked before the write; a worker that lost its lease saves nothing and returns 409 BUSY. Implemented for both the Vercel Blob store and the local file store.
- **Atomic draft and proposal events:** `proposeQuest` writes one `quest.proposed` event carrying the approved quest (`suggestedQuests`), and `draftCoachQuests` writes one `quests.drafted` event carrying the whole batch. A crash can no longer store half an action. Older stored events still fold correctly; a unit test covers the legacy two-event form.
- **Legacy password hashes:** a successful sign-in with an older scrypt cost re-hashes the password at the current cost (N=2^17) and updates the auth record.
- **Design debt:** 10px and 11px text sizes are gone (the smallest UI text is now 12px, including the eyebrow, chips and SVG axis labels); numeric fields keep their text while editing so clearing one never snaps to 0; the shell has a skip link to `<main>`; the heatmap lists every day's XP in a "Daily totals" disclosure; attribute chips print the full attribute name instead of hiding it behind a tooltip; footer links, the effort slider, filter chips and disclosure rows are 44px on coarse pointers while passive chips stay compact; bare buttons, summaries and cards get `:focus-visible` outlines; the dialog body uses `overscroll-behavior: contain`; `error.tsx` uses the product voice ("The forge sputtered"); loading and placeholder text uses a single ellipsis character or a real example URL; the pinned star has screen-reader text and the disabled Conclude button explains itself.
- **Verification:** 62/62 unit tests pass, 6/6 Playwright browser tests pass locally, and 70/70 API checks pass live. Live Playwright: the desktop journey, mobile overflow, CSP/skip-link/number-field and phone polish checks passed against `e8e9774`; the two hardening checks now register through the browser (Playwright's APIRequestContext ignored this machine's host-resolver override) and passed live against `21f30d2`. Typecheck and production build are clean. The app code is `e8e9774`; docs and the test tweak are `21f30d2`, served by deployment `dpl_6KcvsFQDfmepJFKVNdmnA8VJuT4T` at https://the-kings-path.vercel.app.
- **Next:** Finn's mobile redesign pass (mobile-design-review, mobile-redesign-app, mobile-taste, Expo native-feel skills, HIG doctor final check, unslop recheck), with every design decision recorded in `MOBILE-DESIGN.md`.
