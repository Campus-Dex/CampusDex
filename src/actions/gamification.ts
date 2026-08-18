'use server'

import { createClient } from '@/lib/supabase/server'
import { getSessionUser } from '@/lib/auth'
import { logActivity } from './activity-logs'
import { isStaff } from '@/lib/roles'

// Core XP increment RPC is defined in 001_initial_schema.sql / 169_disable_xp_and_xp_notifications_for_staff.sql
export async function awardXP(userId: string, amount: number, reason: string, sourceType: string, sourceId?: string) {
  const supabase = await createClient()

  // Guard: Faculty and administrators never earn XP
  const { data: profile } = await supabase.from('profiles').select('role').eq('id', userId).maybeSingle()
  if (isStaff((profile as any)?.role)) {
    return
  }

  await supabase.rpc('increment_xp', {
    target_user_id: userId,
    xp_amount: amount,
    xp_reason: reason,
    xp_source_type: sourceType,
    xp_source_id: sourceId || null,
  } as any)

  logActivity({
    userId,
    action: 'xp.grant',
    entityType: 'xp',
    entityId: sourceId,
    metadata: { amount, reason, sourceType },
    description: `Earned ${amount} XP — ${reason}`,
  })
}

export async function awardCC(userId: string, amount: number, reason: string) {
  const supabase = await createClient()

  // Guard: Faculty and administrators never earn automated reward coins
  const { data: profile } = await supabase.from('profiles').select('role').eq('id', userId).maybeSingle()
  if (isStaff((profile as any)?.role)) {
    return
  }

  await supabase.rpc('increment_cc', {
    target_user_id: userId,
    cc_amount: amount,
    cc_reason: reason,
  } as any)

  logActivity({
    userId,
    action: 'cc.grant',
    entityType: 'cc',
    metadata: { amount, reason },
    description: `Earned ${amount} Campus Coins — ${reason}`,
  })
}

/**
 * Dual-ledger credit helper:
 * Performs 1:1 dual credit (XP for permanent level rank + CC for spendable wallet).
 */
export async function awardDualGamificationPoints(
  userId: string, 
  amount: number, 
  reason: string, 
  sourceType: string, 
  sourceId?: string
) {
  if (amount <= 0) return
  await Promise.all([
    awardXP(userId, amount, reason, sourceType, sourceId),
    awardCC(userId, amount, reason),
  ])
}

/**
 * Apply penalty helper:
 * Deducts spendable Campus Coins (CC) ONLY without touching permanent lifetime XP.
 */
export async function applyPenalty(
  userId: string,
  deductionAmount: number,
  reason: string
) {
  const penaltyCC = Math.abs(deductionAmount) * -1
  await awardCC(userId, penaltyCC, `Penalty: ${reason}`)
}

export async function fetchXPHistory(userId: string) {
  const supabase = await createClient()
  const { data, error } = await supabase
    .from('xp_transactions')
    .select('*')
    .eq('user_id', userId)
    .order('created_at', { ascending: false })
    .limit(20)

  if (error) return { error: error.message, transactions: [] }
  return { transactions: data || [] }
}

export async function getGamificationProfile(roll_no: string) {
  const supabase = await createClient()
  
  // Get profile
  const { data: profile, error: profileError } = await supabase
    .from('profiles')
    .select('*')
    .eq('roll_no', roll_no)
    .single()

  if (profileError || !profile) return { error: 'Profile not found' }

  // Get Wallet
  const { data: wallet } = await supabase
    .from('wallets')
    .select('*')
    .eq('user_id', profile.id)
    .single()

  // Get User Streaks
  const { data: streaks } = await supabase
    .from('user_streaks')
    .select('*')
    .eq('user_id', profile.id)

  return {
    profile,
    wallet: wallet || { balance: 0 },
    streaks: streaks || []
  }
}

export async function getWalletTransactions() {
  const supabase = await createClient()
  const user = await getSessionUser()
  if (!user) return { error: 'Not authenticated' }

  const { data: transactions } = await supabase
    .from('coin_transactions')
    .select('*')
    .eq('user_id', user.id)
    .order('created_at', { ascending: false })
    .limit(50)

  const { data: wallet } = await supabase
    .from('wallets')
    .select('balance')
    .eq('user_id', user.id)
    .single()

  return { transactions: transactions || [], balance: wallet?.balance || 0 }
}
