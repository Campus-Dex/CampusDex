# CampusDex SEO Audit: campusdex.com

**Date:** 2026-10-13 · **Business type:** SaaS / EdTech platform (multi-tenant campus portals) · **Method:** source-code audit + live HTTP probes

## Scope limitation (read first)

Every automated request to campusdex.com returned **HTTP 403 with `cf-mitigated: challenge`** (a Cloudflare managed challenge). That included `/`, `/robots.txt`, `/sitemap.xml` and `/llms.txt`, from curl and from headless Chromium, using browser, Googlebot and curl user agents (CF-RAY `a49d46314e085640-MRS`, `a49d49a9eae397b3-MRS`).

As a result:
- Live crawling, the rendered DOM, screenshots and lab Core Web Vitals could **not** be collected. The specialist subagents were not spawned because they all fetch the live site.
- Findings come from the Next.js source (`src/app`, `src/middleware.ts`, `src/lib/supabase/middleware.ts`) and are marked **[source]**. Live observations are marked **[live]**.
- There were no Google, Matomo or Moz credentials, so there is no CrUX, GSC or backlink data.
- A `site:campusdex.com` web search returned no pages from the domain.

## SEO Health Score: **42 / 100** (provisional)

| Category | Weight | Score | Note |
|---|---|---|---|
| Technical SEO | 22% | 30 | Site-wide challenge; sitemap lists redirecting URLs |
| Content Quality | 23% | 40 | One marketing page, little indexable substance |
| On-Page SEO | 20% | 45 | Bare title, no OG image, CTAs are not links |
| Schema | 10% | 65 | Good Organization/Person/WebApplication graph; no WebSite |
| Performance (CWV) | 10% | — | Not measurable (403). Excluded and reweighted |
| AI Search Readiness | 10% | 25 | AI crawlers very likely challenged; thin citable content |
| Images | 5% | 75 | WebP, `next/image`, `priority` hero, alt text present |

The score is computed over the 90% that could be assessed. If Googlebot turns out to be challenged too (see C1), the practical score is much lower: the site cannot be indexed at all.

---

## Critical

### C1. The whole site sits behind a Cloudflare managed challenge [live]
- **Evidence:** `curl -A "Googlebot/2.1" https://campusdex.com/robots.txt` returns 403 and `cf-mitigated: challenge`. Headless Chromium stays on the "Performing security verification" page. The challenge HTML carries `<meta name="robots" content="noindex,nofollow">`.
- **Why it matters:** Cloudflare lets *verified* bots (real Googlebot and Bingbot, IP-verified) through some challenge modes, but not through every custom WAF rule. A rule that issues a managed challenge without `not cf.client.bot` also challenges Googlebot, and Google then sees a noindex page. The empty `site:` result fits that picture but doesn't prove it.
- **Not verified:** I couldn't read the WAF rules (wrangler's token can't, and wrangler is currently logged into the wrong account).
- **Fix:**
  1. GSC → URL Inspection → `https://campusdex.com/` → **Test live URL**. If the screenshot or HTML shows "Just a moment…", Googlebot is blocked.
  2. Cloudflare → Security → Events: filter by the Googlebot user agent and check the action column.
  3. Add `and not cf.client.bot` to the challenge rule's expression, or scope the rule to the paths that need it (`/api/*`, auth). `/robots.txt` and `/sitemap.xml` should never be challenged.
- **How we'd know it failed:** GSC Live Test still shows the challenge page, or GSC → Settings → Crawl stats shows 403s.
- **Leading indicator:** GSC crawl stats move from 403 to 200 responses within days, followed by "Indexed" pages in the Pages report.
- **Unblocks:** everything else in this report. Nothing below matters until crawlers can reach the site.

## High

### H1. 4 of 10 sitemap URLs redirect for crawlers [source]
`src/app/sitemap.ts` lists `/events`, `/clubs`, `/leaderboard` and `/ranks`. `src/lib/supabase/middleware.ts:10-22` marks these as protected and sends any cookieless request (every crawler) to `/portal` with a 307. Sitemaps should list only final 200 URLs.
**Fix:** remove those 4 entries. **Check:** GSC Sitemaps report shows no "Page with redirect".

### H2. Homepage title is just "CampusDex" [source]
`layout.tsx` sets `title.default: "CampusDex"`, and `src/app/page.tsx` has no metadata of its own. A 9-character title wastes the strongest on-page signal for non-brand queries.
**Fix:** in `src/app/page.tsx`, add `export const metadata = { title: { absolute: 'CampusDex – Campus clubs, events & student community' } }` (around 50–60 characters).

