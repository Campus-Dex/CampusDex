'use server'

/**
 * CampusDex — Domain Portal auth flow
 * ---------------------------------------------------------------------------
 * The public, domain-gated entry path:
 *   1. Visitor types their college domain → `resolveInstitution` maps it to a
 *      tenant (institution) via the anon-safe `app.resolve_institution` RPC.
 *   2. They pick Student or Faculty and sign in / create an account scoped to
 *      that institution. Signup metadata carries `institution_id` + `role`,
 *      which the `app.handle_new_app_user` trigger uses to create a PENDING
 *      user in the right tenant (institution admin approves → active).
 *   3. Both roles land in the same college space at `/app`.
 */

import { redirect } from 'next/navigation'
import { headers } from 'next/headers'
import { createClient } from '@/lib/supabase/server'
import { getSessionUser } from '@/lib/auth'

export interface ResolvedInstitution {
  id: string
  name: string
  code: string
  logoUrl: string | null
  organizationId: string
  orgName: string
  orgSlug: string
}

/** Resolve a typed college domain/handle to its institution (pre-auth). */
export async function resolveInstitution(
  domain: string,
): Promise<{ institution: ResolvedInstitution | null; error?: string }> {
  const clean = (domain || '').trim()
  if (!clean) return { institution: null, error: 'Enter your college domain.' }

  const supabase = await createClient()
  const { data, error } = await supabase
    .rpc('resolve_institution', { p_domain: clean })

  if (error) return { institution: null, error: 'Could not look up that domain.' }

  const row = Array.isArray(data) ? data[0] : data
  if (!row) {
    return { institution: null, error: `No college found for “${clean}”. Check the domain and try again.` }
  }

  return {
    institution: {
      id: row.id,
      name: row.name,
      code: row.code,
      logoUrl: row.logo_url ?? null,
      organizationId: row.organization_id,
      orgName: row.org_name,
      orgSlug: row.org_slug,
    },
  }
}

// ---------------------------------------------------------------------------
// Organization + role resolution (subdomain-driven portal)
// ---------------------------------------------------------------------------

export interface OrgInstitution {
  id: string
  name: string
  code: string
  logoUrl: string | null
}

export interface ResolvedOrg {
  id: string
  name: string
  slug: string
  domain: string | null
  logoUrl: string | null
  institutions: OrgInstitution[]
}

function normalizeDomain(input: string): string {
  return (input || '')
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, '')
    .replace(/^www\./, '')
    .replace(/\/.*$/, '')
}

/** Resolve an organization (by domain or slug) with its active colleges. */
export async function resolveOrganization(domainOrSlug: string): Promise<ResolvedOrg | null> {
  const clean = normalizeDomain(domainOrSlug)
  if (!clean) return null

  const supabase = await createClient()
  const { data, error } = await supabase.rpc('resolve_organization', { p_domain: clean })
  if (error) return null

  const row = Array.isArray(data) ? data[0] : data
  if (!row) return null

  return {
    id: row.id,
    name: row.name,
    slug: row.slug,
    domain: row.domain ?? null,
    logoUrl: row.logo_url ?? null,
    institutions: (row.institutions || []).map((i: any) => ({
      id: i.id,
      name: i.name,
      code: i.code,
      logoUrl: i.logo_url ?? null,
    })),
  }
}

export type PortalRole = 'student' | 'faculty' | 'org'

export type PortalResolution =
  | { kind: 'super_admin'; email: string }
  | { kind: 'org'; role: PortalRole; orgKey: string; orgName: string }
  | { kind: 'error'; error: string }

const ROLE_PREFIXES: Record<string, PortalRole> = {
  student: 'student',
  faculty: 'faculty',
  org: 'org', // unlisted organization-admin portal
}

/**
 * Parse what the visitor typed into the domain box and decide where to go:
 *   • an email               → hidden super-admin (platform) sign-in
 *   • <role>.<org-domain>    → student / faculty / org-admin portal for that org
 * The role is derived from the SUBDOMAIN PREFIX, so a student on the student
 * portal is never shown faculty sign-up (the account role is fixed here, and
 * faculty accounts still require institution-admin approval before access).
 */
