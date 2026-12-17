# The King's Path

An iron-mind progression app: five attributes, Coach-verified XP, an append-only ledger, honest empty states and a rules-based Coach. Built as a full multi-user web app with Next.js 16 (App Router, React 19, TypeScript), deployed on Vercel.

The original brief called this "Stain Maxing" and referenced a handoff pack that was never supplied. The app was rebuilt from the brief alone and renamed **The King's Path** at the owner's request. Everything that had to be invented (level curve, XP numbers, starter quests, the 73 achievements, Coach rubrics) is listed in [docs/ASSUMPTIONS.md](docs/ASSUMPTIONS.md).

## Quick start

```bash
npm install
cp .env.example .env.local   # set AUTH_SECRET to any long random string
npm run dev                  # http://localhost:3000, JSON file store under .data/
```

Tests:

```bash
npm test                 # 43 Vitest unit + integration tests
npm run typecheck        # tsc --noEmit
npm run build            # production build
node tests/e2e/api-smoke.mjs http://localhost:3000   # 63 HTTP checks against a running server
npx playwright test      # 2 browser journeys (needs a running server; BASE_URL=...)
```

Playwright uses its bundled Chromium. Set `PW_EXE=/path/to/chrome` to point it at an installed browser.

## Stack and substitutions

| Brief asked for | What this build uses | Why |
| --- | --- | --- |
| Next.js, React, TypeScript | Next.js 16.5, React 19.3, TypeScript 5.9 | As requested. |
| Tailwind CSS or equivalent | Tailwind CSS 4 with a small design-token layer in `src/app/globals.css` | As requested. |
| Supabase Postgres + Auth + Storage + RLS | Own email/password auth (scrypt + signed HttpOnly cookie) and an append-only event store in a private Vercel Blob store | No Supabase account or token was connected in this environment. `supabase/migrations/20261217000000_init.sql` ships the Postgres schema with Row Level Security for the migration path. Tenant isolation today is enforced server-side: every event, read and write is keyed by the authenticated user id, and tests prove cross-user access fails. |
| Vercel hosting | Vercel | As requested. |
| Server-side AI provider behind abstraction | `src/lib/ai.ts`: deterministic rule-based Coach by default; OpenAI, Anthropic and Gemini adapters activate when their key is set | No AI key was available. The app is fully functional without one. |
| Stripe optional subscriptions | Entitlement structure (`src/lib/plan.ts`), dormant | No Stripe account or pricing approval. `ENABLE_PAID_PLANS` stays false. |
| Sentry or equivalent | Structured server-side error logging in `src/lib/api.ts`; `SENTRY_DSN` slot reserved | No Sentry account. No error-tracking SDK is wired yet. |
| Vitest/Node + Playwright | Vitest 5 + Playwright 1.66 | As requested. |

## Architecture

```
src/lib/            pure domain code, no UI
  types.ts          attributes, quests, events, profile
  time.ts           timezone-aware local day/week maths (Intl based, DST-safe)
  leveling.ts       level curve: threshold(L) = 25 (L-1)(L+2)
  xp.ts             quest XP = base x duration band x sessions, caps 600 / 1500; splits divide
  review.ts         Coach rules: activity review, proposal review, drafts, omen tiers, templates
  fold.ts           deterministic fold of a user's event stream; evaluates achievements once
  stats.ts          analytics counters derived from ledger and records
  achievements.ts   73-achievement catalogue and titles
  starters.ts       five starter quests
  engine.ts         every mutating action -> events to append (validation lives here)
  ai.ts             provider abstraction, snapshot, system prompt, deterministic Coach
  auth.ts           scrypt password hashing, HMAC session tokens
  store.ts / fileStore.ts / blobStore.ts   append-only storage adapters
  service.ts        register/login, load+fold, runAction with idempotency, export, delete
  view.ts           client-safe projection of state (masks hidden achievements)
src/app/api/        thin route handlers; all call engine through runAction
src/app/(app)/      nine signed-in screens (Overview, Attributes, Quests, Research,
                    Achievements, Activity Log, Analytics, AI Coach, Settings)
src/app/            landing, login, register, offline, privacy, terms, AI disclosure,
                    support, delete-account
supabase/           Postgres + RLS migration for the primary platform path
tests/unit/         domain + flow tests on an in-memory store
tests/e2e/          HTTP smoke script and Playwright journeys
```

