# MOBILE-DESIGN.md

The King's Path: mobile design review, redesign decisions, and the committed design
system. Written by FINN (mobile design) on commit `063f317` (baseline artifacts on
`9db9bfb`, app code `e8e9774`). This file is the design source of truth: read it before
any UI decision, and refresh it (delta report) rather than regenerating.

## App Read

```
APP READ: self-directed discipline/progression utility for one accountable user,
solemn "forge and ledger" brand voice, dark-first unified-brand PWA.
platforms: phone web (Android-first, the King checks on his phone) first-class,
           desktop web best-effort
posture: unified-brand (one look everywhere; PWA, no App Store/Play chrome)
```

Stack: Next.js 16 App Router, React 19, Tailwind 4, PWA (`display: standalone`,
maskable icon, service worker). It is a web app; mobile patterns are applied in web
code. It is NOT React Native/Expo and was not ported.

### Dials (mobile-taste 1)

| Dial | Value | Why |
| --- | --- | --- |
| DESIGN_EXPRESSION | 5 (branded-native) | Custom ember/gold identity and serif display, but conventional navigation chrome and system behaviours |
| MOTION_INTENSITY | 3 | Press feedback and quiet transitions only; an in-app motion setting plus `prefers-reduced-motion` must always win |
| VISUAL_DENSITY | 4 | Data-honest but one-handed consumer spacing |

Dial floors that nothing overrides: touch targets >= 44px on coarse pointers, reduced
motion honored, no animation that blocks input.

## Review (mobile-design-review)

Method note: the shared rubric files (`_shared/references/review-rubric.md`, `tells.md`)
are not present in this skill install. The ten-category rubric structure, the mobile-taste
tell catalog (section 10), a mechanical grep pass, and live Playwright walkthroughs
(Chromium iPhone 390x844 DPR3 touch, Pixel 360x800 DPR2.75 touch, desktop 1440x900) were
used instead. Letter scale: A excellent, B good, C acceptable, D poor, F fail.
Full finding list: `design-baseline.json` (committed).

### Score before

| Category | Grade | Plain English |
| --- | --- | --- |
| First impression | B | Confident dark "forge" identity; but the phone header showed a brand line plus a truncated nav strip |
| Navigation | C | Nine destinations in one horizontally scrolling strip; labels cut off at 360px; nothing reachable in the thumb zone |
| Layout and spacing | B | No sideways overflow anywhere, consistent 16px padding; but every screen opened with a 3-5 line paragraph before any content |
| Typography | B | Serif display + system body, 12px floor; scale slightly loose on phones |
| Color and contrast | B+ | One ember accent, warm neutral ramp, semantic state colors; 16 raw hex literals scattered through screens |
| Touch and interaction | B | 44px pass already done on most controls; the header logo (28px) and "All quests" (16px) missed it; press feedback was a 1px nudge |
| States | B | Loading/empty/error all covered; loading was a bare spinner, not a shape of what is coming |
| Motion | B- | Rise/fade/pulse with a settings switch and reduced-motion support; no feedback on page changes |
| Accessibility | B+ | Skip link, focus-visible rings, native `<dialog>`, aria labels, screen-reader text on the heatmap |
| Content and copy | A- | Honest, specific, no filler; a few subs ran long |

**Design Score: B. AI Slop Score: low** (no icon-chip rows, no indigo pipeline, no emoji
icons, no fake data; the mild "card stack" is legitimate grouped data).

### Score after the redesign

| Category | Before | After |
| --- | --- | --- |
| First impression | B | B+ (compact header, content visible sooner) |
| Navigation | C | B+ (thumb-reach tab bar, 2 taps to any screen) |
| Layout and spacing | B | A- (no overflow at 360/390, safe areas honored) |
| Typography | B | B+ (compact PageHeader, 12px floor enforced) |
| Color and contrast | B+ | A- (all screen colors via tokens) |
| Touch and interaction | B | A- (no target under 44px found in walkthrough) |
| States | B | B+ (skeleton mirrors the overview) |
| Motion | B- | B+ (press scale, page fade, both collapsible) |
| Accessibility | B+ | A- (all of the above preserved, dialog pattern reused) |
| Content and copy | A- | A- (subs trimmed, voice kept) |

**Design Score: after A-.** Verified by re-running the same walkthrough: `overflowX=0`
on all nine screens at both phone widths, zero controls under 44px, More sheet opens,
navigates and closes with Escape.

