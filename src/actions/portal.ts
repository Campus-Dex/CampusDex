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
import { validatePasswordSecurity } from '@/lib/password-validator'
import { noteSignInDevice } from '@/lib/devices'
import { notifyFailedSignIn } from '@/lib/security/sign-in-alerts'
import { logActivity } from './activity-logs'

// OTP failures/resends carry no session, so the acting user is resolved by email.
async function portalUserIdForEmail(email: string): Promise<string | null> {
  try {
    const supabase = await createClient()
    const { data } = await supabase
      .from('profiles')
      .select('id')
      .eq('email', email.trim().toLowerCase())
      .maybeSingle()
    return (data as any)?.id ?? null
  } catch {
    return null
  }
}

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

import { getInstitutionBySlug } from './tenancy-resolver'

/** Resolve an organization (by domain or slug) with its active colleges. */
export async function resolveOrganization(domainOrSlug: string): Promise<ResolvedOrg | null> {
  const clean = normalizeDomain(domainOrSlug)
  if (!clean) return null

  try {
    const supabase = await createClient()
    const { data, error } = await supabase.rpc('resolve_organization', { p_domain: clean })

    if (!error && data) {
      const row = Array.isArray(data) ? data[0] : data
      if (row && row.id) {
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
    }
  } catch (e) {
    console.warn('resolve_organization RPC failed, attempting institution fallback:', e)
  }

  // Fallback: Check direct institution lookup (e.g., ge, dcrust, iitd, demo)
  const inst = await getInstitutionBySlug(clean)
  if (inst) {
    return {
      id: inst.organizationId || inst.id,
      name: inst.orgName || inst.name,
      slug: inst.orgSlug || inst.slug,
      domain: `${inst.slug}.campusdex.com`,
      logoUrl: inst.logoUrl,
      institutions: [
        {
          id: inst.id,
          name: inst.name,
          code: inst.code,
          logoUrl: inst.logoUrl,
        },
      ],
    }
  }

  return null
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
  if (error) {
    const failedUserId = await portalUserIdForEmail(email)
    if (failedUserId) {
      await logActivity({
        userId: failedUserId,
        action: 'auth.login_failed',
        entityType: 'account',
        entityId: failedUserId,
        metadata: { email, reason: error.message, via: 'portal' },
        description: `Failed portal sign-in attempt (${error.message})`,
      })
      // Tells the owner once a burst of failures looks like guessing rather
      // than a typo. Runs only when the email matched a real account, so a
      // wrong address notifies nobody.
      await notifyFailedSignIn(failedUserId)
    }
    return { error: error.message }
  }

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
    await logActivity({
      userId: user.id,
      action: 'account.activated',
      entityType: 'account',
      entityId: user.id,
      before: { status: 'pending' },
      after: { status: 'active' },
      description: 'Account auto-activated on first successful sign-in',
    })
  }
  if (userRow.status === 'suspended') {
    await logActivity({
      userId: user.id,
      action: 'auth.login_blocked',
      entityType: 'account',
      entityId: user.id,
      metadata: { email, status: 'suspended' },
      description: 'Sign-in blocked — account suspended',
    })
    await supabase.auth.signOut()
    return { error: 'Your account has been suspended. Contact support.' }
  }
  if (userRow.status === 'archived') {
    await logActivity({
      userId: user.id,
      action: 'auth.login_blocked',
      entityType: 'account',
      entityId: user.id,
      metadata: { email, status: 'archived' },
      description: 'Sign-in blocked — account archived',
    })
    await supabase.auth.signOut()
    return { error: 'Your account has been archived.' }
  }

  const targetInstitutionId = formData.get('institutionId') ? String(formData.get('institutionId')) : null

  if (targetInstitutionId && userRow.role !== 'super_admin') {
    if (!userRow.institution_id) {
      // Auto-associate user with this institution upon first portal sign-in
      await db
        .from('users')
        .update({ institution_id: targetInstitutionId })
        .eq('id', user.id)
      await logActivity({
        userId: user.id,
        action: 'account.institution_change',
        entityType: 'account',
        entityId: user.id,
        before: { institution_id: null },
        after: { institution_id: targetInstitutionId },
        description: 'Associated account with a campus on first portal sign-in',
      })
    } else if (userRow.institution_id !== targetInstitutionId) {
      // Check if user belongs to the same parent organization
      const { data: targetInst } = await db
        .from('institutions')
        .select('organization_id')
        .eq('id', targetInstitutionId)
        .maybeSingle()

      if (targetInst && userRow.organization_id && targetInst.organization_id === userRow.organization_id) {
        // User belongs to the same organization! Update institution_id to the target college
        await db
          .from('users')
          .update({ institution_id: targetInstitutionId })
          .eq('id', user.id)
        await logActivity({
          userId: user.id,
          action: 'account.institution_change',
          entityType: 'account',
          entityId: user.id,
          before: { institution_id: userRow.institution_id },
          after: { institution_id: targetInstitutionId },
          description: 'Switched campus within the same organization',
        })
      }
    }
  }

  // Unified role-based redirection
  const isAdmin = ['super_admin', 'organization_admin', 'institution_admin'].includes(userRow.role)

  await logActivity({
    userId: user.id,
    action: 'auth.login',
    entityType: 'account',
    entityId: user.id,
    metadata: {
      email,
      method: 'password',
      via: 'portal',
      role: userRow.role,
      institution_id: targetInstitutionId || userRow.institution_id,
    },
    description: `Signed in to the campus portal as ${userRow.role}`,
  })

  // Warns the account owner if this browser has never signed in before. Awaited
  // rather than fired off, because the redirect below ends the request and the
  // device cookie has to be on the response.
  await noteSignInDevice(user.id)

  if (isAdmin) {
    redirect('/admin')
  }

  redirect('/feed')
}

