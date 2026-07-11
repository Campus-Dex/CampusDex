# Manual Test Cases

Step-by-step tests you run yourself — by hand in a browser, or with `curl` —
to confirm the app works and the security fixes in `SECURITY.md` actually
hold. This complements, not replaces, the automated suites in `TESTING.md`.

## Prerequisites

- Dev server running: `npm run dev` (http://localhost:3000)
- `.env.local` filled in (see `.env.example`)
- Test accounts, created via the normal sign-up flow:
  - **Student A** — no special role, registered for at least one event
  - **Organizer A** — organizer of "Event A"
  - **Organizer B** — organizer of a *different* "Event B" (needed for the
    IDOR test — must NOT be an admin)
  - **Admin** — `role = admin` or `superadmin` in `profiles`
- A terminal with `curl` (Git Bash on Windows works)
- Browser DevTools (Network + Application tabs)

Each test case has **Steps**, **Expected result**, and a checkbox. Record
failures with a screenshot/response body — that's what goes in
`SECURITY.md`'s findings log if something regresses.

---

## Part 1 — Core Functional Checklist

| # | Flow | Steps | Expected | ✓ |
|---|---|---|---|---|
| F1 | Portal domain resolution | Go to `/portal`, enter your college domain | Resolves to the right org, or shows a clear error for an unknown domain | ☐ |
| F2 | Sign in / sign up | Sign in with Student A | Lands on `/feed`, session persists on refresh | ☐ |
| F3 | Sign out | Click sign out, then try to revisit `/feed` | Redirected to `/portal`; no cached session | ☐ |
| F4 | Feed | Create a post, scroll to load more, filter by category | Post appears immediately; infinite scroll loads more; filters work | ☐ |
| F5 | Events | Browse events, register for one with a join code | Registration succeeds; event shows as "registered" | ☐ |
| F6 | QR check-in | Organizer scans Student A's QR at an event | Attendance recorded; streak/XP updates | ☐ |
| F7 | Clubs | Join a club, post in its forum | Membership + forum post both work | ☐ |
| F8 | Profile | Edit bio/links, view digital ID card (3D flip) | Saves correctly; card flips without bleed-through (known past bug, mobile Safari especially) | ☐ |
| F9 | Certificates | Organizer issues certificates for an event they own | Certificates generate and are downloadable | ☐ |
| F10 | Admin | Admin views org-wide stats/management pages | Loads only for admin/superadmin accounts | ☐ |
| F11 | Dark mode | Toggle theme on landing page and in-app | Persists across reload, no flash of wrong theme | ☐ |
| F12 | Push notifications | Opt in, trigger a notification-worthy event | Browser prompt appears; notification delivered | ☐ |

---

## Part 2 — OWASP Top 10 (2021)

### A01: Broken Access Control

**1.1 — Unauthenticated pages redirect**
Steps: In an incognito window, visit `/feed`, `/profile`, `/clubs`, `/events`, `/admin`, `/leaderboard`.
Expected: every one redirects to `/portal`. ☐

**1.2 — Unauthenticated API calls are rejected**
```bash
curl -i -X POST http://localhost:3000/api/ai/chat -d '{"message":"hi"}' -H "Content-Type: application/json"
curl -i http://localhost:3000/api/imagekit-auth
curl -i http://localhost:3000/api/events/<any-event-id>/attendance-csv
curl -i -X POST http://localhost:3000/api/events/<any-event-id>/issue-certificates
```
Expected: `401` on every one (or `429` if you've already burned the rate budget — that's also a pass). ☐

**1.3 — IDOR: cross-event ownership**
Steps: Sign in as **Organizer A**. In another tab/incognito, find **Event B**'s ID (Organizer B's event — not A's). Using Organizer A's session cookie, call:
```bash
curl -i -X POST http://localhost:3000/api/events/<EVENT_B_ID>/issue-certificates \
  -H "Cookie: <organizer-A-session-cookie>"
curl -i http://localhost:3000/api/events/<EVENT_B_ID>/attendance-csv \
  -H "Cookie: <organizer-A-session-cookie>"
```
Expected: `403` on both — Organizer A owns Event A, not Event B, and isn't an admin. ☐

**1.4 — Regular user can't reach admin**
Steps: Sign in as Student A, visit `/admin` and any `/api/admin/*` route directly.
Expected: redirected/blocked — never renders admin content or returns admin data. ☐

**1.5 — Disabled endpoint stays disabled**
```bash
curl -i http://localhost:3000/api/fix-samsung
```
Expected: `410 Gone`. ☐

### A02: Cryptographic Failures

**2.1 — HTTPS in production**
Steps: On the deployed/staging URL, check the padlock and that `http://` redirects to `https://`.
Expected: no mixed content, no plain-HTTP access. ☐

**2.2 — Session cookies are protected**
Steps: DevTools → Application → Cookies after signing in.
Expected: Supabase auth cookies are `HttpOnly`; `Secure` flag set in production (not required on `http://localhost`). ☐

**2.3 — No secrets in the client bundle**
```bash
npm run build
grep -r "SUPABASE_SERVICE_ROLE\|GEMINI_API_KEY\|IMAGEKIT_PRIVATE" .next/static
```
Expected: no matches. Only `NEXT_PUBLIC_*` values should ever appear client-side. ☐

**2.4 — Passwords aren't logged or leaked**
Steps: Use the hidden super-admin sign-in form, submit a wrong password, watch the dev server console and Network tab.
Expected: password never appears in server logs, and only travels in the POST body (not a URL/query string). ☐

### A03: Injection

**3.1 — CSV formula injection**
Steps: Edit your profile full name to `=HYPERLINK("http://evil.example","click")`, register + check in to an event, have the organizer download `attendance-csv`, open it in Excel/Sheets.
Expected: cell shows the literal text (prefixed with `'`), does **not** execute as a formula or hyperlink. ☐

**3.2 — Stored XSS in user content**
Steps: Post `<script>alert(1)</script>` and `<img src=x onerror=alert(1)>` as a feed post and a club forum message.
Expected: rendered as plain text, no alert fires, no injected markup in the DOM (React's default escaping). ☐

**3.3 — Malformed IDs don't crash the server**
```bash
curl -i "http://localhost:3000/api/events/' OR '1'='1/attendance-csv" -H "Cookie: <organizer-session>"
curl -i -X POST "http://localhost:3000/api/events/not-a-uuid/issue-certificates" -H "Cookie: <organizer-session>"
```
Expected: clean `400`-style validation error, never a `500` with a stack trace. ☐

### A04: Insecure Design

**4.1 — AI route rate limit**
```bash
for i in $(seq 1 15); do curl -s -o /dev/null -w "%{http_code}\n" -X POST http://localhost:3000/api/ai/chat -d '{"message":"ping"}' -H "Content-Type: application/json"; done
```
Expected: `401` (anonymous) for the first ~10, then `429` with a `Retry-After` header. ☐

**4.2 — General API rate limit**
Steps: Repeat ~65 rapid requests within a minute against any non-AI `/api/*` route.
Expected: `429` kicks in after the 60th. ☐

**4.3 — No duplicate certificate spam**
Steps: As an organizer, issue certificates for the same event twice in a row.
Expected: second run doesn't duplicate/corrupt records (overwrites cleanly or no-ops) — not a crash or duplicate rows. ☐

### A05: Security Misconfiguration

**5.1 — Security headers on every response**
```bash
curl -sI http://localhost:3000/portal
```
Expected headers present: `X-Content-Type-Options: nosniff`, `X-Frame-Options: SAMEORIGIN`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy: camera=(self)...`, `Strict-Transport-Security: max-age=...`. ☐

**5.2 — Env files aren't served**
```bash
curl -i http://localhost:3000/.env
curl -i http://localhost:3000/.env.local
```
Expected: `404` on both. ☐

**5.3 — No stack traces leak to clients**
Steps: Send a malformed body to trigger a server error, e.g. `curl -i -X POST http://localhost:3000/api/ai/chat -d 'not json' -H "Content-Type: application/json"`.
Expected: generic error JSON, no file paths or stack trace in the response body. ☐

**5.4 — `X-Powered-By` header** *(known, low-severity, not currently fixed)*
```bash
curl -sI http://localhost:3000/portal | grep -i x-powered-by
```
Expected today: `X-Powered-By: Next.js` is present — this reveals the framework. Optional hardening: set `poweredByHeader: false` in `next.config.ts`. Log as informational, not a failure. ☐

### A06: Vulnerable and Outdated Components

**6.1 — Dependency audit**
```bash
npm audit
npm outdated
```
Expected: no unaddressed `high`/`critical` advisories. Review and triage anything found. ☐

### A07: Identification and Authentication Failures

**7.1 — Logout actually invalidates the session**
Steps: Sign in, sign out, then press the browser Back button (or manually revisit `/feed`).
Expected: redirected to `/portal` — the old page isn't served from a still-valid session/cache. ☐

**7.2 — Hidden super-admin path doesn't leak**
Steps: On `/portal`, enter a random non-super-admin email/domain.
Expected: normal domain-resolution flow only — the platform sign-in form never appears for arbitrary input. ☐

**7.3 — Brute-force resistance on sign-in** *(known gap — expected to currently FAIL)*
Steps: Rapidly submit the super-admin sign-in form ~15 times with wrong passwords.
Expected today: **no lockout** — server actions aren't covered by the `/api/*` rate limiter (see `SECURITY.md` → Rate limiting design notes). Record this as a known residual risk, not a regression, unless you're specifically verifying a fix for it. ☐

**7.4 — Weak/leaked password rejection**
Steps: Try signing up with a known-leaked password (e.g. `password123`).
Expected: depends on whether Supabase Auth's leaked-password protection is enabled (see `SECURITY.md` residual risks #6) — confirm current state in the Supabase dashboard rather than assuming. ☐

### A08: Software and Data Integrity Failures

**8.1 — Non-image files rejected**
Steps: Rename a `.exe`/`.txt` to `.png` and try uploading it via the AI report creative-analysis flow.
Expected: rejected by the MIME allowlist in `src/lib/security/validate.ts`, not silently accepted. ☐

**8.2 — Oversized upload rejected**
Steps: Try uploading/analyzing an image larger than 8MB.
Expected: validation error, not a hang or silent truncation. ☐

**8.3 — Reproducible installs**
```bash
npm ci
```
Expected: succeeds cleanly from `package-lock.json` with no drift — this is what CI should run, not `npm install`. ☐

### A09: Security Logging and Monitoring Failures

**9.1 — No sensitive tokens in logs**
Steps: Trigger an ImageKit upload (via `/api/imagekit-auth`), watch the dev server console.
Expected: no signed token/signature printed to logs (previously logged — fixed per `SECURITY.md`). ☐

**9.2 — Auth failures are at least visible somewhere**
Steps: After a few failed sign-in attempts, check Supabase Dashboard → Auth → Logs.
Expected: failed attempts are visible there. No in-app alerting exists yet — that's a documented residual gap, not something to fail this test over. ☐

### A10: Server-Side Request Forgery (SSRF)

**10.1 — No endpoint fetches an arbitrary user-supplied URL**
Steps: Try passing an internal/loopback address in any free-form JSON field accepted by an API route, e.g.:
```bash
curl -i -X POST http://localhost:3000/api/ai/event-report -H "Content-Type: application/json" \
  -d '{"url":"http://169.254.169.254/latest/meta-data/","message":"test"}'
```
Expected: the value is ignored or rejected — no outbound request is made to it (check server logs / an external request-bin if you want proof). ☐

**10.2 — Certificate template URL** *(informational, low severity)*
`issue-certificates` fetches `event.certificate_template_url` server-side with no host allowlist — but that URL is only set by the event's own organizer via the ImageKit upload widget, not attacker-controlled per-request. Not exploitable by an anonymous or unrelated user; worth allowlisting to `ik.imagekit.io` as future hardening. No action needed to pass this test — just confirm the field still can't be set to an arbitrary value through any public API. ☐

---

## Recording results

If anything fails, capture: the exact request/steps, the response (status +
body), and expected vs. actual. Add it to `SECURITY.md`'s findings table if
it's a real regression, or open a note here if it's a new residual risk.
