/**
 * Sanitize a user-supplied value before it is interpolated into a PostgREST
 * filter STRING (e.g. `.or('col.ilike.%value%')` or `.or('col.eq.value')`).
 *
 * PostgREST parses these strings: a comma starts a new condition and
 * parentheses group them, so raw user input can inject extra filter logic
 * (information disclosure / matching unintended rows). Stripping the reserved
 * characters neutralizes that without changing legitimate searches.
 *
 * Prefer builder methods (`.eq()`, `.ilike()`, `.in()`) where possible — they
 * parameterize values and need no sanitization. Use this only where a raw
 * `.or()` / `.filter()` string is unavoidable.
 */
export function sanitizeFilterValue(value: string): string {
  return (value ?? '')
    .replace(/[,()"\\*]/g, ' ') // PostgREST reserved chars + wildcard/escape
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 100)
}
