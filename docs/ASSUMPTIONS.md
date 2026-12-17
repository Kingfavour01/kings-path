# Assumptions and authored rules

The brief referred to eleven handoff files and a `spike/` starter project. None were supplied. The build prompt itself was complete enough to work from, so every missing number, list and rubric below was authored for this build. If the original handoff pack appears later, these are the files to reconcile against it.

## Brand

- App name: **The King's Path** (brief said "Stain Maxing"; owner asked for the rename).
- Identity: iron-mind discipline with a Romans 12:2 anchor, dark forge palette, ember and gold accents. "Stains" survive as the XP milestone names (Five Hundred Stains, Stain Bearer, The Stained).
- Tone references: the owner's two shared chats ("Iron Mind Mindset Intro" and "Iron Mind Viral Strategy") were read for tone only. No text from them is reproduced in the app beyond the Romans 12:2 verse both the reference and this build quote.

## Level curve

`threshold(L) = 25 * (L - 1) * (L + 2)` cumulative XP to reach level L. Level 1 = 0, Level 2 = 100, Level 3 = 250, Level 4 = 450, Level 5 = 700, and each next level costs 50 more XP than the last. Cap: Level 100. The overall level uses total XP; each of the five attributes uses the same curve on its own XP.

## Quest XP framework

- Difficulty base: Light 20, Standard 35, Hard 55, Severe 80, Legendary 120.
- Duration multiplier (per session): 15 min or less 0.6; 16 to 30 min 0.8; 31 to 60 min 1.0; 61 to 120 min 1.25; over 120 min 1.5. Allowed range 5 to 240 minutes.
- Sessions: planned session count, 1 to 10. On completion the user reports sessions done; the server counts at most the planned number.
- XP = round(base x duration multiplier x sessions counted x special multiplier), clamped to [5, 600]. Special omen quests cap at 1500.
- Special multipliers: Special x1.5, Legendary x2.5, Mythic x4, A Quest From God x10.
- Splits: weights are normalised, XP is divided by largest-remainder rounding, and shares always sum to the awarded total. Daily quest proposals with multiple sessions are adjusted to 1; durations over 180 minutes are adjusted to 180; a legendary proposal needs a detailed plan (120+ characters) or is adjusted to Hard.

## Five starter quests (all suggested at registration, nothing active or awarded until accepted and completed)

| Quest | Cadence | Difficulty | Minutes | Attribute split | XP |
| --- | --- | --- | --- | --- | --- |
| Cold Open | daily | light | 10 | CONF 100% | 12 |
| Iron Body | daily | standard | 30 | STR 100% | 28 |
| Deep Work Block | daily | standard | 45 | SKL 100% | 35 |
| Feed the Mind | daily | light | 20 | KNO 100% | 16 |
| Check on Someone | weekly | standard | 30 | CHA 70% / CONF 30% | 20 / 8 |

## Daily omen

Bands out of 1,000,000 integer units from `crypto.randomInt`: god 100 (0.01%), mythic 1,000 (0.1%), legendary 10,000 (1%), special 20,000 (2%), otherwise no omen. One roll per user per local date. A non-common roll creates one active omen quest that expires at the end of that local day. Quest templates per tier were written for this build.

## Achievement catalogue (73)

Authored in `src/lib/achievements.ts`. Rarities: common, uncommon, rare, epic, legendary, mythic. Categories: quests (12), consistency and return (10), XP milestones (8), attributes (10), body and logged effort (6), mind and research (8), character/proposals/journal (6), omens (6), Season of the Forge (4), hidden/targets (3). Seven are hidden. Nineteen grant equippable titles. The seasonal challenge "Season of the Forge" runs 1 December 2026 to 20 March 2027 UTC and is badge-only.

## Activity review rubric

- Categories and bases per log: training 30 (80% STR, 20% CONF); study 28 (85% KNO, 15% SKL); craft work 26 (80% SKL, 20% CHA); social courage 22 (60% CHA, 40% CONF); character 24 (70% CHA, 30% CONF); rest and setback 0 and no attributes.
- XP = round(base x duration multiplier x effort multiplier), effort 1..5 mapped 0.6, 0.8, 1.0, 1.15, 1.25; clamped to [5, 80].
- Adjusted when duration exceeds 180 minutes (capped), effort 5 exceeds 120 minutes (capped), or the raw value exceeds 80 XP.
- Needs detail when the description is under 20 characters or fewer than 4 words, the category is unknown, duration is outside 5 to 480 minutes, or effort is outside 1 to 5.
- Rejected with a care message (zero XP) for self-harm, disordered eating, reckless overtraining or drink-driving, and sleep deprivation phrases. Rejected as duplicate for the same normalised description within 36 hours or same category and duration within 45 minutes of an approved or adjusted log.
- Rate limits: 25 activity reviews per local day; 20 quest proposals per local day; 2 Coach-drafted quests per local day; 30 Coach chat messages per hour; 120 research XP per local day.

## Research module

- Session length 10 to 180 minutes; XP = min(60, round(minutes / 3)), further capped by the 120 XP daily allowance. KNO only.
- Concluding needs at least one logged session and awards a one-time 25 KNO XP bonus.
- External references: up to 20 per investigation, http/https only, label defaults to the hostname. No integration with or data from the owner's personal Research OS exists.

## Coach

- Reviews (activities, proposals) and chat fallback are deterministic rules. The AI provider abstraction (OpenAI, Anthropic, Gemini) only generates chat text when a key is configured; a simple numeric guard replaces replies that cite numbers absent from the snapshot.
- Coach drafts come from fixed templates aimed at the user's two weakest attributes.

## Stack substitutions

See README "Stack and substitutions". Main point: Supabase was not connected, so production runs on an append-only private Vercel Blob event store with own scrypt/HMAC auth. `supabase/migrations/` contains the untested Postgres + RLS migration for the requested primary path.
