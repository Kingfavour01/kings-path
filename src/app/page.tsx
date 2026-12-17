import Link from "next/link";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { SESSION_COOKIE, verifySessionToken } from "@/lib/auth";

const ATTRS = [
  { code: "CONF", name: "Confidence", line: "Act before the fear finishes talking." },
  { code: "STR", name: "Strength", line: "The body trained as a duty, never as punishment." },
  { code: "SKL", name: "Skill", line: "Deliberate practice that leaves something real." },
  { code: "KNO", name: "Knowledge", line: "Reading and research that renew the mind." },
  { code: "CHA", name: "Character", line: "Keeping your word and loving people well." },
];

export default async function LandingPage() {
  const jar = await cookies();
  if (verifySessionToken(jar.get(SESSION_COOKIE)?.value)) redirect("/overview");

  return (
    <div className="relative overflow-hidden">
      <header className="mx-auto flex max-w-6xl items-center justify-between px-5 py-6 sm:px-8">
        <div>
          <p className="eyebrow text-ember">The King&apos;s</p>
          <p className="display text-2xl leading-none text-ink">Path</p>
        </div>
        <nav className="flex items-center gap-2">
          <Link href="/login" className="btn btn-ghost">
            Sign in
          </Link>
          <Link href="/register" className="btn btn-primary">
            Begin the path
          </Link>
        </nav>
      </header>

      <main>
        <section className="mx-auto grid max-w-6xl items-center gap-10 px-5 pb-16 pt-8 sm:px-8 lg:grid-cols-[1.15fr_0.85fr] lg:pt-16">
          <div className="rise">
            <p className="eyebrow mb-4">Iron mind · honest ledger · five attributes</p>
            <h1 className="display text-5xl font-semibold leading-[1.04] text-ink sm:text-6xl lg:text-7xl">
              The mind is renewed
              <br />
              one <span className="text-ember">honest mark</span> at a time.
            </h1>
            <p className="mt-6 max-w-xl text-base leading-relaxed text-muted sm:text-lg">
              The King&apos;s Path turns discipline into a visible record. Accept specific quests, log real effort, let the Coach verify it, and watch five attributes climb. No fake streaks. No inflated XP. No reward for hurting yourself.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link href="/register" className="btn btn-primary !px-6 !py-3 text-base">
                Create your account
              </Link>
              <Link href="/login" className="btn !px-6 !py-3 text-base">
                I already walk the path
              </Link>
            </div>
            <p className="mt-5 text-xs text-faint">Free to use. No card required. Export your data or delete your account at any time.</p>
          </div>

          <aside className="panel ember-pulse relative p-7">
            <p className="eyebrow">Romans 12:2</p>
            <blockquote className="display mt-3 text-2xl leading-snug text-ink sm:text-3xl">
              &ldquo;Do not conform to the pattern of this world, but be transformed by the renewing of your mind.&rdquo;
            </blockquote>
            <div className="mt-6 space-y-3 border-t border-line pt-5 text-sm">
              {[
                ["Level 1", "Everyone starts at 0 XP. Nothing is gifted."],
                ["Coach-verified", "The server decides what effort is worth."],
                ["Append-only", "The ledger only grows; corrections are reversals."],
              ].map(([title, body]) => (
                <div key={title} className="flex gap-3">
                  <span className="mt-1 h-2 w-2 shrink-0 rounded-full bg-ember" />
                  <p className="text-muted">
                    <span className="font-semibold text-ink">{title}.</span> {body}
                  </p>
                </div>
              ))}
            </div>
          </aside>
        </section>

        <section className="border-y border-line bg-black/25 py-14">
          <div className="mx-auto max-w-6xl px-5 sm:px-8">
            <p className="eyebrow mb-2 text-center">Five fronts, one man</p>
            <h2 className="display text-center text-3xl text-ink sm:text-4xl">What the path trains</h2>
            <div className="mt-9 grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
              {ATTRS.map((a) => (
                <div key={a.code} className="panel p-5">
                  <p className="eyebrow text-ember">{a.code}</p>
                  <h3 className="display mt-1 text-2xl text-ink">{a.name}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-muted">{a.line}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        <section className="mx-auto max-w-6xl px-5 py-16 sm:px-8">
          <p className="eyebrow mb-2 text-center">How it works</p>
          <h2 className="display text-center text-3xl text-ink sm:text-4xl">Three honest steps</h2>
          <div className="mt-9 grid gap-4 md:grid-cols-3">
            <div className="panel p-6">
              <p className="display text-4xl text-ember">01</p>
              <h3 className="display mt-2 text-2xl text-ink">Choose a burden</h3>
              <p className="mt-2 text-sm leading-relaxed text-muted">Accept one of five starter quests, ask the Coach to draft quests, or write your own proposal. The Coach reviews every one. Daily and weekly quests return on their local schedule.</p>
            </div>
            <div className="panel p-6">
              <p className="display text-4xl text-ember">02</p>
              <h3 className="display mt-2 text-2xl text-ink">Do the work, log it honestly</h3>
              <p className="mt-2 text-sm leading-relaxed text-muted">Complete quests, log activities for Coach review, and run research sittings. XP is computed on the server from the difficulty, duration and sessions. The browser only previews it.</p>
            </div>
            <div className="panel p-6">
              <p className="display text-4xl text-ember">03</p>
              <h3 className="display mt-2 text-2xl text-ink">Watch the marks accumulate</h3>
              <p className="mt-2 text-sm leading-relaxed text-muted">Levels, attributes, streaks, 73 achievements, titles, a seasonal challenge and analytics built only from real ledger entries. Draw a daily omen for a rare special quest, once per local day.</p>
            </div>
          </div>
        </section>

        <section className="border-y border-line bg-black/25 py-14">
          <div className="mx-auto max-w-4xl px-5 text-center sm:px-8">
            <p className="eyebrow mb-2">What this app refuses to do</p>
            <h2 className="display text-3xl text-ink sm:text-4xl">Flattery is not the point</h2>
            <div className="mt-6 grid gap-3 text-left sm:grid-cols-2">
              {[
                "You cannot type XP in anywhere. Only the server writes to the ledger.",
                "Duplicate activity is refused. Extreme sessions are capped.",
                "Disordered eating, self-harm, sleep deprivation and pushing through injury earn zero XP.",
                "Rest, illness and setbacks are logged with zero XP and zero penalty.",
                "The Coach never invents activities, achievements or progress.",
                "Retried requests cannot award XP twice; daily and weekly quests reset only when your local day or week turns.",
              ].map((line) => (
                <p key={line} className="panel-quiet flex gap-3 p-4 text-sm leading-relaxed text-muted">
                  <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-gold" />
                  {line}
                </p>
              ))}
            </div>
          </div>
        </section>

        <section className="mx-auto max-w-3xl px-5 py-16 text-center sm:px-8">
          <h2 className="display text-4xl text-ink sm:text-5xl">Start at zero. Earn every mark.</h2>
          <p className="mx-auto mt-4 max-w-xl text-base leading-relaxed text-muted">The ledger is empty until you do the work. That is the promise, and it will not be broken to make you feel good.</p>
          <Link href="/register" className="btn btn-primary ember-pulse mt-7 !px-7 !py-3.5 text-base">
            Begin The King&apos;s Path
          </Link>
        </section>
      </main>

      <footer className="border-t border-line px-5 py-8 sm:px-8">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-3 text-xs text-faint sm:flex-row">
          <p>The King&apos;s Path · built for honest progression.</p>
          <nav className="flex flex-wrap justify-center gap-x-5 gap-y-1">
            <Link href="/privacy" className="hover:text-muted">Privacy</Link>
            <Link href="/terms" className="hover:text-muted">Terms</Link>
            <Link href="/ai-disclosure" className="hover:text-muted">AI disclosure</Link>
            <Link href="/support" className="hover:text-muted">Support</Link>
            <Link href="/delete-account" className="hover:text-muted">Delete account</Link>
          </nav>
        </div>
      </footer>
    </div>
  );
}
