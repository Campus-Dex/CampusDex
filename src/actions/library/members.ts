'use server'

import { revalidatePath } from 'next/cache'

import { createClient } from '@/lib/supabase/server'
import { getSessionUser, getSessionRole } from '@/lib/auth'
import { isLibrarian } from '@/lib/roles'
import { sanitizeFilterValue } from '@/lib/sanitize'
import { istToday } from '@/lib/library/dates'
import { memberCategoryFor, memberBalance, findMember, loanCounts } from '@/lib/library/member-lookup'
import type { MemberCategory, MemberStatus } from '@/types/library'

import { logActivity } from '../activity-logs'

async function verifyLibrarian() {
  const user = await getSessionUser()
  if (!user) return null
  return isLibrarian(await getSessionRole()) ? user : null
}

export type MemberHit = {
  user_id: string
  member_id: string | null
  full_name: string
  roll_no: string | null
  avatar_url: string | null
  department: string | null
  member_code: string
  member_category: MemberCategory
  status: MemberStatus
}

/**
 * People the desk can lend to. Searches the CampusDex directory, not a separate
 * member register — someone who has never borrowed still shows up, and their
 * card is created when they do. Faculty and staff are included; the old desk
 * only ever found students.
 */
export async function searchMembers(q: string): Promise<{ members: MemberHit[]; error?: string }> {
  const user = await verifyLibrarian()
  if (!user) return { members: [], error: 'Unauthorized' }

  const s = sanitizeFilterValue(q)
  if (!s) return { members: [] }

  const supabase = await createClient()
  const { data, error } = await supabase
    .from('profiles')
    .select('id, full_name, roll_no, avatar_url, department, role')
    .eq('email_confirmed', true)
    .or(`full_name.ilike.%${s}%,roll_no.ilike.%${s}%,username.ilike.%${s}%`)
    .limit(20)
  if (error) return { members: [], error: error.message }

  const profiles = (data || []) as any[]
  if (profiles.length === 0) return { members: [] }

  // Existing cards for whoever matched, in one read.
  const { data: cards } = await supabase
    .from('library_member_profiles')
    .select('id, user_id, member_code, member_category, status')
    .in('user_id', profiles.map(p => p.id))

  const byUser = new Map(((cards || []) as any[]).map(c => [c.user_id, c]))

  return {
    members: profiles.map(p => {
      const card = byUser.get(p.id)
      return {
        user_id: p.id,
        member_id: card?.id ?? null,
        full_name: p.full_name,
        roll_no: p.roll_no,
        avatar_url: p.avatar_url,
        department: p.department,
        member_code: card?.member_code ?? p.roll_no ?? '—',
        member_category: (card?.member_category ?? memberCategoryFor(p.role)) as MemberCategory,
        status: (card?.status ?? 'active') as MemberStatus,
      }
    }),
  }
}

/** The member 360 the desk works from: who they are, what they hold, what they owe. */
export async function fetchMemberDetail(memberId: string) {
  const user = await verifyLibrarian()
  if (!user) return { error: 'Unauthorized' }

  const supabase = await createClient()
  const member = await findMember(supabase, { memberId })
  if (!member) return { error: 'Member not found.' }

  const [{ data: profile }, balancePaise, counts] = await Promise.all([
    supabase
      .from('profiles')
      .select('full_name, roll_no, avatar_url, department, course, semester, batch')
      .eq('id', member.user_id)
      .maybeSingle(),
    memberBalance(supabase, memberId),
    loanCounts(supabase, memberId, istToday()),
  ])

  return { member, profile: (profile || null) as any, balancePaise, counts }
}

export async function suspendMember(memberId: string, reason: string) {
  const user = await verifyLibrarian()
  if (!user) return { error: 'Unauthorized' }
  if (!reason?.trim()) return { error: 'Say why this membership is being suspended.' }

  const supabase = await createClient()
  const { error } = await (supabase.from('library_member_profiles') as any)
    .update({ status: 'suspended', suspension_reason: reason.trim(), updated_at: new Date().toISOString() })
    .eq('id', memberId)
  if (error) return { error: error.message }

  await logActivity({
    userId: user.id,
    action: 'library.member_suspend',
    entityType: 'library_member',
    entityId: memberId,
    after: { reason: reason.trim() },
    description: `Suspended a library membership: ${reason.trim()}`,
  })
  revalidatePath('/library')
  return { success: 'Membership suspended.' }
}

export async function reactivateMember(memberId: string) {
  const user = await verifyLibrarian()
  if (!user) return { error: 'Unauthorized' }

  const supabase = await createClient()
  const { error } = await (supabase.from('library_member_profiles') as any)
    .update({ status: 'active', suspension_reason: null, updated_at: new Date().toISOString() })
    .eq('id', memberId)
  if (error) return { error: error.message }

  await logActivity({
    userId: user.id,
    action: 'library.member_reactivate',
    entityType: 'library_member',
    entityId: memberId,
    description: 'Reactivated a library membership',
  })
  revalidatePath('/library')
  return { success: 'Membership reactivated.' }
}
