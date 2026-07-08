'use server'

import { createClient } from '@/lib/supabase/server'
import { createClient as createAdminClient } from '@supabase/supabase-js'

async function getClientForCertificates(eventId: string, userId: string) {
  const supabase = await createClient()
  
  // 1. Check if admin
  const { data: profile } = await supabase.from('profiles').select('role').eq('id', userId).single()
  if (profile?.role === 'admin' || profile?.role === 'superadmin') {
    return supabase
  }

  // 2. Check if organizer
  const { data: event } = await supabase.from('events').select('organizer_id').eq('id', eventId).single()
  if (event?.organizer_id === userId) {
    return supabase
  }

  // 3. Check if approved coordinator
  const { data: volunteer } = await supabase
    .from('event_volunteers')
    .select('id')
    .eq('event_id', eventId)
    .eq('user_id', userId)
    .eq('status', 'approved')
    .eq('role', 'coordinator')
    .maybeSingle()

  if (volunteer) {
    if (process.env.SUPABASE_SERVICE_ROLE_KEY) {
      return createAdminClient(
        process.env.NEXT_PUBLIC_SUPABASE_URL!,
        process.env.SUPABASE_SERVICE_ROLE_KEY
      )
    }
    console.warn("SUPABASE_SERVICE_ROLE_KEY is not defined. Falling back to default user client. RLS policies will apply.")
    return supabase
  }

  throw new Error('Unauthorized')
}

export async function issueCertificate(eventId: string, userId: string, title: string, description: string) {
  const supabaseUser = await createClient()
  const { data: { user } } = await supabaseUser.auth.getUser()
  if (!user) return { error: 'Not authenticated' }

  let client;
  try {
    client = await getClientForCertificates(eventId, user.id)
  } catch (e: any) {
    return { error: e.message || 'Unauthorized to issue certificates' }
  }

  const { data, error } = await client.from('certificates').insert({
    event_id: eventId,
    user_id: userId,
    issuer_id: user.id,
    title,
    description
  } as any).select().single()

  if (error) {
    if (error.code === '23505') return { error: 'Certificate already issued for this user' }
    return { error: error.message }
  }

  // Notify user
  const notifyClient = await createClient()
  await (notifyClient.from('notifications') as any).insert({
    user_id: userId,
    type: 'certificate',
    title: 'Certificate Awarded! 🎓',
    message: `You have been awarded a certificate for ${title}.`,
    link: `/verify/${(data as any).id}`
  })

  return { data }
}

export async function verifyCertificate(certificateId: string) {
  const supabase = await createClient()

  const { data, error } = await supabase
    .from('certificates')
    .select('*, profiles!certificates_user_id_fkey(full_name, roll_no), events(title, start_date), issuer:profiles!certificates_issuer_id_fkey(full_name)')
    .eq('id', certificateId)
    .single()

  if (error) return { error: error.message }
  return { certificate: data }
}

export async function fetchEventCertificates(eventId: string) {
  const supabase = await createClient()

  const { data, error } = await supabase
    .from('certificates')
    .select('*, profiles!certificates_user_id_fkey(full_name)')
    .eq('event_id', eventId)
    .order('issue_date', { ascending: false })

  if (error) return { error: error.message, certificates: [] }
  return { certificates: data || [] }
}

export async function resetEventCertificates(eventId: string) {
  const supabaseUser = await createClient()
  const { data: { user } } = await supabaseUser.auth.getUser()
  if (!user) return { error: 'Not authenticated' }

  let client;
  try {
    client = await getClientForCertificates(eventId, user.id)
  } catch (e: any) {
    return { error: e.message || 'Unauthorized to reset certificates' }
  }

  const { error } = await client.from('certificates').delete().eq('event_id', eventId)
  
  if (error) return { error: error.message }
  return { success: true }
}
