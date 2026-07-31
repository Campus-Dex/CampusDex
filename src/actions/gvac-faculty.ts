'use server'

/**
 * GVAC — faculty coordinator server actions.
 *
 * A coordinator's authority is scoped to the courses they are assigned to.
 * Each mutation re-verifies that link against the DB (`assertCoordinator`)
 * before writing; RLS enforces the same rule as the final authority.
 */

import { createClient } from '@/lib/supabase/server'
import { getSessionUser } from '@/lib/auth'
import { revalidatePath } from 'next/cache'
import { isAdmin } from '@/lib/roles'
import type {
  GvacAttendanceRecord,
  GvacAttendanceStatus,
  GvacCourse,
  GvacResource,
  GvacRosterStudent,
  GvacSession,
} from '@/types/gvac'

type ActionResult<T = undefined> =
  | ({ success: true } & (T extends undefined ? object : { data: T }))
  | { success: false; error: string }

function fail(error: string): { success: false; error: string } {
  return { success: false, error }
}

/**
 * Resolve the caller and confirm they may act on `courseId`. Admins pass for
 * any course; faculty only for courses they coordinate.
 */
async function assertCoordinator(courseId: string) {
  const supabase = await createClient()
  const user = await getSessionUser()
  if (!user) return { error: 'You must be signed in.' as const }

  const { data: profile } = await supabase.from('profiles').select('role').eq('id', user.id).maybeSingle()
  if (isAdmin(profile?.role)) return { supabase, userId: user.id }

  const { data: course } = await supabase
    .from('gvac_courses')
    .select('id')
    .eq('id', courseId)
    .eq('faculty_coordinator_id', user.id)
    .maybeSingle()

  if (!course) return { error: 'You do not coordinate this course.' as const }
  return { supabase, userId: user.id }
}

// --- Courses ---------------------------------------------------------------

export async function getCoordinatedCourses(): Promise<GvacCourse[]> {
  const supabase = await createClient()
  const user = await getSessionUser()
  if (!user) return []

  const { data } = await supabase
    .from('gvac_courses')
    .select('*, coordinator:faculty_coordinator_id (id, full_name, avatar_url, department)')
    .eq('faculty_coordinator_id', user.id)
    .order('course_start_date', { ascending: true, nullsFirst: false })

  return (data ?? []) as GvacCourse[]
}

export interface FacultyDashboard {
  courses: GvacCourse[]
  todaySessions: (GvacSession & { course_title: string })[]
  studentCount: number
  averageAttendance: number
  recentSessions: (GvacSession & { course_title: string })[]
}

export async function getFacultyDashboard(): Promise<FacultyDashboard> {
  const supabase = await createClient()
  const courses = await getCoordinatedCourses()
  const courseIds = courses.map((c) => c.id)

  const empty: FacultyDashboard = {
    courses,
    todaySessions: [],
    studentCount: 0,
    averageAttendance: 0,
    recentSessions: [],
  }
  if (courseIds.length === 0) return empty

  const today = new Date().toISOString().slice(0, 10)
  const titleOf = (id: string) => courses.find((c) => c.id === id)?.title ?? 'Course'

  const [sessionsRes, rosterRes, attendanceRes] = await Promise.all([
    supabase
      .from('gvac_sessions')
      .select('*')
      .in('course_id', courseIds)
      .order('session_date', { ascending: false })
      .limit(50),
    supabase
      .from('gvac_allocations')
      .select('id, course_id')
      .in('course_id', courseIds)
      .eq('status', 'allocated'),
    supabase.from('gvac_attendance').select('status').in('course_id', courseIds),
  ])

  const sessions = (sessionsRes.data ?? []) as GvacSession[]
  const attendance = (attendanceRes.data ?? []) as { status: GvacAttendanceStatus }[]
  const presentCount = attendance.filter((a) => a.status === 'present' || a.status === 'late').length

  return {
    courses,
    todaySessions: sessions
      .filter((s) => s.session_date === today)
      .map((s) => ({ ...s, course_title: titleOf(s.course_id) })),
    studentCount: rosterRes.data?.length ?? 0,
    averageAttendance: attendance.length ? Math.round((presentCount / attendance.length) * 100) : 0,
    recentSessions: sessions.slice(0, 8).map((s) => ({ ...s, course_title: titleOf(s.course_id) })),
  }
}

