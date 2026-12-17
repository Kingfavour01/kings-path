import Link from "next/link";

export default function OfflinePage() {
  return (
    <div className="flex min-h-screen items-center justify-center px-5 text-center">
      <div className="panel max-w-md p-8">
        <p className="eyebrow mb-2">No connection</p>
        <h1 className="display text-3xl text-ink">The path is offline for now</h1>
        <p className="mt-3 text-sm leading-relaxed text-muted">Your ledger lives on the server, so nothing can be read or sealed without a connection. Reconnect and try again; nothing was lost.</p>
        <Link href="/overview" className="btn btn-primary mt-6">
          Try again
        </Link>
      </div>
    </div>
  );
}
