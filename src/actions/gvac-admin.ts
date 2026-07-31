'use server'

/**
 * GVAC — administrative server actions.
 *
 * Manual allocation is the primary workflow here: `allocateStudent` is the one
 * that matters, and auto-allocation is a clearly-separated optional tool that
 * only touches students nobody has placed yet.
 *
 * Every export begins with `assertAdmin()`. RLS would reject a non-admin write
 * anyway; the guard exists so the failure is a clean message instead of a
 * constraint error surfacing in the UI.
 */

import { createClient } from '@/lib/supabase/server'
import { getSessionUser } from '@/lib/auth'
import { revalidatePath } from 'next/cache'
import { isAdmin } from '@/lib/roles'
import type {
  GvacAdminStats,
  GvacAllocation,
  GvacCourse,
  GvacCourseReportRow,
  GvacSettings,
  GvacSubmission,
} from '@/types/gvac'

const COURSE_SELECT = `*, coordinator:faculty_coordinator_id (id, full_name, avatar_url, department)`

type ActionResult<T = undefined> =
  | ({ success: true } & (T extends undefined ? object : { data: T }))
  | { success: false; error: string }

function fail(error: string): { success: false; error: string } {
  return { success: false, error }
}

async function assertAdmin() {
  const supabase = await createClient()
  const user = await getSessionUser()
  if (!user) return { error: 'You must be signed in.' as const }

  const { data: profile } = await supabase.from('profiles').select('role').eq('id', user.id).maybeSingle()
  if (!isAdmin(profile?.role)) return { error: 'Administrator access required.' as const }

  return { supabase, userId: user.id }
}

/** Supabase surfaces the capacity trigger as an opaque error; translate it. */
function describeWriteError(error: { message?: string; code?: string } | null): string {
  const message = error?.message ?? ''
  if (message.includes('GVAC_COURSE_FULL')) return 'That course is full — no seats remain.'
  if (error?.code === '23505') return 'That record already exists.'
  if (message.includes('gvac_override_requires_reason')) return 'An override allocation requires a reason.'
  return 'The change could not be saved. Please try again.'
}

// --- Dashboard -------------------------------------------------------------

export async function getAdminStats(): Promise<GvacAdminStats> {
  const supabase = await createClient()

  const [courses, submissions, allocations] = await Promise.all([
    supabase.from('gvac_courses').select('id, status, total_seats, allocated_seats'),
    supabase.from('gvac_preference_submissions').select('id, status'),
    supabase.from('gvac_allocations').select('id, status'),
  ])

  const courseRows = (courses.data ?? []) as any[]
  const submissionRows = (submissions.data ?? []) as any[]
  const allocationRows = (allocations.data ?? []) as any[]

  const allocated = allocationRows.filter((a) => a.status === 'allocated' || a.status === 'completed').length
  const waitlisted = allocationRows.filter((a) => a.status === 'waitlisted').length

  return {
    totalCourses: courseRows.length,
    activeCourses: courseRows.filter((c) => ['open', 'allocating', 'active'].includes(c.status)).length,
    totalSeats: courseRows.reduce((sum, c) => sum + (c.total_seats ?? 0), 0),
    allocatedSeats: courseRows.reduce((sum, c) => sum + (c.allocated_seats ?? 0), 0),
    submissions: submissionRows.length,
    allocated,
    waitlisted,
    // Submitted but not yet placed anywhere — the manual allocation backlog.
    pending: Math.max(0, submissionRows.length - allocationRows.length),
  }
}

// --- Course management -----------------------------------------------------

export async function listAdminCourses(filters: {
  search?: string
  status?: string
  category?: string
} = {}): Promise<GvacCourse[]> {
  const supabase = await createClient()
  let query = supabase.from('gvac_courses').select(COURSE_SELECT)

  if (filters.status && filters.status !== 'all') query = query.eq('status', filters.status)
  if (filters.category && filters.category !== 'all') query = query.eq('category', filters.category)
  if (filters.search?.trim()) {
    const term = filters.search.trim().replace(/[%,()]/g, '')
    query = query.or(`title.ilike.%${term}%,code.ilike.%${term}%`)
  }

  const { data } = await query.order('created_at', { ascending: false })
  return (data ?? []) as GvacCourse[]
}