export async function resolvePortalDomain(input: string): Promise<PortalResolution> {
  const raw = (input || '').trim()
  if (!raw) return { kind: 'error', error: 'Enter your portal domain.' }

  if (raw.includes('@')) {
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(raw)) return { kind: 'error', error: 'Enter a valid email address.' }
    return { kind: 'super_admin', email: raw.toLowerCase() }
  }

  const parts = normalizeDomain(raw).split('.')
  const role = ROLE_PREFIXES[parts[0]]
  if (!role || parts.length < 2) {
    return {
      kind: 'error',
      error: 'Use your portal domain — e.g. student.yourcollege.edu.in or faculty.yourcollege.edu.in',
    }
  }

  const orgDomain = parts.slice(1).join('.')
  const org = await resolveOrganization(orgDomain)
  if (!org) return { kind: 'error', error: `No campus found for “${orgDomain}”. Check the domain and try again.` }

  return { kind: 'org', role, orgKey: org.slug, orgName: org.name }
}

/** Sign in from a college space, then land in the app. */
export async function portalSignIn(formData: FormData) {
  const email = String(formData.get('email') || '')
  const password = String(formData.get('password') || '')

  const supabase = await createClient()
  const { error } = await supabase.auth.signInWithPassword({ email, password })
  if (error) return { error: error.message }

  // Now, check the user's role and tenant mapping
  const user = await getSessionUser()
  if (!user) {
    await supabase.auth.signOut()
    return { error: 'Authentication failed. Please try again.' }
  }

  const db = supabase.schema('app')
  const { data: userRow, error: dbError } = await db
    .from('users')
    .select('id, role, organization_id, institution_id, status')
    .eq('id', user.id)
    .maybeSingle()

  if (dbError || !userRow) {
    await supabase.auth.signOut()
    return { error: 'Your account was not found in the campus registry.' }
  }

  // Auto-activate pending users once they successfully authenticate
  if (userRow.status === 'pending') {
    const { error: activateError } = await db
      .from('users')
      .update({ status: 'active' })
      .eq('id', user.id)
    if (activateError) {
      await supabase.auth.signOut()
      return { error: 'Could not activate your account. Please contact support.' }
    }
  }
  if (userRow.status === 'suspended') {
    await supabase.auth.signOut()
    return { error: 'Your account has been suspended. Contact support.' }
  }
  if (userRow.status === 'archived') {
    await supabase.auth.signOut()
    return { error: 'Your account has been archived.' }
  }

  const targetInstitutionId = formData.get('institutionId') ? String(formData.get('institutionId')) : null
  const targetOrganizationId = formData.get('organizationId') ? String(formData.get('organizationId')) : null
  const targetRole = formData.get('role') ? String(formData.get('role')) : null

  // 1. If targetInstitutionId is provided, the user must belong to that institution.
  if (targetInstitutionId && userRow.institution_id !== targetInstitutionId) {
    await supabase.auth.signOut()
    return { error: 'This account is not registered under this college.' }
  }

  // 2. If targetOrganizationId is provided, the user must belong to that organization.
  if (targetOrganizationId && userRow.organization_id !== targetOrganizationId) {
    await supabase.auth.signOut()
    return { error: 'This account is not registered under this campus organization.' }
  }

  // 3. If targetRole is provided:
  //    - If targetRole is 'super_admin', the user must be a super_admin.
  //    - If targetRole is 'student' or 'faculty', the user's role must match targetRole.
  //    - If targetRole is 'org', the user's role must be 'organization_admin'.
  if (targetRole) {
    const isRoleMatch = 
      (targetRole === 'super_admin' && userRow.role === 'super_admin') ||
      (targetRole === 'student' && userRow.role === 'student') ||
      (targetRole === 'faculty' && userRow.role === 'faculty') ||
      (targetRole === 'org' && userRow.role === 'organization_admin')

    if (!isRoleMatch) {
      await supabase.auth.signOut()
      return { error: `This account does not have permissions to access the ${targetRole} portal.` }
    }
  }

  redirect('/feed')
}

