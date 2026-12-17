"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { useApp } from "./app-context";
import { Modal, Spinner } from "./ui";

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

function LedgerSkeleton() {
  return (
    <div className="mx-auto w-full max-w-6xl space-y-4 px-4 pt-8 sm:px-6 lg:px-10" aria-hidden="true">
      <div className="skeleton h-8 w-56" />
      <div className="skeleton h-4 w-72" />
      <div className="skeleton h-40 w-full" />
      <div className="skeleton h-24 w-full" />
      <div className="skeleton h-24 w-full" />
      <span className="sr-only">Opening your ledger</span>
    </div>
  );
}

// Navigation is grouped the same way everywhere: the daily loop, the ways to
// grow, the record of what happened, and the account itself.
const NAV = [
  { href: "/overview", label: "Overview", group: "Daily", hint: "Your standing today", icon: "M4 13h6V4H4v9Zm10 7h6v-9h-6v9ZM4 20h6v-4H4v4Zm10-11h6V4h-6v5Z" },
  { href: "/quests", label: "Quests", group: "Daily", hint: "Accept, work, get verified", icon: "M6 3h12v2h2v16l-4-2-4 2-4-2-4 2V5h2V3Zm2 2v2h8V5H8Zm0 5h8v2H8v-2Zm0 4h5v2H8v-2Z" },
  { href: "/coach", label: "AI Coach", group: "Daily", hint: "Honest review, no flattery", icon: "M4 4h16v12h-7l-5 4v-4H4V4Zm4 4v2h8V8H8Zm0 4v2h5v-2H8Z" },
  { href: "/attributes", label: "Attributes", group: "Growth", hint: "Five fronts, one level each", icon: "M12 3 4 20h3l5-11 5 11h3L12 3Zm-2.2 12h4.4L12 10.5 9.8 15Z" },
  { href: "/research", label: "Research", group: "Growth", hint: "Ask, sit, conclude", icon: "M10 3a7 7 0 1 0 4.2 12.6l4.6 4.6 1.4-1.4-4.6-4.6A7 7 0 0 0 10 3Zm0 2a5 5 0 1 1 0 10 5 5 0 0 1 0-10Z" },
  { href: "/activity", label: "Activity Log", group: "Record", hint: "Everything you logged", icon: "M4 5h16v2H4V5Zm0 6h16v2H4v-2Zm0 6h10v2H4v-2Z" },
  { href: "/achievements", label: "Achievements", group: "Record", hint: "73 marks to earn", icon: "M12 2 9 7H4l3 5-2 6 7-4 7 4-2-6 3-5h-5l-3-5Z" },
  { href: "/analytics", label: "Analytics", group: "Record", hint: "Charts from your ledger", icon: "M4 19h16v2H4v-2Zm1-8h3v6H5v-6Zm5-5h3v11h-3V6Zm5 3h3v8h-3v-8Z" },
  { href: "/settings", label: "Settings", group: "Account", hint: "Rules, data, deletion", icon: "M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8Zm8.4 4 1.6 1.3-1.6 2.7-2-.7a6.6 6.6 0 0 1-1.6.9l-.4 2.1h-3.2l-.4-2.1a6.6 6.6 0 0 1-1.6-.9l-2 .7-1.6-2.7L5.6 12l-1.6-1.3 1.6-2.7 2 .7c.5-.4 1-.7 1.6-.9l.4-2.1h3.2l.4 2.1c.6.2 1.1.5 1.6.9l2-.7 1.6 2.7L18.4 12Z" },
] as const;

const GROUP_ORDER = ["Daily", "Growth", "Record", "Account"] as const;

