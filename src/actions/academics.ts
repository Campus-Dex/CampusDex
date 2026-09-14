'use server'

import { createClient } from '@/lib/supabase/server'
import { getSessionUser, getSessionRole } from '@/lib/auth'
import { isAdmin as isAdminRole } from '@/lib/roles'
import { deleteFile } from '@/lib/imagekit'
import { logActivity } from './activity-logs'

async function verifyAdmin() {
  const user = await getSessionUser()
  if (!user) return null
  const role = await getSessionRole()
  return isAdminRole(role) ? user : null
}

export type ResourceKind = 'syllabus' | 'pyq'

export type ResourceRow = {
  id: string
  kind: ResourceKind
  title: string
  /** PYQ folder name; null for syllabus (the title is the subject there). */
  subject: string | null
  course: string
  semester: number
  /** Free text — "2025", "2024-25", "May 2025 (Reappear)". */
  exam_year: string | null
  file_url: string
  file_id: string | null
  created_at: string
}

/** Every resource of one kind, newest first. Any signed-in user. */
export async function fetchResources(kind: ResourceKind): Promise<{ resources: ResourceRow[]; error?: string }> {
  const supabase = await createClient()
  const { data, error } = await (supabase.from('academic_resources') as any)
    .select('id, kind, title, subject, course, semester, exam_year, file_url, file_id, created_at')
    .eq('kind', kind)
    .order('course')
    .order('semester')
    .order('subject')
    .order('exam_year', { ascending: false })
    .order('created_at', { ascending: false })
  if (error) return { resources: [], error: error.message }
  return { resources: (data || []) as ResourceRow[] }
}

/** Distinct student courses, for the admin form's suggestions. */
export async function fetchCourses(): Promise<string[]> {
  const supabase = await createClient()
  const { data } = await supabase.from('profiles').select('course').eq('role', 'student')
  const set = new Set<string>()
  for (const p of (data || []) as any[]) if (p.course?.trim()) set.add(p.course.trim())
  return [...set].sort()
}

/** Existing PYQ folder names, so the admin form can drop a paper into one that already exists. */
export async function fetchPyqSubjects(): Promise<string[]> {
  const supabase = await createClient()
  const { data } = await (supabase.from('academic_resources') as any).select('subject').eq('kind', 'pyq')
  return [...new Set(((data || []) as any[]).map(r => r.subject).filter(Boolean) as string[])].sort()
}

export async function addResource(input: {
  kind: ResourceKind
  /** Syllabus: the subject name. PYQ: optional paper label; defaults to "<subject> <year>". */
  title?: string
  /** PYQ only — the folder the paper goes into. */
  subject?: string
  course: string
  semester: number
  examYear?: string | null
  fileUrl: string
  fileId: string
}) {
  const user = await verifyAdmin()
  if (!user) return { error: 'Unauthorized' }

  const course = input.course.trim()
  const subject = input.kind === 'pyq' ? (input.subject || '').trim() : null
  const examYear = (input.examYear || '').trim() || null
  if (input.kind === 'pyq' && !subject) return { error: 'Enter the subject (folder) name.' }
  const title = (input.title || '').trim() || (subject ? `${subject}${examYear ? ` ${examYear}` : ''}` : '')
  if (!title) return { error: 'Give it a title.' }
  if (!course) return { error: 'Pick a course.' }
  if (!Number.isInteger(input.semester) || input.semester < 1 || input.semester > 12) return { error: 'Pick a semester.' }
  if (!input.fileUrl) return { error: 'Upload the file first.' }

  const supabase = await createClient()
  const { error } = await (supabase.from('academic_resources') as any).insert({
    kind: input.kind,
    title,
    subject,
    course,
    semester: input.semester,
    exam_year: input.kind === 'pyq' ? examYear : null,
    file_url: input.fileUrl,
    file_id: input.fileId,
    created_by: user.id,
  })
  if (error) return { error: error.message }

  await logActivity({
    userId: user.id,
    action: `academics.${input.kind}.add`,
    entityType: 'academic_resource',
    entityId: title,
    metadata: { course, subject, semester: input.semester, exam_year: examYear },
    description: `Added ${input.kind === 'pyq' ? `PYQ "${title}" to ${subject}` : `syllabus "${title}"`} for ${course}`,
  })
  return { success: 'Uploaded.' }
}

export async function renameResource(id: string, title: string) {
  const user = await verifyAdmin()
  if (!user) return { error: 'Unauthorized' }

  const clean = title.trim()
  if (!clean) return { error: 'Give it a title.' }

  const supabase = await createClient()
  const { data: before } = await (supabase.from('academic_resources') as any)
    .select('kind, title').eq('id', id).maybeSingle()
  if (!before) return { error: 'Not found.' }
  if (before.title === clean) return { success: 'Renamed.' }

  const { error } = await (supabase.from('academic_resources') as any).update({ title: clean }).eq('id', id)
  if (error) return { error: error.message }

  await logActivity({
    userId: user.id,
    action: `academics.${before.kind}.rename`,
    entityType: 'academic_resource',
    entityId: clean,
    before: { title: before.title },
    after: { title: clean },
    description: `Renamed ${before.kind === 'pyq' ? 'PYQ' : 'syllabus'} "${before.title}" to "${clean}"`,
  })
  return { success: 'Renamed.' }
}

/** Swaps the file and drops the previous one from ImageKit. */
export async function replaceResourceFile(id: string, fileUrl: string, fileId: string) {
  const user = await verifyAdmin()
  if (!user) return { error: 'Unauthorized' }
  if (!fileUrl) return { error: 'Upload the file first.' }

  const supabase = await createClient()
  const { data: before } = await (supabase.from('academic_resources') as any)
    .select('kind, title, file_url, file_id').eq('id', id).maybeSingle()
  if (!before) return { error: 'Not found.' }

  const { error } = await (supabase.from('academic_resources') as any)
    .update({ file_url: fileUrl, file_id: fileId }).eq('id', id)
  if (error) return { error: error.message }
  if (before.file_id && before.file_id !== fileId) await deleteFile(before.file_id).catch(() => {})

  await logActivity({
    userId: user.id,
    action: `academics.${before.kind}.replace`,
    entityType: 'academic_resource',
    entityId: before.title,
    before: { file_url: before.file_url },
    after: { file_url: fileUrl },
    description: `Replaced the file for ${before.kind === 'pyq' ? 'PYQ' : 'syllabus'} "${before.title}"`,
  })
  return { success: 'File replaced.' }
}

export async function deleteResource(id: string) {
  const user = await verifyAdmin()
  if (!user) return { error: 'Unauthorized' }

  const supabase = await createClient()
  const { data: before } = await (supabase.from('academic_resources') as any)
    .select('kind, title, file_id').eq('id', id).maybeSingle()
  if (!before) return { error: 'Not found.' }

  const { error } = await (supabase.from('academic_resources') as any).delete().eq('id', id)
  if (error) return { error: error.message }
  if (before.file_id) await deleteFile(before.file_id).catch(() => {})

  await logActivity({
    userId: user.id,
    action: `academics.${before.kind}.delete`,
    entityType: 'academic_resource',
    entityId: before.title,
    description: `Deleted ${before.kind === 'pyq' ? 'PYQ' : 'syllabus'} "${before.title}"`,
  })
  return { success: 'Deleted.' }
}
