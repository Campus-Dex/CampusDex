'use server'

import { createClient } from '@/lib/supabase/server'
import { getSessionUser, getSessionRole } from '@/lib/auth'
import { createClient as createServiceClient } from '@supabase/supabase-js'
import { revalidatePath } from 'next/cache'
import { logActivity } from './activity-logs'
import { isAdmin } from '@/lib/roles'

// --- Admin Store Management ---

export async function createReward(formData: FormData) {
  const supabase = await createClient()
  const user = await getSessionUser()
  if (!user) return { error: 'Not authenticated' }

  const role = await getSessionRole()
  if (!isAdmin(role)) return { error: 'Unauthorized' }

  const title = formData.get('title') as string
  const description = formData.get('description') as string
  const cost = parseInt(formData.get('cost') as string)
  const image = formData.get('image') as File | null
  const stock = formData.get('stock') ? parseInt(formData.get('stock') as string) : -1

  if (!title || !description || isNaN(cost) || cost < 0) {
    return { error: 'Invalid fields' }
  }

  let image_url = undefined
  let image_file_id = undefined

  if (image && image.size > 0) {
    const { uploadToImageKit } = await import('./imagekit-actions')
    const uploadResult = await uploadToImageKit(image, 'gallery', `reward-${Date.now()}`)
    if (uploadResult.error) return { error: 'Image upload failed' }
    image_url = uploadResult.data!.url
    image_file_id = uploadResult.data!.fileId
  }

  const { error } = await supabase.from('rewards').insert({
    title, description, cost, stock, image_url, image_file_id
  } as any)

  if (error) return { error: error.message }

  logActivity({
    userId: user.id,
    action: 'reward.create',
    entityType: 'wallet',
    metadata: { title, description, cost, stock },
    description: `Created store reward "${title}" (${cost} CC)`,
  })

  return { success: true }
}

export async function deleteReward(rewardId: string) {
  const supabase = await createClient()
  const user = await getSessionUser()
  if (!user) return { error: 'Not authenticated' }

  const role = await getSessionRole()
  if (!isAdmin(role)) return { error: 'Unauthorized' }

  const { data: reward } = await supabase.from('rewards').select('title, cost').eq('id', rewardId).maybeSingle()

  // Set is_active to false instead of hard deleting so redemptions still have a reference
  const { error } = await supabase.from('rewards').update({ is_active: false }).eq('id', rewardId)

  if (error) return { error: error.message }

  logActivity({
    userId: user.id,
    action: 'reward.delete',
    entityType: 'wallet',
    entityId: rewardId,
    metadata: { title: (reward as any)?.title ?? null, cost: (reward as any)?.cost ?? null },
    description: `Retired store reward "${(reward as any)?.title || 'unknown'}"`,
  })

  return { success: true }
}

export async function updateReward(rewardId: string, formData: FormData) {
  const supabase = await createClient()
  const user = await getSessionUser()
  if (!user) return { error: 'Not authenticated' }

  const role = await getSessionRole()
  if (!isAdmin(role)) return { error: 'Unauthorized' }

  const title = formData.get('title') as string
  const description = formData.get('description') as string
  const cost = parseInt(formData.get('cost') as string)
  const image = formData.get('image') as File | null
  const stock = formData.get('stock') ? parseInt(formData.get('stock') as string) : -1

  if (!title || !description || isNaN(cost) || cost < 0) {
    return { error: 'Invalid fields' }
  }

  const updateData: any = {
    title,
    description,
    cost,
    stock
  }

  if (image && image.size > 0) {
    const { uploadToImageKit } = await import('./imagekit-actions')
    const uploadResult = await uploadToImageKit(image, 'gallery', `reward-${Date.now()}`)
    if (uploadResult.error) return { error: 'Image upload failed' }
    updateData.image_url = uploadResult.data!.url
    updateData.image_file_id = uploadResult.data!.fileId
  }

  const { data: before } = await supabase.from('rewards').select('*').eq('id', rewardId).single()

  const { error } = await supabase.from('rewards').update(updateData).eq('id', rewardId)

  if (error) return { error: error.message }

  logActivity({
    userId: user.id,
    action: 'reward.update',
    entityType: 'wallet',
    entityId: rewardId,
    before: before as any,
    after: updateData,
    description: `Updated store reward "${title}"`,
  })

  return { success: true }
}