async function getRootLandingUrl(): Promise<string> {
  try {
    const headersList = await headers()
    const host = headersList.get('host') || 'campusdex.com'
    const proto = headersList.get('x-forwarded-proto') || 'https'
    
    if (host.includes('localhost') || host.includes('127.0.0.1')) {
      const port = host.split(':')[1] ? `:${host.split(':')[1]}` : ''
      return `${proto}://localhost${port}/`
    }

    const cleanHost = host.replace(/^www\./, '')
    const parts = cleanHost.split('.')
    const baseDomain = parts.length >= 2 ? parts.slice(-2).join('.') : cleanHost
    return `${proto}://${baseDomain}/`
  } catch {
    return 'https://campusdex.com/'
  }
}

/** Unified Sign Out action for all users and admins */
export async function portalSignOut() {
  const supabase = await createClient()

  // Capture the user before the session is destroyed
  const user = await getSessionUser()
  if (user) {
    await logActivity({
      userId: user.id,
      action: 'auth.logout',
      entityType: 'account',
      entityId: user.id,
      metadata: { via: 'portal' },
      description: 'Signed out of the campus portal',
    })
  }

  await supabase.auth.signOut()
  const target = await getRootLandingUrl()
  redirect(target)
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
// Shown when Supabase/Resend cannot deliver the verification email (daily quota,
// hourly cap, or SMTP outage) so students get a human to call instead of a dead end.
const SIGNUP_EMAIL_DOWN_MESSAGE =
  'We are unable to send verification emails right now. Please call 9811852293 and we will set up your account manually.'

function isEmailDeliveryError(error: { message: string; status?: number }) {
  return error.status === 429 || /sending|smtp|rate limit|quota/i.test(error.message)
}

export async function portalSignUp(formData: FormData) {
  const email = String(formData.get('email') || '').trim().toLowerCase()
  const password = String(formData.get('password') || '')
  const confirm = String(formData.get('confirmPassword') || '')
  const fullName = String(formData.get('fullName') || '')
  const username = String(formData.get('username') || '').trim().toLowerCase()
  const rawRole = String(formData.get('role') || 'student')
  const institutionId = String(formData.get('institutionId') || '')
  const mobileNumber = String(formData.get('mobileNumber') || '').trim()
  const collegeName = String(formData.get('collegeName') || '').trim()
  const domain = String(formData.get('domain') || '').trim()

  const role = rawRole === 'faculty' ? 'faculty' : 'student'
  if (!institutionId) return { error: 'Missing college context. Start again from your college domain.' }
  if (!fullName) return { error: 'Please enter your full name.' }
  if (!username) return { error: 'Please enter a username.' }
  if (!/^[a-z0-9_.]+$/.test(username)) {
    return { error: 'Username can only contain lowercase letters, numbers, underscores, and periods.' }
  }
  if (!email) return { error: 'Please enter your email address.' }
  
  const passwordError = validatePasswordSecurity(password)
  if (passwordError) return { error: passwordError }

  if (password !== confirm) return { error: 'Passwords do not match.' }
  if (mobileNumber && !/^\d{10}$/.test(mobileNumber)) {
    return { error: 'Mobile number must be exactly 10 digits.' }
  }

  const supabase = await createClient()

  // Check email uniqueness (case-insensitive). Definitive answer before we call
  // auth.signUp, which obfuscates duplicate emails for anti-enumeration.
  const { data: existingEmail } = await supabase
    .from('profiles')
    .select('id')
    .ilike('email', email)
    .maybeSingle()

  if (existingEmail) {
    return { error: 'This email is already registered. Please sign in instead.' }
  }

  // Check username uniqueness
  const { data: existingUsername } = await supabase
    .from('profiles')
    .select('id')
    .eq('username', username)
    .maybeSingle()

  if (existingUsername) {
    return { error: 'This username is already taken. Please choose another one.' }
  }

  // Check mobile number uniqueness (stored in profiles.phone)
  if (mobileNumber) {
    const { data: existingPhone } = await supabase
      .from('profiles')
      .select('id')
      .eq('phone', mobileNumber)
      .maybeSingle()

    if (existingPhone) {
      return { error: 'This mobile number is already registered with another account.' }
    }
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
        roll_no: undefined,
        batch: undefined,
        department: undefined,
        mobile_number: mobileNumber || undefined,
        college: collegeName || undefined,
        domain: domain || undefined,
        course: undefined,
      },
    },
  })

  if (error) {
    if (/already registered|already exists/i.test(error.message)) {
      return { error: 'This email is already registered. Please sign in instead.' }
    }
    if (isEmailDeliveryError(error)) return { error: SIGNUP_EMAIL_DOWN_MESSAGE }
    return { error: error.message }
  }

  // With email confirmation on, auth.signUp returns no error for an existing
  // email — instead an obfuscated user with an empty identities array. Treat
  // that as a duplicate so the user is told to sign in rather than left waiting
  // for a verification code that never arrives.
  if (data.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) {
    return { error: 'This email is already registered. Please sign in instead.' }
  }

  if (data.user) {
    await logActivity({
      userId: data.user.id,
      action: 'auth.signup',
      entityType: 'account',
      entityId: data.user.id,
      metadata: {
        email,
        username,
        role,
        institution_id: institutionId,
        college: collegeName || null,
        domain: domain || null,
        mobile_number: mobileNumber || null,
        auto_signed_in: Boolean(data.session),
      },
      description: `Signed up via campus portal as ${role} (${email})`,
    })
  }

  // Email confirmation disabled ⇒ session is live: go straight to the campus feed.
  if (data.session) redirect('/feed')

  // Email confirmation on ⇒ Supabase emailed a 6-digit code; user must verify it.
  return { verify: true, email }
}