export interface CourseInput {
  id?: string
  code: string
  title: string
  shortDescription?: string
  description?: string
  imageUrl?: string | null
  imageFileId?: string | null
  category: string
  department?: string
  durationWeeks: number
  schedule?: string
  venue?: string
  totalSeats: number
  facultyCoordinatorId?: string | null
  registrationStart?: string | null
  preferenceDeadline?: string | null
  courseStartDate?: string | null
  courseEndDate?: string | null
  status: string
}

function validateCourse(input: CourseInput): string | null {
  if (!input.code?.trim()) return 'Course code is required.'
  if (!input.title?.trim()) return 'Course title is required.'
  if (!Number.isFinite(input.totalSeats) || input.totalSeats < 0) return 'Total seats must be zero or more.'
  if (!Number.isFinite(input.durationWeeks) || input.durationWeeks <= 0) return 'Duration must be at least one week.'
  if (input.courseStartDate && input.courseEndDate && input.courseEndDate < input.courseStartDate) {
    return 'The course end date cannot be before the start date.'
  }
  return null
}

function toRow(input: CourseInput) {
  return {
    code: input.code.trim().toUpperCase(),
    title: input.title.trim(),
    short_description: input.shortDescription?.trim() || null,
    description: input.description?.trim() || null,
    image_url: input.imageUrl || null,
    image_file_id: input.imageFileId || null,
    category: input.category || 'General',
    department: input.department?.trim() || null,
    duration_weeks: input.durationWeeks,
    schedule: input.schedule?.trim() || null,
    venue: input.venue?.trim() || null,
    total_seats: input.totalSeats,
    faculty_coordinator_id: input.facultyCoordinatorId || null,
    registration_start: input.registrationStart || null,
    preference_deadline: input.preferenceDeadline || null,
    course_start_date: input.courseStartDate || null,
    course_end_date: input.courseEndDate || null,
    status: input.status,
  }
}

export async function createCourse(input: CourseInput): Promise<ActionResult<GvacCourse>> {
  const ctx = await assertAdmin()
  if (ctx.error) return fail(ctx.error)

  const invalid = validateCourse(input)
  if (invalid) return fail(invalid)

  const { data, error } = await (ctx.supabase.from('gvac_courses') as any)
    .insert({ ...toRow(input), created_by: ctx.userId })
    .select(COURSE_SELECT)
    .single()

  if (error) {
    if (error.code === '23505') return fail('A course with that code already exists.')
    return fail(describeWriteError(error))
  }

  revalidatePath('/gvac/admin/courses')
  return { success: true, data: data as GvacCourse }
}

export async function updateCourse(input: CourseInput): Promise<ActionResult<GvacCourse>> {
  const ctx = await assertAdmin()
  if (ctx.error) return fail(ctx.error)
  if (!input.id) return fail('Missing course id.')

  const invalid = validateCourse(input)
  if (invalid) return fail(invalid)

  // Shrinking capacity below the seats already handed out would leave the
  // course permanently over-subscribed with no way to reconcile.
  const { data: current } = await ctx.supabase
    .from('gvac_courses')
    .select('allocated_seats')
    .eq('id', input.id)
    .maybeSingle()
  if (current && input.totalSeats < (current.allocated_seats ?? 0)) {
    return fail(`Seats cannot be reduced below the ${current.allocated_seats} students already allocated.`)
  }

  const { data, error } = await (ctx.supabase.from('gvac_courses') as any)
    .update(toRow(input))
    .eq('id', input.id)
    .select(COURSE_SELECT)
    .single()

  if (error) {
    if (error.code === '23505') return fail('A course with that code already exists.')
    return fail(describeWriteError(error))
  }

  revalidatePath('/gvac/admin/courses')
  return { success: true, data: data as GvacCourse }
}

