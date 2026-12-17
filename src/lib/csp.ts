const isDev = process.env.NODE_ENV !== "production";

/**
 * Content-Security-Policy for one page request. Production scripts must carry a
 * fresh per-request nonce (Next.js reads it from this header and adds it to its
 * own scripts), so an injected inline script is refused. Styles keep
 * 'unsafe-inline' because the UI sets inline style attributes such as progress
 * bar widths and attribute colours.
 */
export function buildCsp(nonce: string, dev: boolean = isDev): string {
  return [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${dev ? " 'unsafe-eval'" : ""}`,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob:",
    "font-src 'self' data:",
    `connect-src 'self'${dev ? " ws: wss:" : ""}`,
    "worker-src 'self' blob:",
    "manifest-src 'self'",
    "media-src 'self'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
    ...(dev ? [] : ["upgrade-insecure-requests"]),
  ].join("; ");
}
