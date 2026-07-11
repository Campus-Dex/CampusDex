import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { GlobalFonts, createCanvas, loadImage } from '@napi-rs/canvas'
import path from 'path'
import { isAdmin } from '@/lib/roles'
import { isUuid } from '@/lib/security/validate'

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id: eventId } = await params

  try {
    const supabase = await createClient()

    // SECURITY: issuing certificates writes to the certificates table and
    // uploads to ImageKit — only the event organizer or an admin may do it.
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return new NextResponse('Authentication required', { status: 401 })
    if (!isUuid(eventId)) return new NextResponse('Invalid event ID', { status: 400 })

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

    if (!event) return new NextResponse('Event not found', { status: 404 })
    if (!isAdmin(profile?.role) && event.organizer_id !== user.id) {
      return new NextResponse('Not authorized to issue certificates', { status: 403 })
    }
    if (!event.certificate_template_url || event.cert_text_x == null || event.cert_text_y == null) {
      return new NextResponse('Certificate template or coordinates not configured', { status: 400 })
    }

    // Check if a specific userId was requested
    let targetUserId = null
    try {
      const body = await request.json()
      if (body.userId) {
        if (!isUuid(body.userId)) return new NextResponse('Invalid user ID', { status: 400 })
        targetUserId = body.userId
      }
    } catch (e) {
      // Ignore JSON parse error if body is empty
    }

    // 2. Fetch all Present registrations
    // A user is 'Present' if they have a check_in_time for this event. 
    // We'll just look at the event_registrations and check if there is an entry in event_daily_attendance.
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
      // For volunteers, they might not have daily attendance check-ins but we still want to issue them a certificate
      // Let's also check if the targetUserId is an approved volunteer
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
          return new NextResponse('User not found or not checked in', { status: 400 })
        }
      } else {
        return new NextResponse('No present attendees found', { status: 400 })
      }
    }

    // Use a Map to deduplicate users just in case they have multiple attendance logs for multi-day events
    const uniqueUsers = new Map()
    for (const a of finalAttendees) {
      if (!uniqueUsers.has(a.user_id)) {
        uniqueUsers.set(a.user_id, a.profiles?.full_name || 'Participant')
      }
    }

    // 3. Load the template image
    let image
    try {
      image = await loadImage(event.certificate_template_url)
    } catch (err) {
      console.error('Failed to load certificate template image:', err)
      return new NextResponse('Failed to load certificate template', { status: 500 })
    }

    const canvas = createCanvas(image.width, image.height)
    const ctx = canvas.getContext('2d')

    const fontSize = event.cert_font_size || 40
    const fontColor = event.cert_text_color || '#000000'
    const fontStr = `bold ${fontSize}px sans-serif`

    // 4. Generate and Upload for each user
    let generatedCount = 0

    // To prevent taking too long and timing out the request, we can process them sequentially
    for (const [userId, fullName] of Array.from(uniqueUsers.entries())) {
      // Clear and draw base image
      ctx.clearRect(0, 0, canvas.width, canvas.height)
      ctx.drawImage(image, 0, 0, canvas.width, canvas.height)

      // Draw the name
      ctx.font = fontStr
      ctx.fillStyle = fontColor
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      
      ctx.fillText(fullName as string, event.cert_text_x, event.cert_text_y)

      // Get Buffer
      const buffer = canvas.toBuffer('image/png')

      // Upload to ImageKit (issuer is the authenticated caller verified above)
      const issuerId = user.id
      const certFileName = `${eventId}_${userId}_${Date.now()}.png`
      
      console.log(`Uploading certificate for user ${userId}, file: ${certFileName}`)
      
      const { uploadBufferToImageKit } = await import('@/actions/imagekit-actions')
      const uploadResult = await uploadBufferToImageKit(buffer, 'certificates', certFileName)

      if (uploadResult.error) {
        console.error('Upload error:', uploadResult.error)
        continue
      }

      console.log('Upload success:', uploadResult.data!.url)

      // Insert/Update into certificates table
      // Check if it already exists
      const { data: existingCert } = await supabase
        .from('certificates')
        .select('id, image_file_id')
        .eq('user_id', userId)
        .eq('event_id', eventId)
        .single()

      if (existingCert) {
        // Clean up old certificate image
        if (existingCert.image_file_id) {
          const { deleteFile } = await import('@/lib/imagekit')
          deleteFile(existingCert.image_file_id).catch(console.error)
        }
        await supabase.from('certificates').update({
          image_url: uploadResult.data!.url,
          image_file_id: uploadResult.data!.fileId,
          issue_date: new Date().toISOString()
        }).eq('id', existingCert.id)
      } else {
        await supabase.from('certificates').insert({
          user_id: userId,
          event_id: eventId,
          issuer_id: issuerId,
          title: `${event.title} Certificate`,
          description: `Awarded for participating in ${event.title}`,
          image_url: uploadResult.data!.url,
          image_file_id: uploadResult.data!.fileId,
          issue_date: new Date().toISOString()
        } as any)
      }

      generatedCount++
    }

    return NextResponse.json({ success: true, count: generatedCount })
    
  } catch (error: any) {
    console.error('Issue certificates error:', error)
    return new NextResponse(error.message, { status: 500 })
  }
}