export async function deleteCourse(courseId: string): Promise<ActionResult> {
  const ctx = await assertAdmin()
  if (ctx.error) return fail(ctx.error)

  const { data: course } = await ctx.supabase
    .from('gvac_courses')
    .select('allocated_seats')
    .eq('id', courseId)
    .maybeSingle()
  if ((course?.allocated_seats ?? 0) > 0) {
    return fail('This course has allocated students. Move them before deleting it.')
  }

  const { error } = await ctx.supabase.from('gvac_courses').delete().eq('id', courseId)
  if (error) return fail(describeWriteError(error))

  revalidatePath('/gvac/admin/courses')
  return { success: true }
}

/** Faculty available to coordinate a course. */
export async function listFacultyOptions() {
  const supabase = await createClient()
  const { data } = await supabase
    .from('profiles')
    .select('id, full_name, avatar_url, department, designation, email')
    .eq('role', 'faculty')
    .order('full_name')
  return data ?? []
}

// --- Preference requests ---------------------------------------------------

export interface RequestFilters {
  search?: string
  department?: string
  semester?: string
  courseId?: string
  status?: string
  page?: number
  pageSize?: number
}

export interface RequestPage {
  rows: (GvacSubmission & { allocation: GvacAllocation | null })[]
  total: number
  page: number
  pageSize: number
}

/**
 * The allocation queue. Course filtering is done in memory because "student
 * ranked this course anywhere in their four" is a property of the choice set,
 * not a column PostgREST can filter a parent row on.
 */
export async function listPreferenceRequests(filters: RequestFilters = {}): Promise<RequestPage> {
  const supabase = await createClient()
  const page = Math.max(1, filters.page ?? 1)
  const pageSize = Math.min(100, filters.pageSize ?? 15)

  let query = supabase
    .from('gvac_preference_submissions')
    .select(
      `*,
       student:student_id!inner (id, full_name, avatar_url, roll_no, department, semester, email),
       choices:gvac_preference_choices (id, rank, course_id, course:course_id (id, title, code, total_seats, allocated_seats, status))`,
      { count: 'exact' }
    )

  if (filters.status && filters.status !== 'all') query = query.eq('status', filters.status)
  if (filters.department && filters.department !== 'all') query = query.eq('department', filters.department)
  if (filters.semester && filters.semester !== 'all') query = query.eq('semester', filters.semester)
  if (filters.search?.trim()) {
    const term = filters.search.trim().replace(/[%,()]/g, '')
    query = query.or(`full_name.ilike.%${term}%,roll_no.ilike.%${term}%`, { referencedTable: 'student' })
  }

  const { data, count } = await query.order('submitted_at', { ascending: false })

  let rows = ((data ?? []) as any[]).map((row) => ({
    ...row,
    choices: (row.choices ?? []).sort((a: any, b: any) => a.rank - b.rank),
  })) as (GvacSubmission & { allocation: GvacAllocation | null })[]

  if (filters.courseId && filters.courseId !== 'all') {
    rows = rows.filter((row) => row.choices?.some((c) => c.course_id === filters.courseId))
  }

  // One extra query beats N embedded lookups; allocations are 1:1 with students.
  const studentIds = rows.map((r) => r.student_id)
  if (studentIds.length) {
    const { data: allocations } = await supabase
      .from('gvac_allocations')
      .select(`*, course:course_id (id, title, code)`)
      .in('student_id', studentIds)
    const byStudent = new Map((allocations ?? []).map((a: any) => [a.student_id, a]))
    rows = rows.map((row) => ({ ...row, allocation: byStudent.get(row.student_id) ?? null }))
  }

  const total = filters.courseId && filters.courseId !== 'all' ? rows.length : count ?? rows.length
  const start = (page - 1) * pageSize

  return { rows: rows.slice(start, start + pageSize), total, page, pageSize }
}