// --- Admin Redemptions Management ---

export async function fetchAdminRedemptions() {
  const supabase = await createClient()
  const user = await getSessionUser()
  if (!user) return { error: 'Not authenticated', redemptions: [] }

  const { data: profile } = await supabase.from('profiles').select('role').eq('id', user.id).single()
  if (profile?.role !== 'admin') return { error: 'Unauthorized', redemptions: [] }

  const { data, error } = await supabase
    .from('reward_redemptions')
    .select('*, rewards(*), profiles(full_name, roll_no, avatar_url)')
    .order('created_at', { ascending: false })

  if (error) return { error: error.message, redemptions: [] }
  return { redemptions: data || [] }
}

export async function updateRedemptionStatus(redemptionId: string, status: 'fulfilled' | 'rejected') {
  const supabase = await createClient()
  const user = await getSessionUser()
  if (!user) return { error: 'Not authenticated' }

  const { data: profile } = await supabase.from('profiles').select('role').eq('id', user.id).single()
  if (profile?.role !== 'admin') return { error: 'Unauthorized' }

  const { data: redemption, error: redErr } = await supabase
    .from('reward_redemptions')
    .update({ status, updated_at: new Date().toISOString() })
    .eq('id', redemptionId)
    .select('*, rewards(title)')
    .single()

  if (redErr || !redemption) return { error: 'Failed to update status' }

  // If rejected, refund the user
  if (status === 'rejected') {
    await supabase.rpc('increment_cc', {
      target_user_id: redemption.user_id,
      cc_amount: redemption.cost_at_redemption,
      cc_reason: `Refund for rejected reward: ${(redemption as any).rewards?.title}`
    } as any)
  }

  // Notify user
  await supabase.rpc('create_notification', {
    p_user_id: redemption.user_id,
    p_type: 'announcement',
    p_title: status === 'fulfilled' ? 'Reward Fulfilled! 🎉' : 'Reward Refunded',
    p_message: status === 'fulfilled'
      ? `Your reward "${(redemption as any).rewards?.title}" has been successfully fulfilled by the admin.`
      : `Your reward redemption was cancelled and you have been refunded ${redemption.cost_at_redemption} CC.`,
    p_link: `/wallet`
  })

  logActivity({
    userId: user.id,
    action: status === 'fulfilled' ? 'redemption.fulfill' : 'redemption.reject',
    entityType: 'wallet',
    entityId: redemptionId,
    metadata: {
      targetUserId: redemption.user_id,
      rewardTitle: (redemption as any).rewards?.title ?? null,
      cost: redemption.cost_at_redemption,
      refunded: status === 'rejected',
    },
    after: { status },
    description: status === 'fulfilled'
      ? `Fulfilled a reward redemption ("${(redemption as any).rewards?.title}")`
      : `Rejected and refunded a reward redemption (${redemption.cost_at_redemption} CC)`,
  })

  return { success: true }
}

// --- Student Store ---

export async function fetchActiveRewards() {
  const supabase = await createClient()

  const { data, error } = await supabase
    .from('rewards')
    .select('*')
    .eq('is_active', true)
    .order('cost', { ascending: true })

  if (error) return { error: error.message, rewards: [] }
  return { rewards: data || [] }
}