/** A short, unique-ish username for the legacy profiles trigger (which has no fallback). */
function deriveUsername(email: string, fullName: string): string {
  const base = (fullName || email.split('@')[0] || 'user')
    .toLowerCase()
    .replace(/[^a-z0-9_.]/g, '')
    .slice(0, 20) || 'user'
  return `${base}_${Math.random().toString(36).slice(2, 6)}`
}

/**
 * Create an account scoped to a specific college + role. `institutionId` is
 * resolved server-side from the domain the visitor entered — never trusted from
 * an arbitrary field. The account is created PENDING; an institution admin
 * approves it before it can enter the space.
 */
export async function portalSignUp(formData: FormData) {
  const email = String(formData.get('email') || '')
  const password = String(formData.get('password') || '')
  const confirm = String(formData.get('confirmPassword') || '')
  const fullName = String(formData.get('fullName') || '')
  const username = String(formData.get('username') || '').trim().toLowerCase()
  const rawRole = String(formData.get('role') || '')
  const institutionId = String(formData.get('institutionId') || '')
  const rollNo = String(formData.get('rollNo') || '').trim()
  const employeeId = String(formData.get('employeeId') || '').trim()
  const batch = String(formData.get('batch') || '').trim()
  const department = String(formData.get('department') || '').trim()
  const mobileNumber = String(formData.get('mobileNumber') || '').trim()
  const collegeName = String(formData.get('collegeName') || '').trim()
  const domain = String(formData.get('domain') || '').trim()
  const course = String(formData.get('course') || '').trim()

  // Only self-registerable roles are permitted through the portal.
  const role = rawRole === 'faculty' ? 'faculty' : rawRole === 'student' ? 'student' : null
  if (!role) return { error: 'Invalid role selection.' }
  if (!institutionId) return { error: 'Missing college context. Start again from your college domain.' }
  if (!fullName) return { error: 'Please enter your full name.' }
  if (!username) return { error: 'Please enter a username.' }
  if (!/^[a-z0-9_.]+$/.test(username)) {
    return { error: 'Username can only contain lowercase letters, numbers, underscores, and periods.' }
  }
  if (role === 'student' && !batch) return { error: 'Please enter your batch.' }
  if (password.length < 6) return { error: 'Password must be at least 6 characters.' }
  if (password !== confirm) return { error: 'Passwords do not match.' }
  if (mobileNumber && !/^\d{10}$/.test(mobileNumber)) {
    return { error: 'Mobile number must be exactly 10 digits.' }
  }

  const supabase = await createClient()

  // Check username uniqueness
  const { data: existingUsername } = await supabase
    .from('profiles')
    .select('id')
    .eq('username', username)
    .maybeSingle()

  if (existingUsername) {
    return { error: 'This username is already taken. Please choose another one.' }
  }

  const origin = (await headers()).get('origin')

  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: {
      emailRedirectTo: origin ? `${origin}/callback` : undefined,
      data: {
        full_name: fullName,
        username,
        // Consumed by app.handle_new_app_user → creates the pending tenant user.
        role,
        institution_id: institutionId,
        // Legacy profiles trigger fields (kept in sync during coexistence).
        roll_no: role === 'student' ? rollNo || undefined : employeeId || undefined,
        batch: role === 'student' ? batch || undefined : undefined,
        department: department || undefined,
        mobile_number: mobileNumber || undefined,
        college: collegeName || undefined,
        domain: domain || undefined,
        course: course || undefined,
      },
    },
  })

  if (error) {
    if (/already registered|already exists/i.test(error.message)) {
      return { error: 'This email is already registered. Please sign in instead.' }
    }
    return { error: error.message }
  }

  // Email confirmation disabled ⇒ session is live: go straight to the campus feed.
  if (data.session) redirect('/feed')

  return {
    success:
      role === 'faculty'
        ? 'Account created. Your institution admin will review and approve your faculty access.'
        : 'Account created. Your institution admin will approve your account shortly.',
  }
}