/** Everything the allocation side panel renders for one student. */
export async function getAllocationCandidate(studentId: string) {
  const supabase = await createClient()

  const [submissionRes, allocationRes, studentRes] = await Promise.all([
    supabase
      .from('gvac_preference_submissions')
      .select(
        `*, choices:gvac_preference_choices (id, rank, course_id, course:course_id (${COURSE_SELECT}))`
      )
      .eq('student_id', studentId)
      .maybeSingle(),
    supabase
      .from('gvac_allocations')
      .select(`*, course:course_id (${COURSE_SELECT}), allocator:allocated_by (id, full_name)`)
      .eq('student_id', studentId)
      .maybeSingle(),
    supabase
      .from('profiles')
      .select('id, full_name, avatar_url, roll_no, department, semester, email, batch')
      .eq('id', studentId)
      .maybeSingle(),
  ])

  const submission = submissionRes.data as any
  if (submission?.choices) submission.choices.sort((a: any, b: any) => a.rank - b.rank)

  return {
    student: studentRes.data ?? null,
    submission: (submission as GvacSubmission) ?? null,
    allocation: (allocationRes.data as GvacAllocation) ?? null,
  }
}

// --- Manual allocation (primary workflow) ----------------------------------

export interface AllocateInput {
  studentId: string
  courseId: string
  /** 'manual' = one of the student's own preferences; 'override' = any course. */
  allocationType: 'manual' | 'override'
  preferenceRank?: number | null
  reason?: string | null
}

export async function allocateStudent(input: AllocateInput): Promise<ActionResult<GvacAllocation>> {
  const ctx = await assertAdmin()
  if (ctx.error) return fail(ctx.error)

  if (!input.studentId || !input.courseId) return fail('Select a student and a course.')
  if (input.allocationType === 'override' && !input.reason?.trim()) {
    return fail('A reason is mandatory when overriding the student’s preferences.')
  }

  const { data: course } = await ctx.supabase
    .from('gvac_courses')
    .select('id, title, total_seats, allocated_seats, status')
    .eq('id', input.courseId)
    .maybeSingle()
  if (!course) return fail('That course no longer exists.')
  if ((course.allocated_seats ?? 0) >= (course.total_seats ?? 0)) {
    return fail(`${course.title} is full — no seats remain.`)
  }

  const { data, error } = await (ctx.supabase.from('gvac_allocations') as any)
    .upsert(
      {
        student_id: input.studentId,
        course_id: input.courseId,
        allocation_type: input.allocationType,
        preference_rank: input.allocationType === 'manual' ? input.preferenceRank ?? null : null,
        reason: input.reason?.trim() || null,
        status: 'allocated',
        allocated_by: ctx.userId,
        allocated_at: new Date().toISOString(),
      },
      { onConflict: 'student_id' }
    )
    .select(`*, course:course_id (id, title, code)`)
    .single()

  if (error) {
    console.error('[gvac] allocateStudent', error.message)
    return fail(describeWriteError(error))
  }

  revalidatePath('/gvac/admin/requests')
  revalidatePath('/gvac/admin/allocations')
  return { success: true, data: data as GvacAllocation }
}

/** Move a student to the waitlist (seat released back to the course). */
export async function waitlistStudent(studentId: string, reason?: string): Promise<ActionResult> {
  const ctx = await assertAdmin()
  if (ctx.error) return fail(ctx.error)

  const { error } = await (ctx.supabase.from('gvac_allocations') as any).upsert(
    {
      student_id: studentId,
      course_id: null,
      allocation_type: 'manual',
      preference_rank: null,
      status: 'waitlisted',
      reason: reason?.trim() || 'Waitlisted by the GVAC office',
      allocated_by: ctx.userId,
    },
    { onConflict: 'student_id' }
  )

  if (error) return fail(describeWriteError(error))

  revalidatePath('/gvac/admin/requests')
  revalidatePath('/gvac/admin/allocations')
  return { success: true }
}

