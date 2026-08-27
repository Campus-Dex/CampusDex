import { describe, it, expect } from 'vitest'
import { parseUserAgent } from '@/lib/user-agent'

// Real UA strings — the ordering traps (Edge/Opera contain "Chrome", Chrome
// contains "Safari", Android tablets contain "Android" without "Mobile") are
// exactly what a hand-rolled parser gets wrong, so each has a case.
const CASES: Array<[string, string, string, string]> = [
  ['Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
    'Chrome', 'Windows', 'desktop'],
  ['Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36 Edg/120.0.0.0',
    'Edge', 'Windows', 'desktop'],
  ['Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/119.0.0.0 Safari/537.36 OPR/105.0.0.0',
    'Opera', 'Windows', 'desktop'],
  ['Mozilla/5.0 (iPhone; CPU iPhone OS 17_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.1 Mobile/15E148 Safari/604.1',
    'Safari', 'iOS', 'mobile'],
  ['Mozilla/5.0 (Linux; Android 13; SM-S911B) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/119.0.0.0 Mobile Safari/537.36',
    'Chrome', 'Android', 'mobile'],
  ['Mozilla/5.0 (Linux; Android 13; SM-S911B) AppleWebKit/537.36 (KHTML, like Gecko) SamsungBrowser/23.0 Chrome/115.0.0.0 Mobile Safari/537.36',
    'Samsung Internet', 'Android', 'mobile'],
  ['Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Safari/605.1.15',
    'Safari', 'macOS', 'desktop'],
  ['Mozilla/5.0 (X11; Linux x86_64; rv:121.0) Gecko/20100101 Firefox/121.0',
    'Firefox', 'Linux', 'desktop'],
  ['Mozilla/5.0 (iPad; CPU OS 17_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.1 Mobile/15E148 Safari/604.1',
    'Safari', 'iPadOS', 'tablet'],
]

describe('parseUserAgent', () => {
  it.each(CASES)('reads %s', (ua, browser, os, device) => {
    const r = parseUserAgent(ua)
    expect(r.browser).toBe(browser)
    expect(r.os).toBe(os)
    expect(r.device).toBe(device)
    expect(r.label).toBe(`${browser} on ${os}`)
  })

  it('does not mistake Chrome for Safari', () => {
    expect(parseUserAgent(CASES[0][0]).browser).not.toBe('Safari')
  })

  it('handles a missing or empty user agent', () => {
    for (const ua of [null, undefined, '', '   ']) {
      expect(parseUserAgent(ua).label).toBe('Unknown device')
    }
  })

  it('degrades to whichever half it recognises', () => {
    expect(parseUserAgent('curl/8.4.0').label).toBe('Unknown device')
    expect(parseUserAgent('Mozilla/5.0 (Windows NT 10.0)').label).toBe('Windows')
  })
})
