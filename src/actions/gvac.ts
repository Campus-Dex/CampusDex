'use server'

/**
 * GVAC — student & shared server actions.
 *
 * Every mutation here re-derives the caller from the session and re-checks the
 * preference window server-side. The client's disabled buttons are UX; this is
 * where "the window is closed" is actually enforced, with RLS behind it.
 */

import { createClient } from '@/lib/supabase/server'
import { getSessionUser } from '@/lib/auth'
import { revalidatePath } from 'next/cache'
import { deriveStage, isSchemaMissing, isWindowOpen, REQUIRED_PREFERENCES } from '@/lib/gvac'
import type {
  GvacAllocation,
  GvacAttendanceRecord,
  GvacAttendanceSummary,
  GvacCertificate,
  GvacCourse,
  GvacResource,
  GvacSession,
  GvacSettings,
  GvacStudentContext,
  GvacSubmission,
} from '@/types/gvac'

const COURSE_SELECT = `
  *,
  coordinator:faculty_coordinator_id (id, full_name, avatar_url, department)
`

type ActionResult<T = undefined> =
  | ({ success: true } & (T extends undefined ? object : { data: T }))
  | { success: false; error: string }

function fail(error: string): { success: false; error: string } {
  return { success: false, error }
}

// ─── Reads ──────────────────────────────────────────────────────────────────

export async function getGvacSettings(): Promise<GvacSettings | null> {
  const supabase = await createClient()
  const { data } = await supabase.from('gvac_settings').select('*').eq('id', true).maybeSingle()
  return (data as GvacSettings) ?? null
}

/**
 * One round trip for the whole student shell: window state, what they
 * submitted, what they were given, and the derived journey stage.
 */
export async function getStudentContext(): Promise<GvacStudentContext> {
  const supabase = await createClient()
  const user = await getSessionUser()

  const empty: GvacStudentContext = {
    settings: null,
    submission: null,
    allocation: null,
    stage: 'window_closed',
    availableCourses: 0,
    canEditPreferences: false,
  }
  if (!user) return empty

  const [settingsRes, submissionRes, allocationRes, courseCountRes] = await Promise.all([
    supabase.from('gvac_settings').select('*').eq('id', true).maybeSingle(),
    supabase
      .from('gvac_preference_submissions')
      .select(`*, choices:gvac_preference_choices (id, rank, course_id, course:course_id (${COURSE_SELECT}))`)
      .eq('student_id', user.id)
      .maybeSingle(),
    supabase
      .from('gvac_allocations')
      .select(`*, course:course_id (${COURSE_SELECT}), allocator:allocated_by (id, full_name)`)
      .eq('student_id', user.id)
      .maybeSingle(),
    supabase
      .from('gvac_courses')
      .select('id', { count: 'exact', head: true })
      .in('status', ['open', 'closed', 'allocating', 'active']),
  ])

  const settings = (settingsRes.data as GvacSettings) ?? null
  const submission = (submissionRes.data as GvacSubmission) ?? null
  const allocation = (allocationRes.data as GvacAllocation) ?? null

  if (submission?.choices) {
    submission.choices.sort((a, b) => a.rank - b.rank)
  }

  const windowOpen = isWindowOpen(settings)
  const holdsSeat = Boolean(allocation && allocation.status !== 'rejected')

  return {
    settings,
    submission,
    allocation,
    stage: deriveStage(settings, submission, allocation),
    availableCourses: courseCountRes.count ?? 0,
    canEditPreferences: windowOpen && !holdsSeat && settings?.allow_preference_edit !== false,
  }
}

export interface CourseFilters {
  search?: string
  category?: string
  department?: string
  /** Admin-only: include drafts. Ignored for students by RLS anyway. */
  includeDrafts?: boolean
}

/** Courses a student may rank — anything an admin has published. */
export async function listGvacCourses(filters: CourseFilters = {}): Promise<GvacCourse[]> {
  const supabase = await createClient()

  let query = supabase.from('gvac_courses').select(COURSE_SELECT)

  if (!filters.includeDrafts) {
    query = query.in('status', ['open', 'closed', 'allocating', 'active'])
  }
  if (filters.category && filters.category !== 'all') {
    query = query.eq('category', filters.category)
  }
  if (filters.department && filters.department !== 'all') {
    query = query.eq('department', filters.department)
  }
  if (filters.search?.trim()) {
    const term = filters.search.trim().replace(/[%,()]/g, '')
    query = query.or(`title.ilike.%${term}%,code.ilike.%${term}%,category.ilike.%${term}%`)
  }

  const { data, error } = await query.order('title', { ascending: true })
  if (error) {
    // An unapplied migration is a setup state, not a fault — the pages render
    // a provisioning notice for it. Only log genuine query failures.
    if (!isSchemaMissing(error)) console.error('[gvac] listGvacCourses', error.message)
    return []
  }
  return (data ?? []) as GvacCourse[]
}