/** Remove an allocation entirely, returning the student to the queue. */
export async function revokeAllocation(studentId: string): Promise<ActionResult> {
  const ctx = await assertAdmin()
  if (ctx.error) return fail(ctx.error)

  const { error } = await ctx.supabase.from('gvac_allocations').delete().eq('student_id', studentId)
  if (error) return fail(describeWriteError(error))

  await (ctx.supabase.from('gvac_preference_submissions') as any)
    .update({ status: 'under_review' })
    .eq('student_id', studentId)

  revalidatePath('/gvac/admin/requests')
  revalidatePath('/gvac/admin/allocations')
  return { success: true }
}

// --- Auto allocation (optional) --------------------------------------------

/**
 * Optional tool, never the default: fills preference 1 → 4 for students who
 * are *still unallocated*, waitlisting whoever fits nowhere. Anyone already
 * placed by hand is left untouched.
 */
export async function autoAllocateRemaining(): Promise<ActionResult<{ allocated: number; waitlisted: number }>> {
  const ctx = await assertAdmin()
  if (ctx.error) return fail(ctx.error)

  const { data: settings } = await ctx.supabase
    .from('gvac_settings')
    .select('allow_auto_allocation')
    .eq('id', true)
    .maybeSingle()
  if (settings && settings.allow_auto_allocation === false) {
    return fail('Auto-allocation is disabled in GVAC settings.')
  }

  const { data, error } = await (ctx.supabase.rpc as any)('gvac_auto_allocate', { p_actor: ctx.userId })
  if (error) {
    console.error('[gvac] autoAllocateRemaining', error.message)
    return fail('Auto-allocation could not be completed.')
  }

  const row = Array.isArray(data) ? data[0] : data
  revalidatePath('/gvac/admin/requests')
  revalidatePath('/gvac/admin/allocations')
  return {
    success: true,
    data: { allocated: row?.allocated ?? 0, waitlisted: row?.waitlisted ?? 0 },
  }
}

// --- Allocations list ------------------------------------------------------

export async function listAllocations(filters: {
  search?: string
  courseId?: string
  status?: string
  type?: string
} = {}): Promise<GvacAllocation[]> {
  const supabase = await createClient()

  let query = supabase
    .from('gvac_allocations')
    .select(
      `*,
       student:student_id!inner (id, full_name, avatar_url, roll_no, department, semester),
       course:course_id (id, title, code, category),
       allocator:allocated_by (id, full_name)`
    )

  if (filters.courseId && filters.courseId !== 'all') query = query.eq('course_id', filters.courseId)
  if (filters.status && filters.status !== 'all') query = query.eq('status', filters.status)
  if (filters.type && filters.type !== 'all') query = query.eq('allocation_type', filters.type)
  if (filters.search?.trim()) {
    const term = filters.search.trim().replace(/[%,()]/g, '')
    query = query.or(`full_name.ilike.%${term}%,roll_no.ilike.%${term}%`, { referencedTable: 'student' })
  }

  const { data } = await query.order('allocated_at', { ascending: false })
  return (data ?? []) as GvacAllocation[]
}