### H3. No Open Graph or Twitter image anywhere except shared posts [source]
`openGraph` in `layout.tsx` has no `images`, and there's no `opengraph-image.*` file. Links shared on LinkedIn, WhatsApp or X render without a preview card, which matters for a product that spreads by students sharing links.
**Fix:** drop a 1200×630 `src/app/opengraph-image.png` (Next.js file convention; it also generates `twitter:image`). Add `twitter: { card: 'summary_large_image' }` to the layout metadata.

### H4. Primary CTAs and nav aren't crawlable links [source]
Both "Explore" CTAs in `landing-view.tsx` are `<motion.button onClick={() => router.push('/portal')}>`. Nav items render `href="#"` (line ~144). Crawlers find no link from the homepage to `/portal`. Only the footer legal links are real `<Link>`s.
**Fix:** use `<Link href="/portal">` styled as a button (wrap in `motion` if needed), and point the nav items at real anchors or pages.

## Medium

### M1. `/portal` has no metadata [source]
`src/app/portal/page.tsx` is `'use client'`, so it can't export metadata and inherits the bare "CampusDex" title and description, even though the sitemap gives it priority 0.9. **Fix:** add `src/app/portal/layout.tsx` that only exports `metadata` (title "Find your campus" plus a description).

### M2. Every tenant subdomain declares the main homepage as its canonical [verified locally]
Confirmed against a local `next start` with `Host: ge.localhost`: the tenant portal renders `<link rel="canonical" href="https://campusdex.com"/>` and `<title>CampusDex</title>`. Google will treat each campus portal as a duplicate of campusdex.com and keep it out of the index. **Fix:** in `portal/[domain]/page.tsx`, add `generateMetadata` returning `alternates.canonical: \`https://${domain}.campusdex.com/\`` and a per-institution title. Wrap `resolveOrganization` in React `cache()` so the page and the metadata share one lookup.

### M3. Unknown subdomains return 200 soft-404s [source]
`portal/[domain]/page.tsx` renders `<TenantNotFound>` with status 200 for any slug. Because the subdomains are wildcard, `anything.campusdex.com` is an indexable 200 page. **Fix:** call `notFound()` (and render the same UI from `not-found.tsx`), or add `robots: { index: false }` on that branch.

### M4. Thin indexable content [source]
The only indexable marketing surface is one client-rendered landing page (~3 short paragraphs) plus 4 legal pages. There are no feature, about, "for clubs" or "for institutions" pages, and no public event or club pages. Nothing can rank for non-brand queries like "college club management app" or "campus event QR attendance".
**Fix (strategic):** add 3–5 server-rendered pages (Features, For Institutions, For Clubs, About). Consider opt-in public event pages with `Event` schema, which are the highest-intent organic asset this product has.

### M5. Zoom disabled in the viewport [source]
`layout.tsx` sets `maximumScale: 1, userScalable: false`. Lighthouse flags this as an accessibility failure, and it hurts low-vision mobile users. **Fix:** delete those two lines.

## Low / Info

- **L1. No `WebSite` schema.** Google uses it to pick the site name shown in results. Add `{ '@type': 'WebSite', '@id': 'https://campusdex.com/#website', name: 'CampusDex', url: 'https://campusdex.com', publisher: { '@id': 'https://campusdex.com/#organization' } }` to the existing `@graph`.
- **L2. `/verify/[id]` has no title.** Certificate verification pages inherit "CampusDex". Add `generateMetadata` with the certificate name; keep them indexable only if certificates are meant to be public.
- **L3. No `llms.txt`.** It's optional and Google ignores it. Skip until C1 is fixed.
- **L4. `keywords` meta.** Search engines ignore it. Harmless; no action.
- **L5. `lastModified: new Date()` on every sitemap entry.** It changes on every request, so Google learns to distrust it. Use real dates or omit it.
- **Info:** `/posts/[id]` is deliberately `noindex` (user content). That's correct.

## What works
- `robots.ts` is sensible (blocks `/admin/`, `/settings/`, `/api/`, `/callback/`) and references the sitemap.
- Legacy `campusdex.dev` and `*.vercel.app` domains 301 to campusdex.com.
- The Organization, Person (founder) and WebApplication JSON-LD graph uses `@id` cross-references correctly.
- Fonts are self-hosted through `next/font`, hero images are WebP with `priority`, and `sizes` is set per breakpoint.
- There's a single `<h1>` on the landing page, and alt text is present on all `next/image` usages checked.
- A GSC verification token is present, so Search Console is set up.
