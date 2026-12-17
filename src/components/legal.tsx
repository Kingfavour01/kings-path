import Link from "next/link";

export function LegalShell({ title, updated, children }: { title: string; updated?: string; children: React.ReactNode }) {
  return (
    <div className="min-h-screen">
      <header className="border-b border-line bg-black/30">
        <div className="mx-auto flex max-w-3xl items-center justify-between px-5 py-5 sm:px-8">
          <Link href="/" className="display text-xl text-ink">
            The King&apos;s <span className="text-ember">Path</span>
          </Link>
          <Link href="/" className="text-xs text-muted hover:text-ink">
            Back to home
          </Link>
        </div>
      </header>
      <main className="mx-auto max-w-3xl px-5 py-10 sm:px-8">
        <h1 className="display text-4xl text-ink">{title}</h1>
        {updated && <p className="mt-2 text-xs text-faint">Last updated: {updated}</p>}
        <div className="legal mt-7 space-y-5 text-sm leading-relaxed text-muted">{children}</div>
      </main>
      <footer className="border-t border-line px-5 py-6 text-center text-xs text-faint">
        <div className="flex flex-wrap justify-center gap-x-5 gap-y-1">
          <Link href="/privacy" className="hover:text-muted">Privacy</Link>
          <Link href="/terms" className="hover:text-muted">Terms</Link>
          <Link href="/ai-disclosure" className="hover:text-muted">AI disclosure</Link>
          <Link href="/support" className="hover:text-muted">Support</Link>
          <Link href="/delete-account" className="hover:text-muted">Delete account</Link>
        </div>
      </footer>
    </div>
  );
}

export function LegalH2({ children }: { children: React.ReactNode }) {
  return <h2 className="display !mt-8 text-2xl text-ink">{children}</h2>;
}

export function LegalList({ items }: { items: string[] }) {
  return (
    <ul className="list-disc space-y-1.5 pl-5">
      {items.map((i) => (
        <li key={i}>{i}</li>
      ))}
    </ul>
  );
}