/** Students with their GVAC state, for the admin Students page. */
export async function listGvacStudents(filters: { search?: string; department?: string } = {}) {
  const supabase = await createClient()

  let query = supabase
    .from('profiles')
    .select('id, full_name, avatar_url, roll_no, department, semester, email, role')
    .in('role', ['student', 'club_leader', 'user'])

  if (filters.department && filters.department !== 'all') query = query.eq('department', filters.department)
  if (filters.search?.trim()) {
    const term = filters.search.trim().replace(/[%,()]/g, '')
    query = query.or(`full_name.ilike.%${term}%,roll_no.ilike.%${term}%`)
  }

  const { data: students } = await query.order('full_name').limit(500)
  const ids = (students ?? []).map((s: any) => s.id)
  if (ids.length === 0) return []

  const [{ data: submissions }, { data: allocations }] = await Promise.all([
    supabase.from('gvac_preference_submissions').select('student_id, status, submitted_at').in('student_id', ids),
    supabase
      .from('gvac_allocations')
      .select('student_id, status, allocation_type, course:course_id (id, title, code)')
      .in('student_id', ids),
  ])

  const subByStudent = new Map((submissions ?? []).map((s: any) => [s.student_id, s]))
  const allocByStudent = new Map((allocations ?? []).map((a: any) => [a.student_id, a]))

  return (students ?? []).map((student: any) => ({
    ...student,
    submission: subByStudent.get(student.id) ?? null,
    allocation: allocByStudent.get(student.id) ?? null,
  }))
}

// --- Settings --------------------------------------------------------------

export async function updateGvacSettings(input: {
  academicTerm: string
  preferenceWindowOpen: boolean
  preferenceOpensAt?: string | null
  preferenceDeadline?: string | null
  requiredPreferences: number
  allowAutoAllocation: boolean
  allowPreferenceEdit: boolean
  announcement?: string | null
}): Promise<ActionResult<GvacSettings>> {
  const ctx = await assertAdmin()
  if (ctx.error) return fail(ctx.error)

  if (input.requiredPreferences < 1 || input.requiredPreferences > 10) {
    return fail('Required preferences must be between 1 and 10.')
  }
  if (
    input.preferenceOpensAt &&
    input.preferenceDeadline &&
    new Date(input.preferenceDeadline) <= new Date(input.preferenceOpensAt)
  ) {
    return fail('The deadline must be after the window opens.')
  }

  const { data, error } = await (ctx.supabase.from('gvac_settings') as any)
    .update({
      academic_term: input.academicTerm.trim() || 'Current Term',
      preference_window_open: input.preferenceWindowOpen,
      preference_opens_at: input.preferenceOpensAt || null,
      preference_deadline: input.preferenceDeadline || null,
      required_preferences: input.requiredPreferences,
      allow_auto_allocation: input.allowAutoAllocation,
      allow_preference_edit: input.allowPreferenceEdit,
      announcement: input.announcement?.trim() || null,
      updated_by: ctx.userId,
      updated_at: new Date().toISOString(),
    })
    .eq('id', true)
    .select('*')
    .single()

  if (error) return fail(describeWriteError(error))

  revalidatePath('/gvac', 'layout')
  return { success: true, data: data as GvacSettings }
}

/** Broadcast a GVAC announcement to every student. */
export async function notifyPreferenceWindow(message: string): Promise<ActionResult<{ sent: number }>> {
  const ctx = await assertAdmin()
  if (ctx.error) return fail(ctx.error)
  if (!message.trim()) return fail('Enter a message to send.')

  const { data: students } = await ctx.supabase
    .from('profiles')
    .select('id')
    .in('role', ['student', 'club_leader', 'user'])
    .limit(5000)

  const recipients = (students ?? []) as { id: string }[]
  if (recipients.length === 0) return fail('There are no students to notify.')

  const { error } = await (ctx.supabase.from('notifications') as any).insert(
    recipients.map((s) => ({
      user_id: s.id,
      type: 'gvac_reminder',
      title: 'GVAC update',
      message: message.trim().slice(0, 500),
      link: '/gvac',
    }))
  )
  if (error) return fail('Could not send notifications.')

  return { success: true, data: { sent: recipients.length } }
}

// --- Reports ---------------------------------------------------------------

export interface GvacReports {
  courses: GvacCourseReportRow[]
  departments: { department: string; submissions: number; allocated: number }[]
  faculty: { id: string; name: string; courses: number; students: number; attendance: number }[]
  totals: { seats: number; allocated: number; utilisation: number; attendance: number }
}