### Integrity model

- **Event sourcing.** Every action appends one or more immutable events (`kp/u/<userId>/ev/<stamp>-<id>.json` in a private Blob store). State is a deterministic fold. Nothing is overwritten or deleted, except whole-account deletion.
- **Server-authoritative XP.** The browser never computes awarded XP; it only shows a preview from the same framework. No endpoint accepts XP, level or achievement values.
- **Idempotency.** Each action carries an `Idempotency-Key`; the fold records the first result per key and replays it without appending.
- **Cadence locks.** Daily and weekly quests check the local period key from the user's IANA timezone; a completed quest is refused again in the same local day or ISO week, then returns at the next local reset.
- **Omen rolls.** Drawn on the server with `crypto.randomInt`, stored per user per local date. Repeated requests return the stored roll. Bands out of 1,000,000: god 100 (0.01%), mythic 1,000 (0.1%), legendary 10,000 (1%), special 20,000 (2%).
- **Activity farming.** Same normalized description within 36 hours, or the same category and duration within 45 minutes, is rejected. Over-long logs are capped and marked adjusted. Risky, disordered, sleep-deprived or self-harm content is rejected with a care message and zero XP. Rest and setback are approved with zero XP and no penalty.
- **Achievements.** Re-evaluated after every ledger-affecting event; a code unlocks once and is never removed. Hidden achievements stay masked in the API view until earned.
- **Ledger corrections.** `reverseLedgerEntry` appends a negative entry referencing the original; originals are never edited.
- **Account isolation.** Every store key is the authenticated user id; unknown or foreign ids return 404. Rate limits apply per action type.

## Environment variables

| Name | Required | Purpose |
| --- | --- | --- |
| `AUTH_SECRET` | yes in production | Signs session cookies (16+ chars). |
| `BLOB_READ_WRITE_TOKEN` | on Vercel | Private Vercel Blob store; set when the store is connected. Without it local dev uses `.data/`. |
| `OPENAI_API_KEY` / `ANTHROPIC_API_KEY` / `GEMINI_API_KEY` | no | Enables the LLM chat provider. Otherwise the deterministic Coach answers. |
| `OPENAI_BASE_URL`, `AI_MODEL` | no | Override provider endpoint or model. |
| `ENABLE_PAID_PLANS`, `STRIPE_SECRET_KEY`, `STRIPE_PRICE_PRO_MONTHLY` | no | Paid plans stay off unless all are set. |
| `SENTRY_DSN` | no | Reserved for error tracking. |
| `KP_STORE`, `KP_DATA_DIR` | local only | `file` (default) or `memory`; local data folder. |

## Operations

- **Deploy:** push to `main` (Vercel Git integration) or `vercel --prod`. Required env: `AUTH_SECRET`, blob token.
- **Backup:** per-account export lives at `GET /api/account/export`. Platform backup: enable Vercel Blob backups/versioning for the store, or run a scheduled job listing `kp/u/` prefixes and copying each blob to a second private store. See `docs/RUNBOOK.md`.
- **Restore:** re-upload exported `rawEvents` (each already carries `userId`) to `kp/u/<userId>/ev/<stamp>-<id>.json` with the original `at`-derived stamp. The fold rebuilds state exactly.
- **Health:** `GET /api/health` returns store kind, active Coach provider and whether paid plans are enabled.

## Known limitations

See [docs/REPORT.md](docs/REPORT.md) for the consolidated report, acceptance checklist, and the exact owner-only actions that remain.
