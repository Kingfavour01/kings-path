"use client";

import Link from "next/link";
import { useEffect } from "react";

export default function AppError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error("Page error", error);
  }, [error]);

  return (
    <div className="flex min-h-screen items-center justify-center px-5">
      <div className="panel w-full max-w-md p-6 text-center" role="alert">
        <p className="eyebrow mb-1 text-danger">Something went wrong</p>
        <h1 className="display text-2xl text-ink">This page hit a snag</h1>
        <p className="mt-3 text-sm leading-relaxed text-muted">
          Your saved progress is untouched. Try the page again, or return to the overview.
        </p>
        <div className="mt-5 flex flex-wrap justify-center gap-2">
          <button type="button" className="btn btn-primary" onClick={reset}>
            Try again
          </button>
          <Link href="/overview" className="btn">
            Go to overview
          </Link>
        </div>
      </div>
    </div>
  );
}
