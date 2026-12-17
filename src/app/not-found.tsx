import Link from "next/link";

export default function NotFound() {
  return (
    <div className="flex min-h-screen items-center justify-center px-5">
      <div className="panel w-full max-w-md p-6 text-center">
        <p className="eyebrow mb-1">404</p>
        <h1 className="display text-2xl text-ink">That page is not on the path</h1>
        <p className="mt-3 text-sm leading-relaxed text-muted">
          The address may be mistyped, or the page has moved. Head back to the overview and keep your ledger in view.
        </p>
        <div className="mt-5 flex flex-wrap justify-center gap-2">
          <Link href="/overview" className="btn btn-primary">
            Go to overview
          </Link>
          <Link href="/" className="btn">
            Home
          </Link>
        </div>
      </div>
    </div>
  );
}