// --- Roster & sessions -----------------------------------------------------

/** Only allocated students appear — the roster *is* the allocation list. */
export async function getCourseRoster(courseId: string): Promise<GvacRosterStudent[]> {
  const supabase = await createClient()
  const { data } = await supabase
    .from('gvac_allocations')
    .select('student:student_id (id, full_name, roll_no, avatar_url, department, semester, course)')
    .eq('course_id', courseId)
    .eq('status', 'allocated')

  return ((data ?? []) as any[])
    .map((row) => row.student)
    .filter(Boolean)
    .sort((a: GvacRosterStudent, b: GvacRosterStudent) =>
      (a.roll_no ?? a.full_name ?? '').localeCompare(b.roll_no ?? b.full_name ?? '')
    )
}

export async function listSessions(courseId: string): Promise<GvacSession[]> {
  const supabase = await createClient()
  const { data } = await supabase
    .from('gvac_sessions')
    .select('*')
    .eq('course_id', courseId)
    .order('session_date', { ascending: false })
  return (data ?? []) as GvacSession[]
}

export async function getOrCreateSessionForDate(
  courseId: string,
  sessionDate: string
): Promise<ActionResult<GvacSession>> {
  const ctx = await assertCoordinator(courseId)
  if (ctx.error) return fail(ctx.error)
  if (!sessionDate) return fail('Date is required.')

  const { data: existing } = await ctx.supabase
    .from('gvac_sessions')
    .select('*')
    .eq('course_id', courseId)
    .eq('session_date', sessionDate)
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle()

  if (existing) {
    return { success: true, data: existing as GvacSession }
  }

  const { data: created, error } = await (ctx.supabase.from('gvac_sessions') as any)
    .insert({
      course_id: courseId,
      title: `Session ${sessionDate}`,
      session_date: sessionDate,
      created_by: ctx.userId,
    })
    .select('*')
    .single()

  if (error) {
    console.error('[gvac] getOrCreateSessionForDate', error.message)
    return fail('Could not initialize session for date.')
  }

  revalidatePath('/gvac/faculty/attendance')
  return { success: true, data: created as GvacSession }
}

export async function createSession(input: {
  courseId: string
  title: string
  sessionDate: string
  startTime?: string | null
  endTime?: string | null
  section?: string
}): Promise<ActionResult<GvacSession>> {
  const ctx = await assertCoordinator(input.courseId)
  if (ctx.error) return fail(ctx.error)

  if (!input.title?.trim()) return fail('Session title is required.')
  if (!input.sessionDate) return fail('Session date is required.')

  const { data, error } = await (ctx.supabase.from('gvac_sessions') as any)
    .insert({
      course_id: input.courseId,
      title: input.title.trim(),
      session_date: input.sessionDate,
      start_time: input.startTime || null,
      end_time: input.endTime || null,
      section: input.section?.trim() || 'A',
      created_by: ctx.userId,
    })
    .select('*')
    .single()

  if (error) {
    if (error.code === '23505') return fail('A session with this title already exists on that date.')
    return fail('Could not create the session.')
  }

  revalidatePath('/gvac/faculty/attendance')
  return { success: true, data: data as GvacSession }
}

export async function deleteSession(sessionId: string, courseId: string): Promise<ActionResult> {
  const ctx = await assertCoordinator(courseId)
  if (ctx.error) return fail(ctx.error)

  const { error } = await ctx.supabase.from('gvac_sessions').delete().eq('id', sessionId)
  if (error) return fail('Could not delete the session.')

  revalidatePath('/gvac/faculty/attendance')
  return { success: true }
}

// --- Attendance ------------------------------------------------------------

