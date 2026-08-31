'use server'

import { createClient } from '@/lib/supabase/server'
import { getSessionUser, getSessionProfile, getSessionRole } from '@/lib/auth'
import { isAdmin as isAdminRole } from '@/lib/roles'
import { deleteFile } from '@/lib/imagekit'
import { logActivity } from './activity-logs'
import { NO_COURSE } from '@/lib/constants'

async function verifyAdmin() {
  const user = await getSessionUser()
  if (!user) return null
  const role = await getSessionRole()
  return isAdminRole(role) ? user : null
}

export type ClassRow = {
  id: string
  name: string
  image_url: string | null
  file_id: string | null
  students: number
}

/** The signed-in student's own class + timetable. Returns {} when unassigned. */
export async function fetchMyTimetable(): Promise<{ name?: string; imageUrl?: string | null }> {
  const profile = await getSessionProfile()
  const classId = (profile as any)?.class_id
  if (!classId) return {}

  const supabase = await createClient()
  const { data } = await supabase
    .from('classes')
    .select('name, image_url')
    .eq('id', classId)
    .maybeSingle()

  if (!data) return {}
  return { name: (data as any).name, imageUrl: (data as any).image_url }
}

/** Class list with headcounts. Admin tab only. */
export async function fetchClasses(): Promise<{ classes: ClassRow[]; error?: string }> {
  const user = await verifyAdmin()
  if (!user) return { classes: [], error: 'Unauthorized' }

  const supabase = await createClient()
  const [{ data: classes, error }, { data: profiles }] = await Promise.all([
    supabase.from('classes').select('id, name, image_url, file_id').order('name'),
    supabase.from('profiles').select('class_id'),
  ])
  if (error) return { classes: [], error: error.message }

  const counts = new Map<string, number>()
  for (const p of (profiles || []) as any[]) {
    if (!p.class_id) continue
    counts.set(p.class_id, (counts.get(p.class_id) || 0) + 1)
  }

  return {
    classes: ((classes || []) as any[]).map(c => ({ ...c, students: counts.get(c.id) || 0 })),
  }
}

/** Roster for one class. Admin-only — it is a name list. */
export async function fetchClassStudents(classId: string) {
  const user = await verifyAdmin()
  if (!user) return { students: [], error: 'Unauthorized' }

  const supabase = await createClient()
  const { data, error } = await supabase
    .from('profiles')
    .select('id, full_name, roll_no')
    .eq('class_id', classId)
    .order('roll_no', { ascending: true })

  if (error) return { students: [], error: error.message }
  return { students: (data || []) as { id: string; full_name: string; roll_no: string | null }[] }
}

export async function createClass(name: string) {
  const user = await verifyAdmin()
  if (!user) return { error: 'Unauthorized' }

  const clean = name.trim()
  if (!clean) return { error: 'Give the class a name.' }

  const supabase = await createClient()
  const { error } = await (supabase.from('classes') as any).insert({ name: clean })
  if (error) {
    if (error.code === '23505') return { error: 'That class already exists.' }
    return { error: error.message }
  }

  await logActivity({
    userId: user.id,
    action: 'class.create',
    entityType: 'class',
    entityId: clean,
    description: `Created class ${clean}`,
  })
  return { success: `Class ${clean} created.` }
}

/** The FK is `on delete set null`, so students are un-assigned, not deleted. */
export async function deleteClass(id: string, name: string) {
  const user = await verifyAdmin()
  if (!user) return { error: 'Unauthorized' }

  const supabase = await createClient()
  const { data: before } = await supabase.from('classes').select('file_id').eq('id', id).maybeSingle()

  const { error } = await supabase.from('classes').delete().eq('id', id)
  if (error) return { error: error.message }

  const fileId = (before as any)?.file_id
  if (fileId) await deleteFile(fileId).catch(() => {})

  await logActivity({
    userId: user.id,
    action: 'class.delete',
    entityType: 'class',
    entityId: name,
    description: `Deleted class ${name}`,
  })
  return { success: `Class ${name} deleted. Its students were un-assigned.` }
}

/** Replaces the timetable image and drops the previous file from ImageKit. */
export async function setClassTimetable(id: string, imageUrl: string, fileId: string) {
  const user = await verifyAdmin()
  if (!user) return { error: 'Unauthorized' }

  const supabase = await createClient()
  const { data: before } = await supabase
    .from('classes').select('name, image_url, file_id').eq('id', id).maybeSingle()
  if (!before) return { error: 'Class not found.' }

  const { error } = await (supabase.from('classes') as any)
    .update({ image_url: imageUrl, file_id: fileId, updated_at: new Date().toISOString() })
    .eq('id', id)
  if (error) return { error: error.message }

  const oldFileId = (before as any).file_id
  if (oldFileId && oldFileId !== fileId) await deleteFile(oldFileId).catch(() => {})

  await logActivity({
    userId: user.id,
    action: 'class.timetable',
    entityType: 'class',
    entityId: (before as any).name,
    before: { image_url: (before as any).image_url },
    after: { image_url: imageUrl },
    description: `Updated the timetable for ${(before as any).name}`,
  })
  return { success: 'Timetable updated.' }
}

/** classId '' removes the student from whatever class they are in. */
export async function setStudentClass(userId: string, classId: string) {
  const user = await verifyAdmin()
  if (!user) return { error: 'Unauthorized' }

  const supabase = await createClient()
  const { data: before } = await supabase.from('profiles').select('class_id').eq('id', userId).maybeSingle()

  const { error } = await (supabase.from('profiles') as any)
    .update({ class_id: classId || null, updated_at: new Date().toISOString() })
    .eq('id', userId)
  if (error) return { error: error.message }

  await logActivity({
    userId: user.id,
    action: 'class.assign',
    entityType: 'account',
    entityId: userId,
    before: { class_id: (before as any)?.class_id ?? null },
    after: { class_id: classId || null },
    description: classId ? 'Set a student class' : 'Removed a student from their class',
  })
  return { success: classId ? 'Student added to the class.' : 'Student removed from the class.' }
}

/** Bulk fill: every student in `batch` + `course` joins the class. */
export async function bulkAddToClass(classId: string, batch: string, course: string) {
  const user = await verifyAdmin()
  if (!user) return { error: 'Unauthorized' }
  if (!classId || !batch || !course) return { error: 'Pick a class, a batch, and a course.' }

  const supabase = await createClient()
  const update = (supabase.from('profiles') as any)
    .update({ class_id: classId, updated_at: new Date().toISOString() })
    .eq('batch', batch)

  // NO_COURSE is the UI's label for students with no course value, matching how
  // fetchBatches buckets them.
  const { data, error } = course === NO_COURSE
    ? await update.or('course.is.null,course.eq.').select('id')
    : await update.eq('course', course).select('id')
  if (error) return { error: error.message }

  const moved = (data || []).length
  const { data: cls } = await supabase.from('classes').select('name').eq('id', classId).maybeSingle()
  const className = (cls as any)?.name ?? 'a class'

  await logActivity({
    userId: user.id,
    action: 'class.bulk_assign',
    entityType: 'class',
    entityId: className,
    metadata: { batch, course, moved },
    description: `Added ${moved} student${moved === 1 ? '' : 's'} from ${batch} · ${course} to ${className}`,
  })
  return { success: `Added ${moved} student${moved === 1 ? '' : 's'}.` }
}
