// ─── Input validation & sanitization helpers ────────────────────────
// Small, dependency-free validators used by API routes. Supabase
// parameterizes queries (no SQL injection through .eq() etc.), so the
// goals here are: reject malformed input early with a clean 400 instead
// of a 500, cap sizes so user input can't inflate AI/API bills, and
// neutralize output-format injection (CSV formulas).

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i

/** True for a canonical 36-char UUID (any RFC version). */
export function isUuid(value: unknown): value is string {
  return typeof value === 'string' && UUID_RE.test(value)
}

/** True for a string that is non-empty after trimming and within maxLength. */
export function isNonEmptyString(
  value: unknown,
  maxLength: number
): value is string {
  return (
    typeof value === 'string' &&
    value.trim().length > 0 &&
    value.length <= maxLength
  )
}

/** True for an optional field: absent/null, or a valid bounded string. */
export function isOptionalString(value: unknown, maxLength: number): boolean {
  return value == null || (typeof value === 'string' && value.length <= maxLength)
}

/** True for a YYYY-MM-DD string that parses to a real calendar date. */
export function isIsoDateString(value: unknown): value is string {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const parsed = new Date(`${value}T00:00:00Z`)
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().startsWith(value)
}

/** True if the runtime accepts the value as an IANA time zone name. */
export function isValidTimeZone(value: unknown): value is string {
  if (typeof value !== 'string' || value.length === 0 || value.length > 64) {
    return false
  }
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: value })
    return true
  } catch {
    return false
  }
}

/**
 * Escape a value for a CSV cell: quote-escape, and neutralize spreadsheet
 * formula injection (OWASP: cells starting with = + - @ or tab/CR execute
 * as formulas when the CSV is opened in Excel/Sheets) by prefixing a '.
 */
export function sanitizeCsvCell(value: unknown): string {
  let cell = String(value ?? '')
  if (/^[=+\-@\t\r]/.test(cell)) {
    cell = `'${cell}`
  }
  return `"${cell.replace(/"/g, '""')}"`
}

/**
 * Validate a client-supplied base64 image payload before forwarding it to
 * a paid vision API. Caps decoded size and requires an image MIME type.
 */
export function isValidBase64Image(
  value: unknown,
  maxBytes: number = 8 * 1024 * 1024
): value is { base64: string; mimeType: string } {
  if (typeof value !== 'object' || value === null) return false
  const { base64, mimeType } = value as { base64?: unknown; mimeType?: unknown }
  if (typeof base64 !== 'string' || typeof mimeType !== 'string') return false
  if (!/^image\/(png|jpe?g|webp|gif)$/.test(mimeType)) return false
  // 4 base64 chars encode 3 bytes; reject before decoding anything.
  if (base64.length === 0 || base64.length > Math.ceil((maxBytes * 4) / 3)) {
    return false
  }
  return /^[A-Za-z0-9+/]+={0,2}$/.test(base64)
}