## The redesign, screen by screen

### Shell / navigation (the core move)

- **Bottom tab bar on phones** (`nav[aria-label='Main mobile']`, hidden on `lg`): the
  daily loop gets thumbs. Tabs: **Overview, Quests, AI Coach**, plus **More**.
- **More** opens a native `<dialog>` styled as a bottom sheet (`.sheet-dialog`): the six
  secondary screens (Attributes, Research, Achievements, Activity Log, Analytics,
  Settings) as 44px rows with icons, and **Sign out** as a clearly destructive button at
  the end. Escape, backdrop click and Close all dismiss it; focus returns to the
  trigger. Active quest count is a badge on the Quests tab.
- **Desktop keeps the sidebar unchanged** (all nine destinations, profile card, sign out).
- The old top chip strip is gone; the phone header is now one 44px-padded brand link
  plus the level chip and XP.
- Route names, deep links and the aria-labels the tests rely on are unchanged.

### Safe areas

`viewportFit: cover` was already set, so the PWA could draw under the notch and home
indicator with nothing compensating. Added:

- `.safe-top` (env safe-area top) on the phone header.
- `.tabbar` pads its bottom with `env(safe-area-inset-bottom)`; the More sheet keeps its
  own inset via `@supports`.
- `main` uses `.main-pad`: `calc(6.75rem + safe-area)` bottom on phones, `2.5rem` on
  desktop, so content always clears the bar.
- Footer: `calc(4.75rem + safe-area)` bottom on phones so legal links never sit behind
  the bar (caught by the walkthrough bottom-of-page screenshot).

### Tokens and colour (F-004)

Added to `@theme`: `--color-ok-text`, `--color-danger-text`, `--color-danger-bg`,
`--color-track`, `--color-special-god`, `--color-kno-text`. All 16 inline hex literals in
screens were replaced with token utilities (`text-ok-text`, `bg-track`,
`border-special-god/70`, ...). Chart color props (`charts.tsx`) intentionally stay as
data-viz values mapped to the same palette. One accent (ember), one warm gray ramp,
semantic greens/reds for verdicts. Dark-only is a deliberate identity choice (see
Rejected).

### Typography

- Serif display (Iowan/Palatino stack) for titles, system sans for everything else;
  both were already right and stay.
- `PageHeader` on phones: title `1.65rem`, sub `0.82rem`, tighter margins; desktop
  unchanged (`4xl`/`sm`).
- The 12px minimum type floor is enforced: tab bar labels 12px, badges 12px. Two of my
  first drafts were 10.9px and 10.4px and were fixed before commit.
- Page sub copy: trimmed the seven longest to one or two sentences each (quests,
  activity, research, coach, attributes, achievements, settings). The honest-policy
  meaning was kept; only repetition was cut.

### Touch targets and press feedback

- Header brand link is a 44px target; "All quests" on overview is now a `btn-sm` ghost
  button (44px on coarse pointers via the existing CSS rule).
- `.btn:active` scale 0.98; tab bar items scale 0.94 with a color lift.
- The passive-chip rule stands: chips are labels, filter chips are buttons and get 44px
  via the coarse-pointer block.

### Motion

- `page-in`: 0.28s fade-and-rise on `main` so navigation feels like movement.
- `skeleton`: a shimmer block that mirrors the overview's stacked panels replaces the
  bare "Opening your ledger" spinner; screen-reader label kept.
- Both collapse under the in-app motion setting (`[data-anim="off"]`) and
  `prefers-reduced-motion`. MOTION_INTENSITY 3 means no parallax, no shared-element
  transitions, no scroll-jacking.

### Components

- `Modal` gained a `sheet` variant (bottom-docked, no centered margins, compact header).
  The centered variant is untouched.
- `Shell` renders `LedgerSkeleton` while the state loads and the existing LoadError
  panel with Try again on failure.

## Platform notes (iOS vs Android)

One unified-brand PWA; differences are behavioural, not visual forks:

- **Safe areas** apply to both (iPhone notch/home indicator, Android gesture bar).
- **Tap highlight** is removed on the tab bar for iOS Safari; Android gets the same
  scale press state (a Material-style ripple was rejected as off-brand for the forge
  look).
- **Back**: browser/OS back is never overridden; the More sheet uses the native dialog
  cancel path, so Android back closes it.
