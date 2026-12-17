# Runbook: run, deploy, back up, restore

## Local development

1. `npm install`
2. Copy `.env.example` to `.env.local` and set `AUTH_SECRET` to a long random value (`openssl rand -hex 32`).
3. `npm run dev` and open http://localhost:3000.
4. Without `BLOB_READ_WRITE_TOKEN`, data is stored as JSON files under `.data/` (one folder per user plus hashed auth records). Delete `.data/` to reset local state.

## Tests

| Command | What it proves |
| --- | --- |
| `npm test` | 62 Vitest tests: level curve, XP framework, splits, omen probabilities, timezone rollovers, registration, starter quests, daily/weekly locks, idempotency, user isolation, append-only reversals, activity review (approve, adjust, duplicate, care rejection, rest), proposals, drafts, research caps and bonus, achievements, journal, titles, hidden masking, deterministic Coach, settings, export, account deletion, token-owned lease release and renewal, single-event proposal and draft actions, legacy hash upgrade and CSP contents. |
| `npm run typecheck` | Strict TypeScript across app and tests. |
| `npm run build` | Production Next.js build. |
| `node tests/e2e/api-smoke.mjs <url>` | 70 HTTP checks against a running server (local or live): auth, every action, isolation across two accounts, export, deletion, concurrent-complete race, timezone cooldown, stale-cookie rejection. |
| `BASE_URL=<url> npx playwright test` | 6 browser checks: the desktop journey, the 390px mobile overflow pass, failed-load retry, 44px touch targets, and the nonce CSP, skip link, number-field, heatmap and phone polish checks. Set `PW_EXE` to use an installed Chrome/Chromium; `PW_RESOLVE` to pin a host IP; `SHOT_DIR` saves screenshots. |

Note on live browser runs: registration is rate limited to 10 attempts per 10 minutes per IP, so run the full browser suite before the API smoke script or wait for the window to reset.

## Deploy to Vercel

1. Push the repository to GitHub.
2. Create a Vercel project linked to the repo (framework preset Next.js, no build overrides needed).
3. Create a **private** Vercel Blob store and connect it to the project. Confirm `BLOB_READ_WRITE_TOKEN` appears in project environment variables.
4. Add production environment variables: `AUTH_SECRET` (required), optionally `OPENAI_API_KEY` or `ANTHROPIC_API_KEY` or `GEMINI_API_KEY` plus `AI_MODEL`. Keep `ENABLE_PAID_PLANS` unset or `false` unless Stripe keys and pricing approval exist.
5. Deploy. Verify `GET /api/health` shows `store: "vercel-blob"`, the expected `coach`, and `paidPlansEnabled: false`.
6. Run `node tests/e2e/api-smoke.mjs https://<domain>` and confirm `/api/health` before announcing.

## Backups

- **Per-user export:** every account can download profile, computed view and all raw events at `GET /api/account/export`.
- **Store backup:** each event is one immutable blob under `kp/u/<userId>/ev/`; auth records are under `kp/auth/`. Take a periodic copy with Vercel Blob tooling (or a scheduled script using `list()` and `get()`) into a second private store or encrypted archive. Back up the `AUTH_SECRET` separately: losing it signs everyone out but does not lose data.
- **Restore test:** restore into a fresh Blob store, set `BLOB_READ_WRITE_TOKEN` to it, sign in with a test account and compare `GET /api/state` totals against the exported JSON. Because state is a fold of the raw events, matching totals plus event counts confirms a clean restore.

## Restore an individual account

1. Take the exported JSON (`rawEvents` array; each event already includes `userId`).
2. For each event, upload it to `kp/u/<userId>/ev/<17-digit ms timestamp of at>-<event id>.json` with `access: "private"`.
3. Recreate the auth record at `kp/auth/<sha256(lowercased email)>.json` with a fresh scrypt hash and the same `userId`, then sign in.
4. `GET /api/state` must reproduce the exported view.

## Rotating secrets and providers

- `AUTH_SECRET`: change and redeploy; all sessions end, data is untouched.
- AI provider: add the key and redeploy; `/api/health` shows the provider. Remove the key to return to the deterministic Coach.
- Paid plans: do not enable until Stripe keys and pricing are approved. When ready, set `ENABLE_PAID_PLANS=true`, `STRIPE_SECRET_KEY`, `STRIPE_PRICE_PRO_MONTHLY`; the entitlement check in `src/lib/plan.ts` is already wired into the view.

## Moving to Supabase later

1. Create a Supabase project; run `supabase/migrations/20261217000000_init.sql` (not executed or tested in this build).
2. Enable email confirmation and password reset in Supabase Auth.
3. Implement a Supabase repository with the same methods as `DataStore`; keep all engine functions unchanged.
4. Re-run unit tests against the new store, then the smoke script on staging.