// Phone tab bar: the three destinations of the daily loop, plus More for the rest.
const TABS = [NAV[0], NAV[1], NAV[2]];
const MORE = NAV.filter((n) => n.href !== "/overview" && n.href !== "/quests" && n.href !== "/coach");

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
  const [moreOpen, setMoreOpen] = useState(false);

  if (loading) {
    return <LedgerSkeleton />;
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
  const activeCount = view.quests.filter((q) => q.status === "active").length;
  const moreActive = MORE.some((n) => pathname === n.href);

  return (
    <div className="flex min-h-screen">
      <a href="#main" className="skip-link">
        Skip to main content
      </a>
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 flex-col border-r border-line bg-black/35 px-4 py-5 backdrop-blur-xl lg:flex">
        <Link href="/overview" className="block px-2">
          <p className="eyebrow text-brass">The King&apos;s</p>
          <p className="display text-3xl leading-none text-ink">Path</p>
          <p className="mt-2 text-xs italic leading-snug text-faint">&ldquo;Be transformed by the renewing of your mind.&rdquo; Romans 12:2</p>
        </Link>
        <nav className="mt-7 flex flex-1 flex-col gap-1" aria-label="Main">
          {GROUP_ORDER.map((group) => (
            <div key={group}>
              <p className="nav-heading">{group}</p>
              <div className="flex flex-col gap-1">
              {NAV.filter((n) => n.group === group).map((n) => {
                const active = pathname === n.href;
                return (
                  <Link key={n.href} href={n.href} className={`nav-link ${active ? "nav-link-active" : ""}`} aria-current={active ? "page" : undefined}>
                    <Icon d={n.icon} />
                    {n.label}
                    {n.href === "/achievements" && <span className="ml-auto text-xs text-faint">{view.achievements.filter((a) => a.unlocked).length}</span>}
                    {n.href === "/quests" && activeCount > 0 && (
                      <span className="ml-auto rounded-full bg-ember/20 px-2 py-0.5 text-xs font-semibold text-ember">{activeCount}</span>
                    )}
                  </Link>
                );
              })}
              </div>
            </div>
          ))}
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
        <header className="safe-top sticky top-0 z-20 border-b border-line bg-night/85 backdrop-blur-xl lg:hidden">
          <div className="flex items-center justify-between px-4 pb-1 pt-2">
            <Link href="/overview" className="flex min-h-[44px] items-center">
              <span className="display text-xl text-ink">
                The King&apos;s <span className="text-ember">Path</span>
              </span>
            </Link>
            <div className="flex items-center gap-2">
              <span className="chip chip-ember">Lv {view.level.level}</span>
              <span className="text-xs text-muted">{view.totalXp.toLocaleString()} XP</span>
            </div>
          </div>
        </header>
        <main
          id="main"
          tabIndex={-1}
          className="page-in main-pad mx-auto w-full max-w-6xl px-4 pt-5 focus:outline-none sm:px-6 lg:px-10 lg:py-10"
        >
          {children}
        </main>
        <footer className="border-t border-line px-6 pb-[calc(4.75rem+env(safe-area-inset-bottom,0px))] pt-4 text-center text-xs text-faint lg:pb-5 lg:px-10">
          <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1">
            <Link href="/privacy" className="hover:text-muted">Privacy</Link>
            <Link href="/terms" className="hover:text-muted">Terms</Link>
            <Link href="/ai-disclosure" className="hover:text-muted">AI disclosure</Link>
            <Link href="/support" className="hover:text-muted">Support</Link>
          </div>
        </footer>

        <nav className="tabbar lg:hidden" aria-label="Main mobile">
          {TABS.map((n) => {
            const active = pathname === n.href;
            return (
              <Link key={n.href} href={n.href} aria-current={active ? "page" : undefined}>
                <span className="relative">
                  <Icon d={n.icon} />
                  {n.href === "/quests" && activeCount > 0 && (
                    <span className="absolute -right-2.5 -top-1.5 rounded-full bg-ember px-1.5 text-xs font-bold leading-4 text-night">{activeCount}</span>
                  )}
                </span>
                <span className="max-w-full truncate">{n.label}</span>
              </Link>
            );
          })}
          <button
            type="button"
            className={moreActive ? "text-ember" : ""}
            aria-haspopup="dialog"
            onClick={() => setMoreOpen(true)}
          >
            <Icon d="M4 6h16v2H4V6Zm0 5h16v2H4v-2Zm0 5h16v2H4v-2Z" />
            <span className="max-w-full truncate">More</span>
          </button>
        </nav>

        <Modal open={moreOpen} onClose={() => setMoreOpen(false)} title="More" sheet>
          <nav className="flex flex-col pb-2" aria-label="More screens">
            {GROUP_ORDER.filter((g) => g !== "Daily").map((group) => (
              <div key={group}>
                <p className="nav-heading">{group}</p>
                <div className="flex flex-col gap-1">
                  {MORE.filter((n) => n.group === group).map((n) => {
                    const active = pathname === n.href;
                    return (
                      <Link key={n.href} href={n.href} className={`nav-link items-start ${active ? "nav-link-active" : ""}`} aria-current={active ? "page" : undefined} onClick={() => setMoreOpen(false)}>
                        <span className="mt-0.5 shrink-0">
                          <Icon d={n.icon} />
                        </span>
                        <span className="min-w-0">
                          <span className="block">{n.label}</span>
                          <span className="block text-xs text-faint">{n.hint}</span>
                        </span>
                      </Link>
                    );
                  })}
                </div>
              </div>
            ))}
            <button type="button" onClick={() => void logout()} className="btn btn-danger mt-4 w-full">
              Sign out
            </button>
          </nav>
        </Modal>
      </div>
    </div>
  );
}
