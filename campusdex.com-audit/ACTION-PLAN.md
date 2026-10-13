# CampusDex SEO Action Plan

IDs refer to FULL-AUDIT-REPORT.md.

## Phase 1: Critical (this week)
1. **C1** Confirm with GSC Live Test whether Googlebot is challenged. Exempt verified bots (`not cf.client.bot`) and `/robots.txt` + `/sitemap.xml` from the WAF challenge. *Blocks everything below.*

## Phase 2: High-impact (weeks 2–3), all small code changes
2. **H1** Remove `/events`, `/clubs`, `/leaderboard` and `/ranks` from `src/app/sitemap.ts`.
3. **H2** Give the homepage an absolute descriptive title in `src/app/page.tsx`.
4. **H3** Add `src/app/opengraph-image.png` (1200×630) and `twitter.card`.
5. **H4** Turn the "Explore" buttons into `<Link href="/portal">` and fix the `href="#"` nav items.
6. **M5** Remove `maximumScale` / `userScalable` from the viewport.
7. **M1** Add `src/app/portal/layout.tsx` with metadata.
8. **L1** Add `WebSite` to the JSON-LD `@graph`.

## Phase 3: Content & tenancy (month 2)
9. **M2** Self-referencing canonical plus per-institution title on tenant subdomains (currently every tenant canonicalises to campusdex.com).
10. **M3** Return a 404 for unknown tenant slugs.
11. **M4** Ship Features / For Institutions / For Clubs / About pages. Evaluate opt-in public event pages with `Event` schema.
12. **L2** Add metadata to `/verify/[id]`.

## Phase 4: Monitoring (ongoing)
- GSC Pages report: indexed count rising and no "Page with redirect" in the sitemap.
- GSC Crawl stats: 200s, no 403s.
- Re-run `/seo audit` once the challenge is lifted for crawlers, to get real CWV, screenshots and rendered-DOM checks.
