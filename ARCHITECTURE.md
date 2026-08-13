# CampusDex — Multi-Tenant Architecture

CampusDex is a multi-tenant SaaS for **campus engagement only** — Clubs, Events,
Student Leadership, Faculty Mentors, Volunteers, Certificates, QR Check-in and
Reports. It is deliberately **not an ERP**: no academics, attendance (except
event check-in), exams, timetable, placements, finance, hostel or library.

This document describes the tenancy + RBAC core delivered in this change and how
the remaining product surface layers on top of it.

---

## 1. Tenant hierarchy

```
CampusDex (platform)
└── Organization            (education group — e.g. "Amity Education Group")
    ├── Organization Admin
    └── Institution          (e.g. "Amity Noida")
        ├── Institution Admin
        ├── Faculty          (director | principal | club_mentor | faculty_coordinator)
        └── Students         (regular + leadership roles held in clubs/events)
```

Every tenant-owned row carries **`organization_id` and `institution_id`**.
This is the load-bearing invariant: isolation is enforced by scoping *every*
query on these columns, and Row Level Security makes that non-optional.

> **Schema & route isolation.** The entire new multi-tenant product lives in a
> dedicated Postgres schema **`app`** (e.g. `app.clubs`, `app.users`) and the UI
> is mounted under the literal route prefix **`/app`**. This lets the new
> platform coexist with the legacy single-tenant `public` tables and routes
> during cutover, and makes the "clubs/events/engagement only" boundary
> physical. **Supabase setup:** add `app` to *Settings → API → Exposed schemas*
> so the JS client can reach it via `supabase.schema('app')`.

## 2. Roles & the "one account, many hats" rule

A user has exactly **one system role** (`app_role`): `super_admin`,
`organization_admin`, `institution_admin`, `faculty`, or `student`.

Leadership is **not** a system role. A student who is a Club President and a
Volunteer keeps a *single* account; their titles live in `club_members.role`
and `event_volunteers`. This is why the model separates:

| Layer | Where it lives | Example |
|-------|----------------|---------|
| System role | `users.role` | `student` |
| Faculty designation | `faculty_profiles.designation` | `principal` |
| Club leadership | `club_members.role` | `president` (in Robotics Club) |
| Event duty | `event_volunteers` | scanner for TechFest |

Effective permissions = **system permissions** (role + faculty designation)
**∪ contextual permissions** granted by a relationship to a specific resource.

## 3. Two-layer authorization

Authorization is enforced **twice, on purpose**:

1. **Application guards** (`src/lib/rbac`) — fast, friendly failures and audit
   trails before a query runs. Never trusted alone.
2. **Postgres Row Level Security** — the final authority. Even a bug in the app
   layer, a forged request, or a raw client cannot read/write across tenants.

> Frontend permission checks (hidden nav items) are UX only and are **never** a
> security control.

### Application layer — `src/lib/rbac/`

| File | Responsibility |
|------|----------------|
| `roles.ts` | Role / designation / status enums (mirror the SQL enums). |
| `permissions.ts` | `PERMISSIONS` catalogue + `ROLE_PERMISSIONS` matrix + faculty & contextual grants. |
| `context.ts` | `getSessionContext()` — hydrates caller into role, tenant, club roles, effective permission set (React-cached per request). |
| `guard.ts` | Throwing guards: `requirePermission`, `requireRole`, `assertSameInstitution`, `assertSameOrganization`, `withGuard`. |
| `navigation.ts` | `buildNav(ctx)` — dashboard assembled dynamically from permissions (hrefs prefixed with `/app`). |

Wired into a working vertical slice:

| Path | What |
|------|------|
| `src/actions/tenancy.ts` | Guarded mutations: create club, join request, register, submit/approve event, QR check-in. |
| `src/app/app/layout.tsx` | Resolves session once, parks pending users, builds nav, renders shell. |
| `src/app/app/app-shell.tsx` | Dynamic sidebar — paints exactly what `buildNav` returned. |
| `src/app/app/dashboard/page.tsx` | Role-adaptive stat tiles from RLS-scoped counts. |
| `src/app/app/clubs`, `.../events`, `.../admin/approvals` | RLS-scoped list + approval queue. |
| `src/types/tenancy.ts` | Hand-written row types mirroring the `app` schema. |

Canonical server action (see `src/actions/_example-clubs.ts`):

```ts
const ctx = await requirePermission(PERMISSIONS.CLUB_CREATE) // authn + active + capable
assertSameInstitution(ctx, institutionId, institutionOrgId)  // tenant ownership
// ...mutate via RLS-scoped client, stamping tenant ids from ctx, then audit
```

This preamble defends against all five escalation classes:

