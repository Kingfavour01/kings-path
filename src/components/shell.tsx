"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useApp } from "./app-context";
import { Spinner } from "./ui";

function LoadError({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <div className="flex min-h-screen items-center justify-center px-5">
      <div className="panel w-full max-w-md p-6 text-center" role="alert">
        <p className="eyebrow mb-1 text-danger">Connection problem</p>
        <h1 className="display text-2xl text-ink">Could not open your ledger</h1>
        <p className="mt-3 text-sm leading-relaxed text-muted">{message}</p>
        <button type="button" className="btn btn-primary mt-5 w-full sm:w-auto" onClick={onRetry}>
          Try again
        </button>
      </div>
    </div>
  );
}

const NAV = [
  { href: "/overview", label: "Overview", icon: "M4 13h6V4H4v9Zm10 7h6v-9h-6v9ZM4 20h6v-4H4v4Zm10-11h6V4h-6v5Z" },
  { href: "/attributes", label: "Attributes", icon: "M12 3 4 20h3l5-11 5 11h3L12 3Zm-2.2 12h4.4L12 10.5 9.8 15Z" },
  { href: "/quests", label: "Quests", icon: "M6 3h12v2h2v16l-4-2-4 2-4-2-4 2V5h2V3Zm2 2v2h8V5H8Zm0 5h8v2H8v-2Zm0 4h5v2H8v-2Z" },
  { href: "/research", label: "Research", icon: "M10 3a7 7 0 1 0 4.2 12.6l4.6 4.6 1.4-1.4-4.6-4.6A7 7 0 0 0 10 3Zm0 2a5 5 0 1 1 0 10 5 5 0 0 1 0-10Z" },
  { href: "/achievements", label: "Achievements", icon: "M12 2 9 7H4l3 5-2 6 7-4 7 4-2-6 3-5h-5l-3-5Z" },
  { href: "/activity", label: "Activity Log", icon: "M4 5h16v2H4V5Zm0 6h16v2H4v-2Zm0 6h10v2H4v-2Z" },
  { href: "/analytics", label: "Analytics", icon: "M4 19h16v2H4v-2Zm1-8h3v6H5v-6Zm5-5h3v11h-3V6Zm5 3h3v8h-3v-8Z" },
  { href: "/coach", label: "AI Coach", icon: "M4 4h16v12h-7l-5 4v-4H4V4Zm4 4v2h8V8H8Zm0 4v2h5v-2H8Z" },
  { href: "/settings", label: "Settings", icon: "M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8Zm8.4 4 1.6 1.3-1.6 2.7-2-.7a6.6 6.6 0 0 1-1.6.9l-.4 2.1h-3.2l-.4-2.1a6.6 6.6 0 0 1-1.6-.9l-2 .7-1.6-2.7L5.6 12l-1.6-1.3 1.6-2.7 2 .7c.5-.4 1-.7 1.6-.9l.4-2.1h3.2l.4 2.1c.6.2 1.1.5 1.6.9l2-.7 1.6 2.7L18.4 12Z" },
];

function Icon({ d }: { d: string }) {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" className="shrink-0">
      <path d={d} />
    </svg>
  );
}

export function Shell({ children }: { children: React.ReactNode }) {
  const { view, loading, loadError, refresh, logout } = useApp();
  const pathname = usePathname();

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <Spinner label="Opening your ledger" />
      </div>
    );
  }

  if (loadError && !view) {
    return <LoadError message={loadError} onRetry={() => void refresh()} />;
  }

  if (!view) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <Spinner label="Opening your ledger" />
      </div>
    );
  }

  const name = view.profile.displayName || "King";
  const title = view.profile.equippedTitle;

  return (
    <div className="flex min-h-screen">
      <a href="#main" className="skip-link">
        Skip to main content
      </a>
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 flex-col border-r border-line bg-black/35 px-4 py-5 backdrop-blur-xl lg:flex">
        <Link href="/overview" className="block px-2">
          <p className="eyebrow text-ember">The King&apos;s</p>
          <p className="display text-3xl leading-none text-ink">Path</p>
          <p className="mt-2 text-xs italic leading-snug text-faint">&ldquo;Be transformed by the renewing of your mind.&rdquo; Romans 12:2</p>
        </Link>
        <nav className="mt-7 flex flex-1 flex-col gap-1" aria-label="Main">
          {NAV.map((n) => {
            const active = pathname === n.href;
            return (
              <Link key={n.href} href={n.href} className={`nav-link ${active ? "nav-link-active" : ""}`} aria-current={active ? "page" : undefined}>
                <Icon d={n.icon} />
                {n.label}
                {n.href === "/achievements" && <span className="ml-auto text-xs text-faint">{view.achievements.filter((a) => a.unlocked).length}</span>}
                {n.href === "/quests" && view.quests.filter((q) => q.status === "active").length > 0 && (
                  <span className="ml-auto rounded-full bg-ember/20 px-2 py-0.5 text-xs font-semibold text-ember">{view.quests.filter((q) => q.status === "active").length}</span>
                )}
              </Link>
            );
          })}
        </nav>
        <div className="panel-quiet mt-4 p-3">
          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold text-ink">{name}</p>
              <p className="truncate text-xs text-muted">{title ? title : `Level ${view.level.level} Pilgrim`}</p>
            </div>
            <span className="chip chip-ember shrink-0">Lv {view.level.level}</span>
          </div>
          <div className="mt-2 flex items-center justify-between text-xs text-faint">
            <span>{view.totalXp.toLocaleString()} XP</span>
            <span>{view.profile.timezone}</span>
          </div>
          <button type="button" onClick={() => void logout()} className="btn btn-ghost btn-sm mt-2 w-full justify-start px-1">
            Sign out
          </button>
        </div>
      </aside>

      <div className="min-w-0 flex-1 lg:pl-64">
        <header className="sticky top-0 z-20 border-b border-line bg-night/85 backdrop-blur-xl lg:hidden">
          <div className="flex items-center justify-between px-4 pt-3">
            <Link href="/overview" className="display text-xl text-ink">
              The King&apos;s <span className="text-ember">Path</span>
            </Link>
            <div className="flex items-center gap-2">
              <span className="chip chip-ember">Lv {view.level.level}</span>
              <span className="text-xs text-muted">{view.totalXp.toLocaleString()} XP</span>
            </div>
          </div>
          <nav className="no-scrollbar mt-2 flex gap-1 overflow-x-auto px-3 pb-2" aria-label="Main mobile">
            {NAV.map((n) => {
              const active = pathname === n.href;
              return (
                <Link key={n.href} href={n.href} className={`nav-link !py-1.5 !px-3 text-xs ${active ? "nav-link-active" : ""}`} aria-current={active ? "page" : undefined}>
                  {n.label}
                </Link>
              );
            })}
          </nav>
        </header>
        <main id="main" tabIndex={-1} className="mx-auto w-full max-w-6xl px-4 pb-16 pt-6 focus:outline-none sm:px-6 lg:px-10 lg:py-10">
          {children}
        </main>
        <footer className="border-t border-line px-6 py-5 text-center text-xs text-faint lg:px-10">
          <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1">
            <Link href="/privacy" className="hover:text-muted">Privacy</Link>
            <Link href="/terms" className="hover:text-muted">Terms</Link>
            <Link href="/ai-disclosure" className="hover:text-muted">AI disclosure</Link>
            <Link href="/support" className="hover:text-muted">Support</Link>
            <button type="button" onClick={() => void logout()} className="hover:text-muted lg:hidden">Sign out</button>
          </div>
        </footer>
      </div>
    </div>
  );
}