export async function redeemReward(rewardId: string) {
  const supabase = await createClient()
  const user = await getSessionUser()
  if (!user) return { error: 'Not authenticated' }

  // 1. Fetch reward details
  const { data: reward } = await supabase
    .from('rewards')
    .select('*')
    .eq('id', rewardId)
    .single()

  if (!reward || !reward.is_active) return { error: 'Reward not available' }
  if (reward.stock === 0) return { error: 'Reward is out of stock' }

  // 2. Fetch user wallet
  const { data: wallet } = await supabase
    .from('wallets')
    .select('balance')
    .eq('user_id', user.id)
    .single()

  if (!wallet || wallet.balance < reward.cost) return { error: 'Insufficient Campus Coins' }

  // 3. Deduct CC via RPC (passing negative amount to increment_cc)
  const { error: rpcErr } = await supabase.rpc('increment_cc', {
    target_user_id: user.id,
    cc_amount: -reward.cost,
    cc_reason: `Redeemed reward: ${reward.title}`
  } as any)

  if (rpcErr) return { error: 'Failed to process transaction' }

  // 4. Create Redemption Record
  const { error: redErr } = await supabase.from('reward_redemptions').insert({
    reward_id: reward.id,
    user_id: user.id,
    cost_at_redemption: reward.cost,
    status: 'pending'
  } as any)

  if (redErr) {
    // Attempt refund if redemption record failed
    await supabase.rpc('increment_cc', {
      target_user_id: user.id,
      cc_amount: reward.cost,
      cc_reason: `System Refund: Failed to process redemption`
    } as any)
    return { error: 'Failed to complete redemption. CC has been refunded.' }
  }

  logActivity({
    userId: user.id,
    action: 'wallet.redeem',
    entityType: 'wallet',
    entityId: reward.id,
    metadata: { title: reward.title, cost: reward.cost },
    description: `Redeemed reward "${reward.title}" for ${reward.cost} CC`,
  })

  // Note: Stock updates are handled automatically via PostgreSQL database triggers on reward_redemptions.
  return { success: true }
}

export async function fetchStudentRedemptions() {
  const supabase = await createClient()
  const user = await getSessionUser()
  if (!user) return { error: 'Not authenticated', redemptions: [] }

  const { data, error } = await supabase
    .from('reward_redemptions')
    .select('*, rewards(*)')
    .eq('user_id', user.id)
    .order('created_at', { ascending: false })

  if (error) return { error: error.message, redemptions: [] }
  return { redemptions: data || [] }
}

// --- Admin: Grant Coins ---

export async function searchStudents(query: string) {
  const supabase = await createClient()
  const user = await getSessionUser()
  if (!user) return { error: 'Not authenticated', students: [] }

  const { data: profile } = await supabase.from('profiles').select('role').eq('id', user.id).single()
  if (!isAdmin(profile?.role)) return { error: 'Unauthorized', students: [] }

  if (!query || query.trim().length < 2) return { students: [] }

  // Use service role client to bypass RLS when searching all student profiles
  const adminClient = process.env.SUPABASE_SERVICE_ROLE_KEY
    ? createServiceClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY)
    : supabase

  const { data, error } = await adminClient
    .from('profiles')
    .select('id, full_name, roll_no, username, avatar_url, wallets(balance)')
    .or(`full_name.ilike.%${query}%,roll_no.ilike.%${query}%,username.ilike.%${query}%`)
    .neq('id', user.id)
    .limit(10)

  if (error) {
    console.error('Error searching students:', error)
    return { error: error.message, students: [] }
  }

  const students = (data || []).map((s: any) => ({
    id: s.id,
    full_name: s.full_name,
    roll_no: s.roll_no,
    avatar_url: s.avatar_url,
    campus_coins: s.wallets?.[0]?.balance ?? s.wallets?.balance ?? 0
  }))

  return { students }
}

export async function grantCoins(targetUserId: string, amount: number, reason: string) {
  const supabase = await createClient()
  const user = await getSessionUser()
  if (!user) return { error: 'Not authenticated' }

  const { data: profile } = await supabase.from('profiles').select('role').eq('id', user.id).single()
  if (profile?.role !== 'admin') return { error: 'Unauthorized' }

  if (!targetUserId || !amount || amount <= 0 || !reason?.trim()) {
    return { error: 'Please provide a valid student, amount, and reason.' }
  }

  // Use service role client to bypass RLS for granting coins to another user
  const adminClient = process.env.SUPABASE_SERVICE_ROLE_KEY
    ? createServiceClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY)
    : supabase

  const { error: rpcErr } = await adminClient.rpc('increment_cc', {
    target_user_id: targetUserId,
    cc_amount: amount,
    cc_reason: reason.trim()
  } as any)

  if (rpcErr) return { error: 'Failed to grant coins: ' + rpcErr.message }

  logActivity({
    userId: user.id,
    action: 'cc.admin_grant',
    entityType: 'cc',
    entityId: targetUserId,
    metadata: { targetUserId, amount, reason: reason.trim() },
    description: `Granted ${amount} Campus Coins to a student — ${reason.trim()}`,
  })

  return { success: true }
}