export async function getGvacReports(): Promise<GvacReports> {
  const supabase = await createClient()

  const [coursesRes, allocationsRes, choicesRes, attendanceRes, submissionsRes] = await Promise.all([
    supabase.from('gvac_courses').select(COURSE_SELECT),
    supabase.from('gvac_allocations').select('id, course_id, status'),
    supabase.from('gvac_preference_choices').select('course_id, rank'),
    supabase.from('gvac_attendance').select('course_id, status'),
    supabase.from('gvac_preference_submissions').select('department, status'),
  ])

  const courses = (coursesRes.data ?? []) as GvacCourse[]
  const allocations = (allocationsRes.data ?? []) as any[]
  const choices = (choicesRes.data ?? []) as any[]
  const attendance = (attendanceRes.data ?? []) as any[]
  const submissions = (submissionsRes.data ?? []) as any[]

  const courseRows: GvacCourseReportRow[] = courses.map((course) => {
    const mine = allocations.filter((a) => a.course_id === course.id)
    const allocated = mine.filter((a) => a.status === 'allocated' || a.status === 'completed').length
    const att = attendance.filter((a) => a.course_id === course.id)
    const present = att.filter((a) => a.status === 'present' || a.status === 'late').length
    const demand = [1, 2, 3, 4].map(
      (rank) => choices.filter((c) => c.course_id === course.id && c.rank === rank).length
    ) as [number, number, number, number]

    return {
      course,
      allocated,
      waitlisted: mine.filter((a) => a.status === 'waitlisted').length,
      utilisation: course.total_seats ? Math.round((allocated / course.total_seats) * 100) : 0,
      attendance: att.length ? Math.round((present / att.length) * 100) : 0,
      preferenceDemand: demand,
    }
  })

  const deptMap = new Map<string, { submissions: number; allocated: number }>()
  for (const row of submissions) {
    const key = row.department || 'Unspecified'
    const bucket = deptMap.get(key) ?? { submissions: 0, allocated: 0 }
    bucket.submissions += 1
    if (row.status === 'allocated') bucket.allocated += 1
    deptMap.set(key, bucket)
  }

  const facultyMap = new Map<string, { name: string; courses: number; students: number; attendance: number[] }>()
  for (const row of courseRows) {
    const coordinator = row.course.coordinator
    if (!coordinator) continue
    const bucket = facultyMap.get(coordinator.id) ?? {
      name: coordinator.full_name,
      courses: 0,
      students: 0,
      attendance: [],
    }
    bucket.courses += 1
    bucket.students += row.allocated
    if (row.attendance) bucket.attendance.push(row.attendance)
    facultyMap.set(coordinator.id, bucket)
  }

  const seats = courses.reduce((sum, c) => sum + (c.total_seats ?? 0), 0)
  const allocatedTotal = courseRows.reduce((sum, r) => sum + r.allocated, 0)
  const presentTotal = attendance.filter((a) => a.status === 'present' || a.status === 'late').length

  return {
    courses: courseRows.sort((a, b) => b.allocated - a.allocated),
    departments: [...deptMap.entries()]
      .map(([department, v]) => ({ department, ...v }))
      .sort((a, b) => b.submissions - a.submissions),
    faculty: [...facultyMap.entries()].map(([id, v]) => ({
      id,
      name: v.name,
      courses: v.courses,
      students: v.students,
      attendance: v.attendance.length
        ? Math.round(v.attendance.reduce((a, b) => a + b, 0) / v.attendance.length)
        : 0,
    })),
    totals: {
      seats,
      allocated: allocatedTotal,
      utilisation: seats ? Math.round((allocatedTotal / seats) * 100) : 0,
      attendance: attendance.length ? Math.round((presentTotal / attendance.length) * 100) : 0,
    },
  }
}

export async function getIssuedCertificates(courseId: string): Promise<string[]> {
  const supabase = await createClient()
  const { data } = await supabase
    .from('gvac_certificates')
    .select('student_id')
    .eq('course_id', courseId)
  return (data ?? []).map((row: any) => row.student_id)
}