export async function getSessionAttendance(sessionId: string): Promise<GvacAttendanceRecord[]> {
  const supabase = await createClient()
  const { data } = await supabase
    .from('gvac_attendance')
    .select('*, student:student_id (id, full_name, avatar_url, roll_no)')
    .eq('session_id', sessionId)
  return (data ?? []) as GvacAttendanceRecord[]
}

/**
 * Save (or re-save) a whole session's attendance in one upsert. Re-saving is
 * an ordinary edit — `marked_by`/`marked_at` record who last touched it.
 */
export async function saveAttendance(
  sessionId: string,
  courseId: string,
  records: { studentId: string; status: GvacAttendanceStatus }[]
): Promise<ActionResult<{ saved: number }>> {
  const ctx = await assertCoordinator(courseId)
  if (ctx.error) return fail(ctx.error)

  if (records.length === 0) return fail('There are no students to mark.')

  const { data: session } = await ctx.supabase
    .from('gvac_sessions')
    .select('id, course_id')
    .eq('id', sessionId)
    .maybeSingle()
  if (!session || session.course_id !== courseId) return fail('That session does not belong to this course.')

  const { error } = await (ctx.supabase.from('gvac_attendance') as any).upsert(
    records.map((r) => ({
      session_id: sessionId,
      course_id: courseId,
      student_id: r.studentId,
      status: r.status,
      marked_by: ctx.userId,
      marked_at: new Date().toISOString(),
    })),
    { onConflict: 'session_id,student_id' }
  )

  if (error) {
    console.error('[gvac] saveAttendance', error.message)
    return fail('Could not save attendance.')
  }

  revalidatePath('/gvac/faculty/attendance')
  revalidatePath('/gvac/attendance')
  return { success: true, data: { saved: records.length } }
}

export interface AttendanceHistoryRow {
  student: GvacRosterStudent
  total: number
  present: number
  absent: number
  percentage: number
  sessionMap: Record<string, string>
}

export interface CourseAttendanceReport {
  sessions: GvacSession[]
  rows: AttendanceHistoryRow[]
}

/** Per-student totals and day-wise attendance for a course, used by the history table and exports. */
export async function getCourseAttendanceReport(
  courseId: string,
  filters: { from?: string; to?: string; section?: string } = {}
): Promise<CourseAttendanceReport> {
  const supabase = await createClient()
  const roster = await getCourseRoster(courseId)

  // 1. Fetch all attendance records saved for this course
  const { data: records } = await supabase
    .from('gvac_attendance')
    .select('student_id, session_id, status')
    .eq('course_id', courseId)

  const markedSessionIds = Array.from(new Set((records ?? []).map((r) => r.session_id)))

  if (markedSessionIds.length === 0) {
    return {
      sessions: [],
      rows: roster.map((student) => ({ student, total: 0, present: 0, absent: 0, percentage: 0, sessionMap: {} })),
    }
  }

  // 2. Fetch session details for marked sessions
  let sessionQuery = supabase
    .from('gvac_sessions')
    .select('*')
    .in('id', markedSessionIds)
    .order('session_date', { ascending: true })

  if (filters.from) sessionQuery = sessionQuery.gte('session_date', filters.from)
  if (filters.to) sessionQuery = sessionQuery.lte('session_date', filters.to)

  const { data: sessionData } = await sessionQuery
  const sessions = (sessionData ?? []) as GvacSession[]

  if (sessions.length === 0) {
    return {
      sessions: [],
      rows: roster.map((student) => ({ student, total: 0, present: 0, absent: 0, percentage: 0, sessionMap: {} })),
    }
  }

  const byStudent = new Map<string, { present: number; absent: number; total: number; sessionMap: Record<string, string> }>()
  for (const record of (records ?? []) as any[]) {
    const bucket = byStudent.get(record.student_id) ?? { present: 0, absent: 0, total: 0, sessionMap: {} }
    bucket.total += 1
    let statusText = '—'
    if (record.status === 'present') {
      bucket.present += 1
      statusText = 'Present'
    } else if (record.status === 'absent') {
      bucket.absent += 1
      statusText = 'Absent'
    }
    bucket.sessionMap[record.session_id] = statusText
    byStudent.set(record.student_id, bucket)
  }

  const rows = roster.map((student) => {
    const bucket = byStudent.get(student.id) ?? { present: 0, absent: 0, total: 0, sessionMap: {} }
    return {
      student,
      total: bucket.total,
      present: bucket.present,
      absent: bucket.absent,
      percentage: bucket.total ? Math.round((bucket.present / bucket.total) * 100) : 0,
      sessionMap: bucket.sessionMap,
    }
  })

  return { sessions, rows }
}

