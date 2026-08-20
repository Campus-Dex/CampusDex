'use server'

import { createClient } from '@/lib/supabase/server'
import { getSessionUser, getSessionRole } from '@/lib/auth'
import { isAdmin as isAdminRole } from '@/lib/roles'
import { logActivity } from './activity-logs'

async function verifyAdmin() {
  const user = await getSessionUser()
  if (!user) return null
  const role = await getSessionRole()
  return isAdminRole(role) ? user : null
}

export type BatchRow = {
  id: string
  name: string
  status: 'active' | 'graduated'
  students: number
}

/** The batch list plus how many students sit in each. Readable by anyone — the
 *  profile and settings dropdowns need it. */
export async function fetchBatches(): Promise<{ batches: BatchRow[]; error?: string }> {
  const supabase = await createClient()

  const [{ data: batches, error }, { data: profiles }] = await Promise.all([
    supabase.from('student_batches').select('id, name, status').order('name', { ascending: false }),
    supabase.from('profiles').select('batch'),
  ])

  if (error) return { batches: [], error: error.message }

  const counts = new Map<string, number>()
  for (const p of (profiles || []) as any[]) {
    const key = (p.batch || '').trim()
    if (key) counts.set(key, (counts.get(key) || 0) + 1)
  }

  return {
    batches: ((batches || []) as any[]).map(b => ({
      id: b.id,
      name: b.name,
      status: b.status,
      students: counts.get(b.name.trim()) || 0,
    })),
  }
}

export async function createBatch(name: string) {
  const user = await verifyAdmin()
  if (!user) return { error: 'Unauthorized' }

  const clean = name.trim()
  if (!/^\d{4}-\d{4}$/.test(clean)) {
    return { error: 'Batch must be in YYYY-YYYY format (e.g. 2026-2030).' }
  }

  const supabase = await createClient()
  const { error } = await (supabase.from('student_batches') as any).insert({ name: clean })
  if (error) {
    if (error.code === '23505') return { error: 'That batch already exists.' }
    return { error: error.message }
  }

  await logActivity({
    userId: user.id,
    action: 'batch.create',
    entityType: 'batch',
    entityId: clean,
    description: `Created batch ${clean}`,
  })
  return { success: `Batch ${clean} created.` }
}

/** Removes the batch from the option list only. Students keep their batch value. */
export async function deleteBatch(id: string, name: string) {
  const user = await verifyAdmin()
  if (!user) return { error: 'Unauthorized' }

  const supabase = await createClient()
  const { error } = await supabase.from('student_batches').delete().eq('id', id)
  if (error) return { error: error.message }

  await logActivity({
    userId: user.id,
    action: 'batch.delete',
    entityType: 'batch',
    entityId: name,
    description: `Removed batch ${name} from the list`,
  })
  return { success: `Batch ${name} removed from the list. Students were not changed.` }
}

/** Admin override — deliberately does not touch batch_updated, so the student
 *  keeps their own one-time change. */
export async function setStudentBatch(userId: string, batch: string) {
  const user = await verifyAdmin()
  if (!user) return { error: 'Unauthorized' }

  const clean = batch.trim()
  if (clean && !/^\d{4}-\d{4}$/.test(clean)) {
    return { error: 'Batch must be in YYYY-YYYY format (e.g. 2026-2030).' }
  }

  const supabase = await createClient()
  const { data: before } = await supabase.from('profiles').select('batch').eq('id', userId).maybeSingle()

  const { error } = await (supabase.from('profiles') as any)
    .update({ batch: clean || null, updated_at: new Date().toISOString() })
    .eq('id', userId)
  if (error) return { error: error.message }

  await logActivity({
    userId: user.id,
    action: 'batch.assign',
    entityType: 'account',
    entityId: userId,
    before: { batch: (before as any)?.batch ?? null },
    after: { batch: clean || null },
    description: `Set a student's batch to ${clean || '(none)'}`,
  })
  return { success: 'Batch updated.' }
}

/** Year +1 and semester +2 for everyone in the batch, capped at 4 / 8. */
export async function promoteBatch(name: string) {
  const user = await verifyAdmin()
  if (!user) return { error: 'Unauthorized' }

  const supabase = await createClient()
  const { data, error } = await supabase.rpc('promote_batch' as any, { batch_name: name })
  if (error) return { error: error.message }

  const promoted = (data as number) ?? 0
  await logActivity({
    userId: user.id,
    action: 'batch.promote',
    entityType: 'batch',
    entityId: name,
    metadata: { promoted },
    description: `Promoted batch ${name} (${promoted} students)`,
  })
  return { success: `Promoted ${promoted} student${promoted === 1 ? '' : 's'} in ${name}.` }
}

export async function setBatchStatus(id: string, name: string, status: 'active' | 'graduated') {
  const user = await verifyAdmin()
  if (!user) return { error: 'Unauthorized' }

  const supabase = await createClient()
  const { error } = await (supabase.from('student_batches') as any).update({ status }).eq('id', id)
  if (error) return { error: error.message }

  await logActivity({
    userId: user.id,
    action: 'batch.status',
    entityType: 'batch',
    entityId: name,
    after: { status },
    description: `Marked batch ${name} as ${status}`,
  })
  return { success: `${name} marked ${status}.` }
}