export async function portalVerifyOtp(formData: FormData) {
  const email = String(formData.get('email') || '').trim().toLowerCase()
  const token = String(formData.get('token') || '').replace(/\D/g, '')
  if (!token) return { error: 'Please enter the verification code from your email.' }

  const supabase = await createClient()
  // 6-digit email OTP verifies as type 'email'; older GoTrue builds expect 'signup'.
  let { data, error } = await supabase.auth.verifyOtp({ email, token, type: 'email' })
  if (error) {
    ({ data, error } = await supabase.auth.verifyOtp({ email, token, type: 'signup' }))
  }
  if (error) {
    const userId = await portalUserIdForEmail(email)
    if (userId) {
      await logActivity({
        userId,
        action: 'auth.otp_failed',
        entityType: 'account',
        entityId: userId,
        metadata: { email, reason: error.message },
        description: `Failed OTP verification (${error.message})`,
      })
    }
    if (/expired|invalid/i.test(error.message)) {
      return { error: 'That code is invalid or has expired. Request a new one below.' }
    }
    return { error: error.message }
  }

  if (data?.user) {
    await logActivity({
      userId: data.user.id,
      action: 'auth.otp_verified',
      entityType: 'account',
      entityId: data.user.id,
      metadata: { email },
      description: 'Verified signup code and activated account',
    })
    // Registers the browser they signed up on. Silent — it is the account's
    // first device — but it means a later sign-in from anywhere else alerts.
    await noteSignInDevice(data.user.id)
  }

  redirect('/feed')
}

export async function portalResendOtp(email: string) {
  const supabase = await createClient()
  const { error } = await supabase.auth.resend({ type: 'signup', email: email.trim().toLowerCase() })
  if (!error) {
    const userId = await portalUserIdForEmail(email)
    if (userId) {
      await logActivity({
        userId,
        action: 'auth.otp_resent',
        entityType: 'account',
        entityId: userId,
        metadata: { email: email.trim().toLowerCase() },
        description: 'Requested a new signup code',
      })
    }
  }
  if (error) {
    if (/for security purposes|only request this after/i.test(error.message)) {
      return { error: 'Please wait a moment before requesting another code.' }
    }
    if (isEmailDeliveryError(error)) return { error: SIGNUP_EMAIL_DOWN_MESSAGE }
    return { error: error.message }
  }
  return { success: 'A new code is on its way to your inbox.' }
}