- **Role spoofing** — role read from `users` server-side, never from the client.
- **Org/institution spoofing** — tenant ids come from the verified session, not
  request bodies; `assertSame*` rejects mismatches.
- **Horizontal escalation** — `assertSameInstitution/Organization` + RLS.
- **Vertical escalation** — `requirePermission` + the `protect_user_privileged_columns`
  trigger freezing `role`/tenant columns on self-updates.

### Database layer — RLS (`migrations 100 & 101`)

Policies are built from `SECURITY DEFINER` helper functions that read the
caller's `users` row without recursing through RLS:

- `is_super_admin()`, `current_org()`, `current_institution()`
- `can_admin_org(org)`, `can_admin_institution(inst)`, `can_read_institution(inst)`
- `has_club_role(club, roles[])`, `is_club_mentor(club)`, `can_manage_club(club)`
- `can_manage_event(event)`, `can_scan_event(event)`

Every table's policies reduce to these primitives, so isolation rules are
defined once and reused. Privileged transitions (event approval) are additionally
guarded by triggers (`guard_event_approval`).

## 4. Data model

Migration `100_multitenant_core.sql`:
`organizations`, `subscriptions`, `institutions`, `users`, `faculty_profiles`,
`student_profiles`, `audit_logs` + tenancy helpers, signup trigger, RLS.

Migration `101_clubs_events.sql`:
`clubs`, `club_members`, `club_join_requests`, `club_announcements`, `events`,
`event_registrations` (opaque `qr_token` per registration for QR passes),
`event_volunteers`, `certificates`, `event_gallery`, `event_feedback` + domain
helpers, counter triggers, approval guard, RLS.

Scale posture: UUID keys, tenant-scoped composite indexes, denormalised counters
maintained by triggers, append-only audit log. The schema supports thousands of
orgs / millions of users without structural change — growth is more rows, not
more tables.

## 5. Authentication & provisioning

| Role | Created by |
|------|-----------|
| Super Admin | Manually / out-of-band |
| Organization Admin | Super Admin |
| Institution Admin | Organization Admin or Super Admin |
| Faculty | Self-register → `pending` → Institution Admin approval → `active` |
| Student | Self-register → `pending` → Institution Admin approval → `active` |

Self-registration flows through the `handle_new_app_user` trigger, which can
only ever create `pending` faculty/students scoped to the institution encoded in
signup metadata. Admin roles are never self-serve.

## 6. Dynamic dashboards

`buildNav(ctx)` filters a single navigation catalogue against the caller's
permissions and leadership. Consequences:

- A student sees Home / Clubs / Events / Registrations / Certificates / QR Pass.
- Becoming a Club President makes the **Leadership** section appear automatically
  (My Club, Member/Event Management) — no new account, no routing changes.
- Being assigned as a volunteer surfaces the QR Scanner.
- Institution Admin / faculty / org admin / super admin each get their
  Management / Platform sections purely from their permission set.

## 7. Relationship to the legacy app

The repository began as a single-tenant app (`campus-os`) with a flat `profiles`
table and modules now out of scope (academics, placements, alumni, marketplace,
communities). This change is **additive**: the new tenancy tables (`users`,
`organizations`, …) and `src/lib/rbac` layer stand alongside the legacy graph
without breaking it.

### Migration path (recommended sequence)

1. **Apply** migrations `100` (core) and `101` (clubs/events) to create the
   `app` schema, then add `app` to Supabase *Exposed schemas*.
2. **Sign up** the operator through normal auth, then run `103` bootstrap:
   `SELECT * FROM app.bootstrap_platform('you@x.com','Org','org','Inst','INST','engineering');`
   — creates the first org + institution and promotes the operator to
   `super_admin`. Attach institution admins with `app.assign_institution_admin(email, inst)`.
3. **Backfill** legacy data (`102`): `SELECT * FROM app.backfill_tenant(org_id, inst_id);`
   maps `public.profiles → app.users` (`admin`→`institution_admin`, `faculty`→
   `faculty`, else `student`), and `clubs`/`club_members`/`events`/registrations,
   stamping tenant ids. Idempotent; legacy tables are left intact.
4. **Cut over** feature routes to `/app/*` + `@/lib/rbac` guards, page by page
   (Clubs and Events are already scaffolded under `src/app/app`).
5. **Retire** out-of-scope modules and legacy `public` tables once traffic is
   migrated.

Migrations: `100_multitenant_core`, `101_clubs_events`, `102_backfill_legacy`,
`103_bootstrap`.

The RBAC surface is stable throughout — feature work imports from `@/lib/rbac`
and never re-implements authorization.
```
new upate or something
wtf are you reading bruh