- **Inputs**: 16px on coarse pointers (already in place) prevents iOS focus zoom.
- **PWA**: `standalone`, maskable 512 icon, theme color `#0b0a09`, `black-translucent`
  status bar. HIG web/PWA audit: manifest, theme-color and apple-touch icon all pass;
  system font stack in use; no custom fonts to license.

## Skills applied

mobile-design-review (baseline + after scores, grep tells, Trunk Test walkthroughs),
mobile-redesign-app protocol (tokens, states, motion, then screens, then navigation;
risk-governed, no API/event/type changes), mobile-taste (App Read, dials, tell bans,
copy rules), mobile-design-system (SAFE/RISK token proposal below), mobile-ios-design +
mobile-android-design + mobile-app-design-standards + mobile-app-ui-design (target
sizes, platform conventions, state cycles), hig-compliance-auditor with its
web-pwa-adaptation and hig-foundations references (HIG final check), unslop + the
web-design-guidelines accessibility rules (semantic elements, focus, contrast, dialog
pattern) as the closing recheck.

### Design-system proposal (SAFE/RISK, mobile-design-system)

**SAFE choices (taken):** system body font, conventional tab-bar navigation, restrained
warm neutral ramp, platform-conventional radii, native `<dialog>` behaviour.

**RISKS (deliberate departures):**

1. **RISK: dark-only theme.** gain: one coherent "night forge" identity, OLED battery;
   cost: users who want light mode cannot have it. Accepted: the brand voice depends on
   it and the audience is one person.
2. **RISK: 4-tab + More instead of exposing all nine screens.** gain: native-feeling
   thumb-reach nav, no truncation at 360px; cost: two taps to Research or Analytics.
   Accepted: the daily loop never touches those screens.
3. **RISK: serif display headings in a utility app.** gain: a distinct, non-template
   voice; cost: serif at display sizes only, never body. Accepted with that guard.

## What was rejected, and why

- **Material-style ripple on buttons** (Android skill): fights the flat ember aesthetic;
  scale press state chosen for both platforms.
- **Five tabs including Analytics**: analytics is a check-in screen, not a daily habit;
  it lives in More.
- **Hiding the "Welcome back, {name}" heading**: mobile-taste flags greeting headers,
  but here the ledger is personal by design and the e2e suite pins it. Kept.
- **Bottom-sheet filters or a collapsed proposal form on Quests**: would change flow
  semantics for a page the King uses deliberately; the page already stacks cleanly on
  phones.
- **Light mode**: see RISK 1.
- **View Transitions API for page changes**: the CSS fade achieves the same feel without
  cross-document complexity in a PWA with a service worker.

## Verification record

