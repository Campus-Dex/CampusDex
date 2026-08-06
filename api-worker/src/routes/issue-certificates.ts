import { createClient, withCookies } from '../supabase'
import { renderCertificatePng } from '../lib/cert-render'
import { serverUpload, deleteFile } from '../lib/imagekit'
import { isUuid } from '../lib/validate'

/** admin OR superadmin — mirrors isAdmin() in the main app's src/lib/roles.ts. */
function isAdmin(role?: string | null): boolean {
  return role === 'admin' || role === 'superadmin'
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

    // Check if a specific userId was requested
    let targetUserId: string | null = null
    try {
      const body = await request.json() as { userId?: string }
      if (body.userId) {
        if (!isUuid(body.userId)) return withCookies(new Response('Invalid user ID', { status: 400 }), outgoing)
        targetUserId = body.userId
      }
    } catch (e) {
      // Ignore JSON parse error if body is empty
    }

    // 2. Fetch all Present registrations
    // A user is 'Present' if they have a check_in_time for this event.
    let query = supabase
      .from('event_daily_attendance')
      .select('user_id, profiles(full_name)')
      .eq('event_id', eventId)
      .not('check_in_time', 'is', null)

    if (targetUserId) {
      query = query.eq('user_id', targetUserId)
    }

    const { data: attendees } = await query

    let finalAttendees: any[] = attendees ? [...attendees] : []

    if (finalAttendees.length === 0) {
      // Volunteers might not have daily attendance check-ins but should still get a certificate
      if (targetUserId) {
        const { data: volunteer } = await supabase
          .from('event_volunteers')
          .select('user_id, profiles(full_name)')
          .eq('event_id', eventId)
          .eq('user_id', targetUserId)
          .eq('status', 'approved')

        if (volunteer && volunteer.length > 0) {
          finalAttendees.push(...volunteer)
        } else {
          return withCookies(new Response('User not found or not checked in', { status: 400 }), outgoing)
        }
      } else {
        return withCookies(new Response('No present attendees found', { status: 400 }), outgoing)
      }
    }

    // Deduplicate users who may have multiple attendance logs for multi-day events
    const uniqueUsers = new Map<string, string>()
    for (const a of finalAttendees) {
      if (!uniqueUsers.has(a.user_id)) {
        uniqueUsers.set(a.user_id, a.profiles?.full_name || 'Participant')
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

    // Process sequentially to avoid taking too long and timing out the request
    for (const [userId, fullName] of Array.from(uniqueUsers.entries())) {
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
          image_url: uploadResult.url,
          image_file_id: uploadResult.fileId,
          issue_date: new Date().toISOString(),
        }).eq('id', existingCert.id)
      } else {
        await supabase.from('certificates').insert({
          user_id: userId,
          event_id: eventId,
          issuer_id: issuerId,
          title: `${event.title} Certificate`,
          description: `Awarded for participating in ${event.title}`,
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
