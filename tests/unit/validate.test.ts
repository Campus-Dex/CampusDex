import { describe, it, expect } from 'vitest'
import {
  isUuid,
  isNonEmptyString,
  isOptionalString,
  isIsoDateString,
  isValidTimeZone,
  sanitizeCsvCell,
  isValidBase64Image,
} from '@/lib/security/validate'

describe('isUuid', () => {
  it('accepts canonical UUIDs', () => {
    expect(isUuid('123e4567-e89b-42d3-a456-426614174000')).toBe(true)
    expect(isUuid('123E4567-E89B-42D3-A456-426614174000')).toBe(true)
  })

  it('rejects non-UUID input', () => {
    expect(isUuid('not-a-uuid')).toBe(false)
    expect(isUuid('')).toBe(false)
    expect(isUuid(null)).toBe(false)
    expect(isUuid(undefined)).toBe(false)
    expect(isUuid(42)).toBe(false)
    // SQL-injection-shaped strings must never pass
    expect(isUuid("1' OR '1'='1")).toBe(false)
    // missing hyphens
    expect(isUuid('123e4567e89b42d3a456426614174000')).toBe(false)
  })
})

describe('isNonEmptyString', () => {
  it('accepts non-empty strings within the length cap', () => {
    expect(isNonEmptyString('hello', 10)).toBe(true)
  })

  it('rejects empty, whitespace-only, too-long and non-string input', () => {
    expect(isNonEmptyString('', 10)).toBe(false)
    expect(isNonEmptyString('   ', 10)).toBe(false)
    expect(isNonEmptyString('x'.repeat(11), 10)).toBe(false)
    expect(isNonEmptyString(123, 10)).toBe(false)
    expect(isNonEmptyString(null, 10)).toBe(false)
    expect(isNonEmptyString(['a'], 10)).toBe(false)
  })
})

describe('isOptionalString', () => {
  it('accepts absent values', () => {
    expect(isOptionalString(undefined, 10)).toBe(true)
    expect(isOptionalString(null, 10)).toBe(true)
  })

  it('accepts bounded strings and rejects everything else', () => {
    expect(isOptionalString('ok', 10)).toBe(true)
    expect(isOptionalString('x'.repeat(11), 10)).toBe(false)
    expect(isOptionalString(5, 10)).toBe(false)
  })
})

describe('isIsoDateString', () => {
  it('accepts real YYYY-MM-DD dates', () => {
    expect(isIsoDateString('2026-07-10')).toBe(true)
    expect(isIsoDateString('2024-02-29')).toBe(true) // leap day
  })

  it('rejects malformed or impossible dates', () => {
    expect(isIsoDateString('2026-13-01')).toBe(false)
    expect(isIsoDateString('2026-02-30')).toBe(false)
    expect(isIsoDateString('10-07-2026')).toBe(false)
    expect(isIsoDateString('2026-7-1')).toBe(false)
    expect(isIsoDateString('')).toBe(false)
    expect(isIsoDateString(null)).toBe(false)
  })
})

describe('isValidTimeZone', () => {
  it('accepts IANA zone names', () => {
    expect(isValidTimeZone('UTC')).toBe(true)
    expect(isValidTimeZone('Asia/Kolkata')).toBe(true)
  })

  it('rejects junk that would make toLocaleTimeString throw', () => {
    expect(isValidTimeZone('Not/AZone')).toBe(false)
    expect(isValidTimeZone('')).toBe(false)
    expect(isValidTimeZone(null)).toBe(false)
    expect(isValidTimeZone('x'.repeat(65))).toBe(false)
  })
})

describe('sanitizeCsvCell', () => {
  it('wraps values in quotes and escapes embedded quotes', () => {
    expect(sanitizeCsvCell('plain')).toBe('"plain"')
    expect(sanitizeCsvCell('has "quotes"')).toBe('"has ""quotes"""')
  })

  it('neutralizes spreadsheet formula injection', () => {
    expect(sanitizeCsvCell('=cmd|/C calc')).toBe('"\'=cmd|/C calc"')
    expect(sanitizeCsvCell('+SUM(A1)')).toBe('"\'+SUM(A1)"')
    expect(sanitizeCsvCell('-2+3')).toBe('"\'-2+3"')
    expect(sanitizeCsvCell('@HYPERLINK("http://evil")')).toBe(
      '"\'@HYPERLINK(""http://evil"")"'
    )
  })

  it('stringifies null/undefined to empty cells', () => {
    expect(sanitizeCsvCell(null)).toBe('""')
    expect(sanitizeCsvCell(undefined)).toBe('""')
  })
})

describe('isValidBase64Image', () => {
  const png = { base64: 'iVBORw0KGgoAAAANSUhEUg==', mimeType: 'image/png' }

  it('accepts a small base64 png/jpeg/webp payload', () => {
    expect(isValidBase64Image(png)).toBe(true)
    expect(isValidBase64Image({ ...png, mimeType: 'image/jpeg' })).toBe(true)
    expect(isValidBase64Image({ ...png, mimeType: 'image/webp' })).toBe(true)
  })

  it('rejects non-image MIME types', () => {
    expect(isValidBase64Image({ ...png, mimeType: 'text/html' })).toBe(false)
    expect(isValidBase64Image({ ...png, mimeType: 'image/svg+xml' })).toBe(false)
    expect(isValidBase64Image({ ...png, mimeType: 'application/pdf' })).toBe(false)
  })

  it('rejects payloads over the size cap', () => {
    const big = { base64: 'A'.repeat(20 * 1024 * 1024), mimeType: 'image/png' }
    expect(isValidBase64Image(big)).toBe(false)
    // custom cap
    expect(isValidBase64Image(png, 4)).toBe(false)
  })

  it('rejects malformed payloads', () => {
    expect(isValidBase64Image(null)).toBe(false)
    expect(isValidBase64Image('just-a-string')).toBe(false)
    expect(isValidBase64Image({ base64: '', mimeType: 'image/png' })).toBe(false)
    expect(isValidBase64Image({ base64: 'not base64!!!', mimeType: 'image/png' })).toBe(false)
  })
})