// ─── Preference submission ──────────────────────────────────────────────────

/**
 * Replace the caller's ranked preferences with `courseIds` (index 0 = rank 1).
 *
 * Rejects anything that isn't exactly the required count, contains duplicates,
 * or names a course that isn't open. The choices are rewritten wholesale
 * instead of diffed — a partial rank set is never a valid intermediate state.
 */
export async function submitPreferences(courseIds: string[]): Promise<ActionResult<{ submissionId: string }>> {
  const supabase = await createClient()
  const user = await getSessionUser()
  if (!user) return fail('You must be signed in to submit preferences.')

  const { data: settingsRow } = await supabase.from('gvac_settings').select('*').eq('id', true).maybeSingle()
  const settings = settingsRow as GvacSettings | null
  const required = settings?.required_preferences ?? REQUIRED_PREFERENCES

  if (!isWindowOpen(settings)) {
    return fail('The preference window is closed. Submissions are no longer accepted.')
  }

  const ids = courseIds.filter(Boolean)
  if (ids.length !== required) {
    return fail(`Select exactly ${required} preferences — you selected ${ids.length}.`)
  }
  if (new Set(ids).size !== ids.length) {
    return fail('The same course cannot be chosen twice.')
  }

  // An allocated student editing preferences would silently do nothing, so
  // refuse loudly instead.
  const { data: existingAllocation } = await supabase
    .from('gvac_allocations')
    .select('id, status')
    .eq('student_id', user.id)
    .maybeSingle()
  if (existingAllocation && existingAllocation.status !== 'rejected') {
    return fail('Your course has already been allocated — preferences can no longer be changed.')
  }

  const { data: courses } = await supabase
    .from('gvac_courses')
    .select('id, status')
    .in('id', ids)
  const openIds = new Set((courses ?? []).filter((c: any) => c.status !== 'draft' && c.status !== 'archived').map((c: any) => c.id))
  if (openIds.size !== ids.length) {
    return fail('One or more selected courses are no longer available. Refresh and try again.')
  }

  const { data: profile } = await supabase
    .from('profiles')
    .select('department, semester, batch')
    .eq('id', user.id)
    .maybeSingle()

  const { data: submission, error: subError } = await (supabase.from('gvac_preference_submissions') as any)
    .upsert(
      {
        student_id: user.id,
        department: profile?.department ?? null,
        semester: profile?.semester ?? null,
        batch: profile?.batch ?? null,
        status: 'submitted',
        submitted_at: new Date().toISOString(),
      },
      { onConflict: 'student_id' }
    )
    .select('id')
    .single()

  if (subError || !submission) {
    console.error('[gvac] submitPreferences upsert', subError?.message)
    return fail('Could not save your submission. Please try again.')
  }

  // Rank uniqueness is a DB constraint; clear first so a reorder can't collide
  // with the rows it is replacing.
  const { error: clearError } = await supabase
    .from('gvac_preference_choices')
    .delete()
    .eq('submission_id', submission.id)
  if (clearError) {
    console.error('[gvac] submitPreferences clear', clearError.message)
    return fail('Could not update your preferences. Please try again.')
  }

  const { error: insertError } = await (supabase.from('gvac_preference_choices') as any).insert(
    ids.map((courseId, index) => ({
      submission_id: submission.id,
      course_id: courseId,
      rank: index + 1,
    }))
  )
  if (insertError) {
    console.error('[gvac] submitPreferences insert', insertError.message)
    return fail('Could not save your preference order. Please try again.')
  }

  await (supabase.from('notifications') as any).insert({
    user_id: user.id,
    type: 'gvac_preference',
    title: 'Preferences submitted',
    message: `Your ${required} GVAC course preferences were recorded. Allocation is pending review.`,
    link: '/gvac/preferences',
  })

  revalidatePath('/gvac')
  revalidatePath('/gvac/preferences')
  return { success: true, data: { submissionId: submission.id } }
}

/** Withdraw a submission while the window is still open. */
export async function withdrawPreferences(): Promise<ActionResult> {
  const supabase = await createClient()
  const user = await getSessionUser()
  if (!user) return fail('You must be signed in.')

  const { data: settingsRow } = await supabase.from('gvac_settings').select('*').eq('id', true).maybeSingle()
  if (!isWindowOpen(settingsRow as GvacSettings)) {
    return fail('The preference window is closed — submissions can no longer be withdrawn.')
  }

  const { data: allocation } = await supabase
    .from('gvac_allocations')
    .select('id, status')
    .eq('student_id', user.id)
    .maybeSingle()
  if (allocation && allocation.status !== 'rejected') {
    return fail('Your course has already been allocated.')
  }

  const { error } = await supabase.from('gvac_preference_submissions').delete().eq('student_id', user.id)
  if (error) return fail('Could not withdraw your submission.')

  revalidatePath('/gvac')
  revalidatePath('/gvac/preferences')
  return { success: true }
}

