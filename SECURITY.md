# Security

Audit performed 2026-07-10 (code review of all API routes, middleware,
secret handling and input validation). This file records what was found,
what was fixed, how keys are managed, and what remains.

## Fixed 2026-07-12 (RLS / economy review)

| Severity | Issue | Fix |
|---|---|---|
| **High** | **Certificate self-verification.** `certificates_external` let a user update their own row (`user_id = auth.uid()`), and the `on_certificate_verified` trigger awards +30 XP / +15 coins on transition to `verified`. A student could flip their own certificate pending→verified via the anon client (or the un-guarded `verifyCertificate` action) to mint unlimited XP/coins and present unverified certificates as platform-verified. | DB trigger `protect_certificate_verification` (migration `132`) freezes the verification columns for non-admins (inserts forced to `pending`, updates immutable); `verifyCertificate()` now requires `isAdmin`; `uploadCertificate()` no longer defaults new certs to `verified`. Defence in depth at both layers. |

## Fixed in the 2026-07-10 audit

| Severity | Issue | Fix |
|---|---|---|
| **Critical** | `POST /api/ai/event-report/docx/analyze-creative` had **no authentication** — an open proxy to the paid Gemini Vision API; anyone could burn quota/money | Supabase auth required; image payload validated (type/size-capped base64, image MIME only); prompt text fields length-bounded |
| **High** | `GET /api/events/[id]/attendance-csv` had **no auth/authorization** — leaked PII (names, roll numbers, departments, check-in times) of all registrants | Requires login **and** event organizer or admin |
| **High** | `POST /api/events/[id]/issue-certificates` had **no auth/authorization** — anyone could mass-(re)issue certificates, overwrite existing ones and consume ImageKit storage | Requires login **and** event organizer or admin; UUID validation on event/user IDs |
| **Medium** | `GET /api/fix-samsung` — leftover one-off data-fix endpoint that **non-idempotently shifted event dates** on every call by any logged-in user | Permanently disabled (410 Gone); original code in git history |
| **Medium** | `/api/imagekit-auth` logged the generated **upload token/signature** to server logs | Debug logging removed |
| **Medium** | Attendance CSV was vulnerable to **spreadsheet formula injection** (a profile name like `=HYPERLINK(...)` executes when the CSV opens in Excel) | All cells go through `sanitizeCsvCell` (quote-escape + `'` prefix on `= + - @`) |
| **Medium** | **No rate limiting** on any API route (AI routes = unmetered Gemini spend per authenticated user) | Per-IP fixed-window limits in middleware: 10/min for `/api/ai/*`, 60/min for other `/api/*` (429 + Retry-After) |
| **Low** | No security response headers | `X-Content-Type-Options`, `X-Frame-Options: SAMEORIGIN`, `Referrer-Policy`, `Permissions-Policy` (camera allowed for QR scanner), HSTS — on every response via middleware |
| **Low** | Report routes checked `role !== 'admin'`, silently excluding `superadmin` (the drift `src/lib/roles.ts` exists to prevent) | All new/touched guards use `isAdmin()` (admin ∪ superadmin) |
| **Low** | Requests reached Supabase/Gemini with unvalidated bodies (malformed IDs → 500s; unbounded strings → prompt/cost abuse) | `src/lib/security/validate.ts` applied across API routes: UUID checks, length caps, date/timezone validation |
| **Low** | `.gitignore` had encoding-corrupted entries that ignored nothing | Rewritten; also now excludes the local Obsidian vault (`campusdex/`) and test artifacts |

All security helpers are unit-tested (`tests/unit/`), and
`tests/e2e/api-security.spec.ts` verifies headers, auth guards and the
rate limiter against a running server.

## Secrets & key management

**Findings:** no hardcoded keys anywhere in the repo (scanned for key-shaped
strings); no `.env*` file has ever been committed (verified against git
index); every secret is read from `process.env`; server-only keys
(`SUPABASE_SERVICE_ROLE_KEY`, `GEMINI_API_KEY`, `IMAGEKIT_PRIVATE_KEY`,
`VAPID_PRIVATE_KEY`) are referenced only in server code (API routes,
server actions, `src/lib`) — never in `'use client'` components.

**Rules:**

1. Secrets live in `.env.local` (dev) and Cloudflare Worker variables/secrets
   (Settings → Variables & Secrets, set separately on both the `campusdex`
   and `campus-api` Workers) — never in code. `.env.example` documents every
   variable and which are client-safe.
2. `NEXT_PUBLIC_*` is **bundled into browser JS**. Only the Supabase URL +
   anon key, ImageKit public key/endpoint, and the VAPID *public* key may
   carry that prefix. Adding a `NEXT_PUBLIC_` secret is an instant leak.
3. The Supabase **anon key is safe to expose only because RLS is the
   enforcement boundary** — any new table needs RLS policies before it
   ships. The **service-role key bypasses RLS entirely**; keep its use rare
   and server-side (currently: certificates + event coordinator flows).

**Rotation** — rotate immediately if a key was ever pasted into a chat,
log, screenshot or commit; otherwise on team changes and periodically:

| Key | Where to rotate | After rotating |
|---|---|---|
| Supabase anon + service role | Dashboard → Settings → API | Update Cloudflare vars (both Workers) + `.env.local`; redeploy |
| Gemini | Google AI Studio → API keys (delete + create) | Same; set a spending cap while there |
| ImageKit key pair | ImageKit dashboard → Developer options | Same |
| VAPID pair | `npx web-push generate-vapid-keys` | Same; **existing push subscriptions break** — users must re-subscribe |

## Rate limiting — design notes

`src/lib/security/rate-limit.ts`, wired in `middleware.ts` before any
session work. In-memory fixed-window per IP: on serverless the effective
limit is per warm instance, which still kills single-source floods and
runaway client loops at zero infra cost. For hard global guarantees, swap
`createRateLimiter` for Upstash Redis (`@upstash/ratelimit`) — call sites
stay the same. Server actions are **not** rate-limited by this layer (they
POST to page routes); RLS + auth remain their guard.

## Residual risks / next hardening steps

1. **Content-Security-Policy** — not set yet; needs an inventory of inline
   scripts (Next), blob workers (three.js), ImageKit/Supabase origins.
   Highest-value remaining header.
2. **RLS policy review** — this audit covered the API/app layer, not the
   database. Verify per-table policies in `supabase/migrations/`,
   especially `event_daily_attendance`, `event_registrations`,
   `certificates`, `profiles` (what can one student read about another?).
3. **`ai/event-report/docx` body fields** — authenticated + organizer-only,
   but the report override fields aren't individually length-capped yet.
4. **Dependency audit** — run `npm audit` in CI; fix highs promptly.
5. **ZAP baseline scan** against staging each release (see TESTING.md §7),
   plus a professional pen test before onboarding a paying institution.
6. **Auth hardening** — enable leaked-password protection and consider MFA
   for admin accounts (Supabase Auth settings).

## Reporting

Found a vulnerability? Email campusdex1@gmail.com. Don't open a public
GitHub issue for security reports, and don't test against production data.
