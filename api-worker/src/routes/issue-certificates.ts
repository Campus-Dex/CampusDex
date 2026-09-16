import { createClient, withCookies } from '../supabase'
import { renderCertificatePng } from '../lib/cert-render'
import { serverUpload, deleteFile } from '../lib/imagekit'
import { isUuid } from '../lib/validate'

/** admin OR superadmin — mirrors isAdmin() in the main app's src/lib/roles.ts. */
function isAdmin(role?: string | null): boolean {
  return role === 'admin' || role === 'superadmin'
}

function extractFullName(profiles: any): string | null {
  if (!profiles) return null
  if (Array.isArray(profiles)) return profiles[0]?.full_name || null
  return profiles.full_name || null
}

export async function handleIssueCertificates(request: Request, eventId: string): Promise<Response> {
  const { supabase, outgoing } = createClient(request)

  try {
    // SECURITY: issuing certificates writes to the certificates table and
    // uploads to ImageKit — only the event organizer or an admin may do it.
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return withCookies(new Response('Authentication required', { status: 401 }), outgoing)
    if (!isUuid(eventId)) return withCookies(new Response('Invalid event ID', { status: 400 }), outgoing)

    const { data: profile } = await supabase
      .from('profiles')
      .select('role')
      .eq('id', user.id)
      .single()

    // 1. Fetch Event and Certificate configurations
    const { data: event } = await supabase
      .from('events')
      .select('organizer_id, title, certificate_template_url, cert_text_x, cert_text_y, cert_font_size, cert_text_color')
      .eq('id', eventId)
      .single()

    if (!event) return withCookies(new Response('Event not found', { status: 404 }), outgoing)
    if (!isAdmin(profile?.role) && event.organizer_id !== user.id) {
      return withCookies(new Response('Not authorized to issue certificates', { status: 403 }), outgoing)
    }
    if (!event.certificate_template_url || event.cert_text_x == null || event.cert_text_y == null) {
      return withCookies(new Response('Certificate template or coordinates not configured', { status: 400 }), outgoing)
    }

    // Check if request payload specifies a user or parameters
    let targetUserId: string | null = null
    let isVolunteer = false
    let customTitle: string | null = null
    let customDescription: string | null = null

    try {
      const body = (await request.json()) as {
        userId?: string
        isVolunteer?: boolean
        title?: string
        description?: string
      }
      if (body.userId) {
        if (!isUuid(body.userId)) return withCookies(new Response('Invalid user ID', { status: 400 }), outgoing)
        targetUserId = body.userId
      }
      if (body.isVolunteer) isVolunteer = true
      if (body.title && typeof body.title === 'string') customTitle = body.title
      if (body.description && typeof body.description === 'string') customDescription = body.description
    } catch (e) {
      // Ignore JSON parse error if body is empty
    }

    // 2. Resolve target users
    const uniqueUsers = new Map<string, { fullName: string; isVol: boolean }>()

    if (targetUserId) {
      let resolvedName: string | null = null
      let resolvedVol = isVolunteer

      if (isVolunteer) {
        const { data: volunteer } = await supabase
          .from('event_volunteers')
          .select('user_id, profiles(full_name)')
          .eq('event_id', eventId)
          .eq('user_id', targetUserId)
          .eq('status', 'approved')
          .maybeSingle()

        if (volunteer) {
          resolvedName = extractFullName(volunteer.profiles) || 'Volunteer'
          resolvedVol = true
        }
      }

      if (!resolvedName) {
        // Check event_attendees
        const { data: attendee } = await supabase
          .from('event_attendees')
          .select('user_id, profiles(full_name)')
          .eq('event_id', eventId)
          .eq('user_id', targetUserId)
          .maybeSingle()

        if (attendee) {
          resolvedName = extractFullName(attendee.profiles) || 'Participant'
          resolvedVol = false
        }
      }

      if (!resolvedName) {
        // Check event_daily_attendance
        const { data: daily } = await supabase
          .from('event_daily_attendance')
          .select('user_id, profiles(full_name)')
          .eq('event_id', eventId)
          .eq('user_id', targetUserId)
          .not('check_in_time', 'is', null)
          .maybeSingle()

        if (daily) {
          resolvedName = extractFullName(daily.profiles) || 'Participant'
          resolvedVol = false
        }
      }

      if (!resolvedName && !isVolunteer) {
        // Fallback: check event_volunteers even if not specified as isVolunteer
        const { data: volunteer } = await supabase
          .from('event_volunteers')
          .select('user_id, profiles(full_name)')
          .eq('event_id', eventId)
          .eq('user_id', targetUserId)
          .eq('status', 'approved')
          .maybeSingle()

        if (volunteer) {
          resolvedName = extractFullName(volunteer.profiles) || 'Volunteer'
          resolvedVol = true
        }
      }

      if (!resolvedName) {
        return withCookies(new Response('User not found or not checked in', { status: 400 }), outgoing)
      }

      uniqueUsers.set(targetUserId, { fullName: resolvedName, isVol: resolvedVol })
    } else {
      // Bulk issuance fallback (safe batching to respect Cloudflare Worker 128MB RAM / CPU limit)
      let candidates: { user_id: string; full_name: string; isVol: boolean }[] = []

      if (isVolunteer) {
        const { data: volunteers } = await supabase
          .from('event_volunteers')
          .select('user_id, profiles(full_name)')
          .eq('event_id', eventId)
          .eq('status', 'approved')

        if (volunteers) {
          candidates = volunteers.map(v => ({
            user_id: v.user_id,
            full_name: extractFullName(v.profiles) || 'Volunteer',
            isVol: true,
          }))
        }
      } else {
        // Fetch attendees from event_attendees
        const { data: attendees } = await supabase
          .from('event_attendees')
          .select('user_id, profiles(full_name)')
          .eq('event_id', eventId)

        if (attendees && attendees.length > 0) {
          candidates = attendees.map(a => ({
            user_id: a.user_id,
            full_name: extractFullName(a.profiles) || 'Participant',
            isVol: false,
          }))
        } else {
          // Fallback to daily attendance
          const { data: daily } = await supabase
            .from('event_daily_attendance')
            .select('user_id, profiles(full_name)')
            .eq('event_id', eventId)
            .not('check_in_time', 'is', null)

          if (daily) {
            candidates = daily.map(d => ({
              user_id: d.user_id,
              full_name: extractFullName(d.profiles) || 'Participant',
              isVol: false,
            }))
          }
        }
      }

      // Filter out users who already have a certificate for this event
      const { data: existingCerts } = await supabase
        .from('certificates')
        .select('user_id')
        .eq('event_id', eventId)

      const issuedSet = new Set((existingCerts || []).map(c => c.user_id))
      const unissued = candidates.filter(c => !issuedSet.has(c.user_id))

      if (unissued.length === 0) {
        return withCookies(Response.json({ success: true, count: 0, message: 'All eligible users already have certificates' }), outgoing)
      }

      // Process at most 2 per unbatched request to prevent exceeding Cloudflare Worker resource limits
      const safeBatch = unissued.slice(0, 2)
      for (const item of safeBatch) {
        if (!uniqueUsers.has(item.user_id)) {
          uniqueUsers.set(item.user_id, { fullName: item.full_name, isVol: item.isVol })
        }
      }
    }

    // 3. Load the template image
    let width: number, height: number, templateDataUri: string
    try {
      const templateRes = await fetch(event.certificate_template_url)
      if (!templateRes.ok) throw new Error(`template fetch failed: ${templateRes.status}`)
      const templateBuffer = Buffer.from(await templateRes.arrayBuffer())
      const { imageSize } = await import('image-size')
      const dimensions = imageSize(templateBuffer)
      if (!dimensions.width || !dimensions.height) throw new Error('could not read template dimensions')
      width = dimensions.width
      height = dimensions.height
      const mime = dimensions.type === 'jpg' ? 'jpeg' : dimensions.type
      templateDataUri = `data:image/${mime};base64,${templateBuffer.toString('base64')}`
    } catch (err) {
      console.error('Failed to load certificate template image:', err)
      return withCookies(new Response('Failed to load certificate template', { status: 500 }), outgoing)
    }

    const fontSize = event.cert_font_size || 40
    const fontColor = event.cert_text_color || '#000000'

    // 4. Generate and Upload for each user
    let generatedCount = 0

    for (const [userId, { fullName, isVol }] of Array.from(uniqueUsers.entries())) {
      const buffer = await renderCertificatePng({
        templateDataUri,
        width,
        height,
        name: fullName,
        x: event.cert_text_x,
        y: event.cert_text_y,
        fontSize,
        color: fontColor,
      })

      const issuerId = user.id
      const certFileName = `${eventId}_${userId}_${Date.now()}.png`

      let uploadResult
      try {
        uploadResult = await serverUpload({
          file: buffer,
          fileName: certFileName,
          folder: 'certificates',
        })
      } catch (uploadError) {
        console.error('Upload error:', uploadError)
        continue
      }

      const certTitle = customTitle || (isVol ? `Certificate of Volunteering: ${event.title}` : `${event.title} Certificate`)
      const certDesc = customDescription || (isVol ? `Awarded for dedicated volunteer service at ${event.title}` : `Awarded for participating in ${event.title}`)

      // Insert/Update into certificates table
      const { data: existingCert } = await supabase
        .from('certificates')
        .select('id, image_file_id')
        .eq('user_id', userId)
        .eq('event_id', eventId)
        .single()

      if (existingCert) {
        // Clean up old certificate image
        if (existingCert.image_file_id) {
          deleteFile(existingCert.image_file_id).catch(console.error)
        }
        await supabase.from('certificates').update({
          title: certTitle,
          description: certDesc,
          image_url: uploadResult.url,
          image_file_id: uploadResult.fileId,
          issue_date: new Date().toISOString(),
        }).eq('id', existingCert.id)
      } else {
        await supabase.from('certificates').insert({
          user_id: userId,
          event_id: eventId,
          issuer_id: issuerId,
          title: certTitle,
          description: certDesc,
          image_url: uploadResult.url,
          image_file_id: uploadResult.fileId,
          issue_date: new Date().toISOString(),
        } as any)
      }

      generatedCount++
    }

    return withCookies(Response.json({ success: true, count: generatedCount }), outgoing)
  } catch (error: any) {
    console.error('Issue certificates error:', error)
    return withCookies(new Response(error.message, { status: 500 }), outgoing)
  }
}