// --- Resources -------------------------------------------------------------

export async function listCourseResources(courseId: string): Promise<GvacResource[]> {
  const supabase = await createClient()
  const { data } = await supabase
    .from('gvac_resources')
    .select('*')
    .eq('course_id', courseId)
    .order('created_at', { ascending: false })
  return (data ?? []) as GvacResource[]
}

export async function createResource(input: {
  courseId: string
  title: string
  description?: string
  resourceType: 'pdf' | 'ppt' | 'video' | 'link'
  fileUrl?: string | null
  fileId?: string | null
  externalLink?: string | null
}): Promise<ActionResult<GvacResource>> {
  const ctx = await assertCoordinator(input.courseId)
  if (ctx.error) return fail(ctx.error)

  if (!input.title?.trim()) return fail('Resource title is required.')
  if (!input.fileUrl && !input.externalLink?.trim()) {
    return fail('Attach a file or provide a link.')
  }

  const { data, error } = await (ctx.supabase.from('gvac_resources') as any)
    .insert({
      course_id: input.courseId,
      title: input.title.trim(),
      description: input.description?.trim() || null,
      resource_type: input.resourceType,
      file_url: input.fileUrl || null,
      file_id: input.fileId || null,
      external_link: input.externalLink?.trim() || null,
      uploaded_by: ctx.userId,
    })
    .select('*')
    .single()

  if (error) {
    console.error('[gvac] createResource', error.message)
    return fail('Could not publish the resource.')
  }

  revalidatePath('/gvac/faculty/resources')
  revalidatePath('/gvac/resources')
  return { success: true, data: data as GvacResource }
}

export async function deleteResource(resourceId: string, courseId: string): Promise<ActionResult> {
  const ctx = await assertCoordinator(courseId)
  if (ctx.error) return fail(ctx.error)

  const { error } = await ctx.supabase.from('gvac_resources').delete().eq('id', resourceId)
  if (error) return fail('Could not delete the resource.')

  revalidatePath('/gvac/faculty/resources')
  revalidatePath('/gvac/resources')
  return { success: true }
}

// --- Certificates (issued by the course coordinator) ------------------------

export async function issueCertificates(
  courseId: string,
  studentIds: string[],
  completionDate: string
): Promise<ActionResult<{ issued: number }>> {
  const ctx = await assertCoordinator(courseId)
  if (ctx.error) return fail(ctx.error)
  if (studentIds.length === 0) return fail('Select at least one student.')

  const { error } = await (ctx.supabase.from('gvac_certificates') as any).upsert(
    studentIds.map((studentId) => ({
      course_id: courseId,
      student_id: studentId,
      completion_date: completionDate,
      issued_by: ctx.userId,
    })),
    { onConflict: 'course_id,student_id', ignoreDuplicates: true }
  )

  if (error) {
    console.error('[gvac] issueCertificates', error.message)
    return fail('Could not issue certificates.')
  }

  // Completion is the terminal allocation state; mark it so the student's
  // dashboard and the seat counter agree.
  await (ctx.supabase.from('gvac_allocations') as any)
    .update({ status: 'completed', completed_at: new Date().toISOString() })
    .eq('course_id', courseId)
    .in('student_id', studentIds)

  revalidatePath('/gvac/certificates')
  revalidatePath('/gvac/faculty/reports')
  return { success: true, data: { issued: studentIds.length } }
}