// ─── Post-allocation surfaces ───────────────────────────────────────────────

/** The allocated course, or null before allocation. */
export async function getMyAllocation(): Promise<GvacAllocation | null> {
  const supabase = await createClient()
  const user = await getSessionUser()
  if (!user) return null

  const { data } = await supabase
    .from('gvac_allocations')
    .select(`*, course:course_id (${COURSE_SELECT}), allocator:allocated_by (id, full_name)`)
    .eq('student_id', user.id)
    .maybeSingle()
  return (data as GvacAllocation) ?? null
}

export interface StudentAttendanceView {
  summary: GvacAttendanceSummary
  records: (GvacAttendanceRecord & { session: GvacSession })[]
  sessions: GvacSession[]
}

/**
 * Attendance is read-only for students and only exists once a seat is held —
 * an unallocated caller gets an empty view rather than someone else's data.
 */
export async function getMyAttendance(): Promise<StudentAttendanceView> {
  const empty: StudentAttendanceView = {
    summary: { total: 0, present: 0, absent: 0, percentage: 0 },
    records: [],
    sessions: [],
  }

  const supabase = await createClient()
  const user = await getSessionUser()
  if (!user) return empty

  const { data: allocation } = await supabase
    .from('gvac_allocations')
    .select('course_id, status')
    .eq('student_id', user.id)
    .maybeSingle()
  if (!allocation?.course_id || !['allocated', 'completed'].includes(allocation.status)) return empty

  const [recordsRes, sessionsRes] = await Promise.all([
    supabase
      .from('gvac_attendance')
      .select('*, session:session_id (*)')
      .eq('student_id', user.id)
      .eq('course_id', allocation.course_id),
    supabase
      .from('gvac_sessions')
      .select('*')
      .eq('course_id', allocation.course_id)
      .order('session_date', { ascending: false }),
  ])

  const records = ((recordsRes.data ?? []) as (GvacAttendanceRecord & { session: GvacSession })[]).sort(
    (a, b) => (b.session?.session_date ?? '').localeCompare(a.session?.session_date ?? '')
  )

  const present = records.filter((r) => r.status === 'present' || r.status === 'late').length
  const absent = records.filter((r) => r.status === 'absent').length
  const total = records.length

  return {
    summary: {
      total,
      present,
      absent,
      percentage: total ? Math.round((present / total) * 100) : 0,
    },
    records,
    sessions: (sessionsRes.data ?? []) as GvacSession[],
  }
}

/** Course resources — RLS returns nothing unless the caller is allocated. */
export async function getMyResources(): Promise<{ course: GvacCourse | null; resources: GvacResource[] }> {
  const supabase = await createClient()
  const user = await getSessionUser()
  if (!user) return { course: null, resources: [] }

  const { data: allocation } = await supabase
    .from('gvac_allocations')
    .select(`course_id, status, course:course_id (${COURSE_SELECT})`)
    .eq('student_id', user.id)
    .maybeSingle()

  if (!allocation?.course_id || !['allocated', 'completed'].includes(allocation.status)) {
    return { course: null, resources: [] }
  }

  const { data } = await supabase
    .from('gvac_resources')
    .select('*')
    .eq('course_id', allocation.course_id)
    .order('created_at', { ascending: false })

  return {
    course: (allocation as any).course as GvacCourse,
    resources: (data ?? []) as GvacResource[],
  }
}

export async function getMyCertificates(): Promise<GvacCertificate[]> {
  const supabase = await createClient()
  const user = await getSessionUser()
  if (!user) return []

  const { data } = await supabase
    .from('gvac_certificates')
    .select('*, course:course_id (id, title, code, duration_weeks), student:student_id (id, full_name, roll_no, department, course)')
    .eq('student_id', user.id)
    .order('completion_date', { ascending: false })

  return (data ?? []) as GvacCertificate[]
}

/** Recent GVAC notifications for the dashboard feed. */
export async function getGvacNotifications(limit = 6) {
  const supabase = await createClient()
  const user = await getSessionUser()
  if (!user) return []

  const { data } = await supabase
    .from('notifications')
    .select('*')
    .eq('user_id', user.id)
    .like('type', 'gvac%')
    .order('created_at', { ascending: false })
    .limit(limit)

  return data ?? []
}