- Typecheck clean; 62/62 Vitest pass; 6/6 Playwright specs pass locally (selectors
  updated only in the hardening spec's tab-bar locator; no coverage removed); production
  build clean.
- Walkthroughs: all nine app screens at 390px and 360px, overflow 0 everywhere, zero
  sub-44px targets, More sheet open/navigate/Escape verified, desktop 1440px verified.
- NOT verified on real hardware: standalone-PWA notch/home-indicator rendering (no
  physical device or emulator reachable from this PC), Dynamic Type at 200%, keyboard-open
  behaviour, scroll performance on low-end phones. These need a phone pass by the King.

## Second pass: per-screen recomposition (commit 182298f)

After the shell-and-tokens first pass, every screen was re-walked at 390px and 360px
against the rebuilt production bundle. Two remaining problems were found and fixed:

1. **Research: four stat panels stacked single-column at 360px.** Plain English: the four
   small "Sessions logged / Minutes of thought / Investigations concluded / Knowledge
   level" counters each took a full row, so the top of the screen was all cards and the
   actual investigation form sat below the fold. Fix: the stat grid is now
   `grid-cols-2` at phone widths, `xl:grid-cols-4` on wide desktop, with `gap-3`. Each
   counter stays fully readable at 360px (two per row, ~166px each).
2. **Coach: quick-prompt chips truncated in a horizontal scroll strip.** Plain English:
   the suggested questions ("How am I doing on my progress?" etc.) sat in a single
   horizontal line; at 360px each chip was clipped mid-word and the user had to scroll
   sideways, which is a mobile anti-pattern for primary actions. Fix: chips wrap
   (`flex-wrap`) at phone widths; the horizontal scroll strip remains at `sm:` and up.

Screens re-checked and left unchanged, with reasons: Overview (standing ring, omen,
glance cards and proposal cards all compose well at 360), Quests (single column, 44px
action rows), Attributes (single list), Activity (form fields full-width, capped copy
fits), Analytics (stat panels stack intentionally; charts keep minimum legible height),
Achievements (long ledger list, but rows are dense by design and all targets pass),
Settings (long form with full-width fields; delete panel visually segregated).

Verification for this pass: typecheck clean, 62/62 Vitest, 6/6 Playwright local, build
clean; DOM checks at 360px confirm the research grid resolves to 2 columns and the Coach
chip strip has `flex-wrap` with scrollWidth equal to clientWidth (zero overflow); 390px
screenshots unchanged and still passing the overflow spec. Live checks after deploy:
6/6 Playwright with the 76.76.21.21 host override and 70/70 API smoke.

## Third pass: the candlelit counting-house (full art direction)

The King asked for a deeper pass: better colours, less AI-looking, easier menus. The
first redesign fixed structure; this one fixes the soul of the surface.

### What still read as AI before this pass

- A near-black app lit by two big orange radial glows, gradient-filled cards, a glowing
  primary button and a pulsing CTA: the generic "dark app with ember glow" template.
- A single orange used for everything: brand, buttons, XP, eyebrows, badges, focus rings,
  so nothing had its own meaning.
- Navigation was a flat list of nine labels with no grouping and no explanation of what
  lives where.

### The new palette: walnut, parchment, brass, fire

| Token | Value | Role |
| --- | --- | --- |
| night | #120e09 | Deep warm walnut, the room's darkness (not pure black) |
| panel / panel2 | #1c1610 / #241c14 | Flat card surfaces, elevation by tint step, never by gradient |
| line | #372a1b | Warm hairline rules |
| ink | #f1e6cf | Parchment text |
| muted / faint | #b2a184 / #8c7c62 | Secondary and annotation text |
| brass | #c8a55e (text #e0c58c) | Structure: eyebrows, active nav, primary buttons, rules, focus rings |
| ember | #d97b32 | Fire only: XP amounts, bars, streaks, the forge |
| ok / danger | #85ad72 / #d36855 | Sage and brick, harmonised to the warm base |

Rules: flat surfaces with a 1px inset top highlight; hairlines instead of shadows;
one barely-visible candle vignette from above replaces the two coloured glows; the
primary button is solid brass with near-black ink (no gradient, no glow); chips became
small uppercase "stamps" with squared corners; the heatmap ramp is muted brass instead
of neon orange; every remaining raw hex in screens and charts moved to tokens.

### Navigation: grouped everywhere, same order on every surface

Nine destinations now sit in four fixed groups, identical on desktop sidebar and the
phone More sheet: **Daily** (Overview, Quests, AI Coach), **Growth** (Attributes,
Research), **Record** (Activity Log, Achievements, Analytics), **Account** (Settings).
Every sheet row carries a one-line hint ("Ask, sit, conclude", "Rules, data, deletion"),
so a new user can predict what a screen does before tapping. The phone tab bar gains a
brass top-rule on the active tab. Every page header now has a brass eyebrow with a short
rule and a hairline under the title block, so you always know where you are.

### Bespoke details

Ledger-style rotated-square markers (gold diamonds) on the landing list; a brass top
edge on the Romans quote card and the More sheet; attribute-coloured spine rules down
the left of every quest card (amber Confidence, brick Strength, slate Skill, heather
Knowledge, sage Character); inset "plate" style for data groups and empty states;
harmonised attribute, omen-tier and chart colours; themeColor matches the walnut base.

### Score after this pass

| Category | Second pass | Third pass |
| --- | --- | --- |
| First impression | B+ | A- (own identity, no template glow) |
| Navigation | B+ | A- (grouped, described, identical everywhere) |
| Color and contrast | A- | A (tonal system with meaning per hue) |
| Touch, motion, a11y | A- | A- (unchanged, all pins still pass) |

**Design Score: A.** The gap to a sure A+ is real-device verification (standalone PWA,
Dynamic Type, keyboard), unchanged from the last pass.

### Verification for this pass

Typecheck clean; 62/62 Vitest; build clean; 6/6 Playwright local; full walkthrough of
all nine screens at 390px and 360px: overflowX=0 everywhere, zero console errors;
More sheet, quests, landing and overview re-inspected visually at both widths.
