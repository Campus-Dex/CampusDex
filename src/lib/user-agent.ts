/**
 * Turns a raw user-agent string into something an admin can read at a glance
 * ("Chrome on Windows"). Deliberately a handful of ordered checks rather than a
 * UA-parsing dependency — the log view only needs the common campus browsers,
 * and every UA library is an order of magnitude larger than this.
 *
 * Order matters: Edge and Opera both carry "Chrome" in their UA, and Chrome
 * carries "Safari", so the more specific token has to be tested first.
 */

export interface ParsedUserAgent {
  browser: string
  os: string
  /** 'mobile' | 'tablet' | 'desktop' — drives which icon the row shows. */
  device: 'mobile' | 'tablet' | 'desktop'
  /** "Chrome on Windows", or "Unknown device" when nothing matches. */
  label: string
}

const BROWSERS: Array<[RegExp, string]> = [
  [/Edg(?:e|A|iOS)?\//, 'Edge'],
  [/OPR\/|Opera/, 'Opera'],
  [/SamsungBrowser\//, 'Samsung Internet'],
  [/FxiOS\/|Firefox\//, 'Firefox'],
  [/CriOS\//, 'Chrome'],
  [/Chrome\//, 'Chrome'],
  [/Safari\//, 'Safari'],
]

const OSES: Array<[RegExp, string]> = [
  [/Windows NT/, 'Windows'],
  [/Android/, 'Android'],
  [/iPhone|iPod/, 'iOS'],
  [/iPad/, 'iPadOS'],
  [/CrOS/, 'ChromeOS'],
  [/Mac OS X/, 'macOS'],
  [/Linux/, 'Linux'],
]

function match(ua: string, table: Array<[RegExp, string]>): string {
  for (const [re, name] of table) if (re.test(ua)) return name
  return 'Unknown'
}

export function parseUserAgent(ua?: string | null): ParsedUserAgent {
  if (!ua || !ua.trim()) {
    return { browser: 'Unknown', os: 'Unknown', device: 'desktop', label: 'Unknown device' }
  }

  const browser = match(ua, BROWSERS)
  const os = match(ua, OSES)

  // "Mobile" appears in Android tablets too, so tablets are matched first.
  const device: ParsedUserAgent['device'] =
    /iPad|Tablet|PlayBook|Silk|(Android(?!.*Mobile))/.test(ua) ? 'tablet'
    : /Mobi|iPhone|iPod|Android|IEMobile/.test(ua) ? 'mobile'
    : 'desktop'

  if (browser === 'Unknown' && os === 'Unknown') {
    return { browser, os, device, label: 'Unknown device' }
  }
  if (browser === 'Unknown') return { browser, os, device, label: os }
  if (os === 'Unknown') return { browser, os, device, label: browser }

  return { browser, os, device, label: `${browser} on ${os}` }
}
