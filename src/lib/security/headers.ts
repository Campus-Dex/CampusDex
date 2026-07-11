// ─── OWASP-recommended security response headers ────────────────────
// Applied to every response by middleware.ts. Deliberately conservative:
// no Content-Security-Policy yet, because a strict CSP needs an audit of
// Next.js inline scripts, three.js blob workers, ImageKit images and
// Supabase websockets first (tracked in SECURITY.md as future hardening).

export const SECURITY_HEADERS: Record<string, string> = {
  // Stop browsers MIME-sniffing responses into executable types.
  'X-Content-Type-Options': 'nosniff',
  // Clickjacking protection. SAMEORIGIN (not DENY) so any future
  // same-origin embedding (e.g. print/preview frames) keeps working.
  'X-Frame-Options': 'SAMEORIGIN',
  // Send full referrer only to our own origin.
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  // camera=(self) is required by the QR check-in scanner.
  'Permissions-Policy': 'camera=(self), microphone=(), geolocation=()',
  // Browsers ignore HSTS over plain http, so this is safe in local dev.
  'Strict-Transport-Security': 'max-age=63072000; includeSubDomains',
}

/** Mutates the given Headers in place with the standard security set. */
export function applySecurityHeaders(headers: Headers): void {
  for (const [name, value] of Object.entries(SECURITY_HEADERS)) {
    headers.set(name, value)
  }
}
