/**
 * CampusDex — Resend Email Service Client
 * 
 * Provides transactional and broadcast email integration using the Resend REST API.
 * Compatible with Next.js Server Actions, API Routes, and Cloudflare Workers runtime.
 */

export interface EmailRecipient {
  email: string
  name?: string
}

export interface SendEmailOptions {
  to: EmailRecipient | EmailRecipient[]
  subject: string
  html: string
  text?: string
  fromEmail?: string
  fromName?: string
}

const RESEND_API_URL = 'https://api.resend.com/emails'

/**
 * Low-level email sender using Resend HTTP API
 */
export async function sendEmail(options: SendEmailOptions): Promise<{ success: boolean; id?: string; error?: string }> {
  const apiKey = process.env.RESEND_API_KEY
  if (!apiKey) {
    console.warn('[Resend] RESEND_API_KEY is not set in environment variables. Email skipped.')
    return { success: false, error: 'RESEND_API_KEY is missing' }
  }

  const recipients = Array.isArray(options.to) ? options.to : [options.to]
  const defaultFrom = process.env.RESEND_FROM_EMAIL || 'CampusDex <onboarding@resend.dev>'

  const payload = {
    from: options.fromEmail && options.fromName ? `${options.fromName} <${options.fromEmail}>` : defaultFrom,
    to: recipients.map(r => r.email),
    subject: options.subject,
    html: options.html,
    text: options.text || options.html.replace(/<[^>]+>/g, ''),
  }

  try {
    const response = await fetch(RESEND_API_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${apiKey}`,
      },
      body: JSON.stringify(payload),
    })

    if (!response.ok) {
      const errorText = await response.text()
      console.error(`[Resend Error ${response.status}]:`, errorText)
      return { success: false, error: `Resend API returned ${response.status}: ${errorText}` }
    }

    const resData = await response.json().catch(() => ({}))
    console.log(`[Resend] Email successfully sent to ${recipients.length} recipient(s). Subject: "${options.subject}"`)
    return { success: true, id: resData.id || 'sent' }
  } catch (err: any) {
    console.error('[Resend Exception]:', err)
    return { success: false, error: err?.message || 'Unknown network error' }
  }
}

// ─── TRANSACTIONAL TEMPLATES ──────────────────────────────────────

/**
 * Send Event Registration Confirmation with QR Code Ticket details
 */
export async function sendEventRegistrationTicketEmail(data: {
  toEmail: string
  toName: string
  eventTitle: string
  eventDate?: string
  eventLocation?: string
  ticketId?: string
}) {
  const html = `
    <!DOCTYPE html>
    <html>
      <head>
        <meta charset="utf-8">
        <style>
          body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; background-color: #090d16; color: #e2e8f0; margin: 0; padding: 20px; }
          .container { max-width: 560px; margin: 0 auto; background: #131b2e; border: 1px solid #1e293b; border-radius: 16px; overflow: hidden; }
          .header { background: linear-gradient(135deg, #3b82f6 0%, #6366f1 100%); padding: 32px 24px; text-align: center; color: white; }
          .header h1 { margin: 0; font-size: 24px; font-weight: 800; letter-spacing: -0.5px; }
          .header p { margin: 8px 0 0; opacity: 0.9; font-size: 14px; }
          .content { padding: 32px 24px; }
          .ticket-card { background: #1c2640; border: 1px dashed #3b82f6; border-radius: 12px; padding: 20px; margin: 20px 0; text-align: center; }
          .event-title { font-size: 20px; font-weight: 700; color: #ffffff; margin-bottom: 12px; }
          .detail-row { display: flex; justify-content: space-between; margin: 8px 0; font-size: 14px; color: #94a3b8; }
          .detail-value { color: #f8fafc; font-weight: 600; }
          .badge { display: inline-block; background: rgba(59, 130, 246, 0.15); color: #60a5fa; border: 1px solid rgba(59, 130, 246, 0.3); padding: 4px 12px; border-radius: 20px; font-size: 12px; font-weight: 600; text-transform: uppercase; }
          .footer { padding: 20px; text-align: center; font-size: 12px; color: #64748b; border-top: 1px solid #1e293b; }
          .btn { display: inline-block; background: #3b82f6; color: #ffffff; text-decoration: none; padding: 12px 28px; border-radius: 10px; font-weight: 600; font-size: 14px; margin-top: 16px; }
        </style>
      </head>
      <body>
        <div class="container">
          <div class="header">
            <span class="badge">Registration Confirmed</span>
            <h1>CampusDex Event Ticket</h1>
            <p>Show this pass at the event entrance for QR check-in</p>
          </div>
          <div class="content">
            <p>Hi <strong>${data.toName}</strong>,</p>
            <p>Your spot for <strong>${data.eventTitle}</strong> is officially reserved!</p>
            
            <div class="ticket-card">
              <div class="event-title">${data.eventTitle}</div>
              ${data.eventDate ? `<div class="detail-row"><span>Date & Time:</span><span class="detail-value">${data.eventDate}</span></div>` : ''}
              ${data.eventLocation ? `<div class="detail-row"><span>Venue:</span><span class="detail-value">${data.eventLocation}</span></div>` : ''}
              ${data.ticketId ? `<div class="detail-row"><span>Ticket Pass ID:</span><span class="detail-value" style="font-family: monospace;">${data.ticketId}</span></div>` : ''}
            </div>

            <p style="text-align: center;">You can view and present your digital QR pass anytime on the CampusDex Portal.</p>
          </div>
          <div class="footer">
            <p>© CampusDex — Multi-Tenant Campus Engagement System</p>
          </div>
        </div>
      </body>
    </html>
  `

  return sendEmail({
    to: { email: data.toEmail, name: data.toName },
    subject: `[Ticket Confirmed] ${data.eventTitle}`,
    html,
  })
}

/**
 * Send Campus Broadcast Email to multiple recipients or individual user
 */
export async function sendBroadcastEmail(data: {
  recipients: EmailRecipient[]
  title: string
  content: string
  senderName?: string
}) {
  if (data.recipients.length === 0) return { success: true }

  const html = `
    <!DOCTYPE html>
    <html>
      <head>
        <meta charset="utf-8">
        <style>
          body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; background-color: #090d16; color: #e2e8f0; margin: 0; padding: 20px; }
          .container { max-width: 560px; margin: 0 auto; background: #131b2e; border: 1px solid #1e293b; border-radius: 16px; padding: 32px 24px; }
          .badge { display: inline-block; background: rgba(99, 102, 241, 0.15); color: #818cf8; border: 1px solid rgba(99, 102, 241, 0.3); padding: 4px 12px; border-radius: 20px; font-size: 12px; font-weight: 600; margin-bottom: 16px; }
          h2 { color: #ffffff; margin-top: 0; font-size: 22px; }
          .body-content { background: #1c2640; border-radius: 12px; padding: 20px; line-height: 1.6; color: #cbd5e1; white-space: pre-wrap; font-size: 15px; margin: 20px 0; }
          .footer { font-size: 12px; color: #64748b; text-align: center; margin-top: 24px; }
        </style>
      </head>
      <body>
        <div class="container">
          <span class="badge">Campus Announcement</span>
          <h2>${data.title}</h2>
          <div class="body-content">${data.content}</div>
          <div class="footer">
            <p>Sent via CampusDex Broadcast by ${data.senderName || 'Campus Administration'}</p>
          </div>
        </div>
      </body>
    </html>
  `

  return sendEmail({
    to: data.recipients,
    subject: `[Campus Alert] ${data.title}`,
    html,
  })
}

/**
 * Send Club Membership Status Notification
 */
export async function sendClubMembershipStatusEmail(data: {
  toEmail: string
  toName: string
  clubName: string
  role?: string
  status: 'approved' | 'rejected'
}) {
  const isApproved = data.status === 'approved'
  const badgeColor = isApproved ? '#22c55e' : '#ef4444'

  const html = `
    <!DOCTYPE html>
    <html>
      <head>
        <meta charset="utf-8">
        <style>
          body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; background-color: #090d16; color: #e2e8f0; margin: 0; padding: 20px; }
          .container { max-width: 560px; margin: 0 auto; background: #131b2e; border: 1px solid #1e293b; border-radius: 16px; padding: 32px 24px; }
          .status-badge { display: inline-block; background: ${isApproved ? 'rgba(34, 197, 94, 0.15)' : 'rgba(239, 68, 68, 0.15)'}; color: ${badgeColor}; border: 1px solid ${isApproved ? 'rgba(34, 197, 94, 0.3)' : 'rgba(239, 68, 68, 0.3)'}; padding: 4px 12px; border-radius: 20px; font-size: 12px; font-weight: 700; text-transform: uppercase; margin-bottom: 16px; }
          h2 { color: #ffffff; margin-top: 0; font-size: 22px; }
          .card { background: #1c2640; border-radius: 12px; padding: 20px; color: #cbd5e1; margin: 20px 0; }
          .footer { font-size: 12px; color: #64748b; text-align: center; margin-top: 24px; }
        </style>
      </head>
      <body>
        <div class="container">
          <span class="status-badge">Membership ${isApproved ? 'Approved' : 'Declined'}</span>
          <h2>Update on your ${data.clubName} Application</h2>
          <div class="card">
            <p>Hi <strong>${data.toName}</strong>,</p>
            ${isApproved 
              ? `<p>Congratulations! Your request to join <strong>${data.clubName}</strong> ${data.role ? `as <em>${data.role}</em>` : ''} has been approved!</p><p>Head over to CampusDex to check out upcoming club events, announcements, and team tasks.</p>`
              : `<p>Your membership application for <strong>${data.clubName}</strong> has been reviewed and was not accepted at this time.</p>`
            }
          </div>
          <div class="footer">
            <p>© CampusDex — Multi-Tenant Campus Engagement</p>
          </div>
        </div>
      </body>
    </html>
  `

  return sendEmail({
    to: { email: data.toEmail, name: data.toName },
    subject: `[Club Status] ${data.clubName} Application ${isApproved ? 'Approved!' : 'Update'}`,
    html,
  })
}

/**
 * Send Profile Completion Reminder Email
 */
export async function sendProfileReminderEmail(data: {
  toEmail: string
  toName: string
  profileUrl?: string
}) {
  const profileUrl = data.profileUrl || 'https://ge.campusdex.com/profile'
  const html = `
    <!DOCTYPE html>
    <html lang="en">
    <head>
      <meta charset="utf-8">
      <meta name="viewport" content="width=device-width, initial-scale=1.0">
      <style>
        body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; background-color: #f0f4f9; color: #334155; margin: 0; padding: 24px 16px; -webkit-font-smoothing: antialiased; }
        .wrapper { max-width: 580px; margin: 0 auto; background: #ffffff; border: 1px solid #e2e8f0; border-radius: 16px; overflow: hidden; box-shadow: 0 10px 25px -5px rgba(0, 50, 150, 0.08); }
        .header-banner { width: 100%; display: block; line-height: 0; background: #ffffff; }
        .header-banner img { width: 100%; max-width: 100%; height: auto; display: block; border-top-left-radius: 15px; border-top-right-radius: 15px; }
        .content { padding: 36px 32px 32px; font-size: 15px; line-height: 1.65; color: #334155; }
        .greeting { font-size: 20px; font-weight: 800; color: #0f172a; margin-bottom: 14px; letter-spacing: -0.3px; }
        .greeting span { color: #0066ff; }
        .card { background: #f0f7ff; border: 1px solid #bfdbfe; border-radius: 12px; padding: 22px 20px; margin: 24px 0; }
        .card-title { font-size: 15px; font-weight: 700; color: #0052cc; margin-top: 0; margin-bottom: 12px; display: flex; align-items: center; }
        .checklist { margin: 0; padding-left: 20px; }
        .checklist li { margin-bottom: 9px; color: #1e293b; font-size: 14px; }
        .checklist li:last-child { margin-bottom: 0; }
        .checklist li strong { color: #0f172a; }
        .btn-container { text-align: center; margin: 32px 0 20px; }
        .btn { display: inline-block; background: linear-gradient(135deg, #0066ff 0%, #0047cc 100%); color: #ffffff !important; text-decoration: none; padding: 14px 38px; border-radius: 10px; font-weight: 700; font-size: 15px; letter-spacing: 0.2px; box-shadow: 0 4px 14px 0 rgba(0, 102, 255, 0.38); }
        .note { font-size: 13px; color: #64748b; text-align: center; margin-top: 20px; }
        .footer { padding: 24px; text-align: center; font-size: 12px; color: #64748b; border-top: 1px solid #e2e8f0; background: #f8fafc; }
        .footer a { color: #0066ff; text-decoration: none; }
      </style>
    </head>
    <body>
      <div class="wrapper">
        <div class="header-banner">
          <img src="https://ik.imagekit.io/campusdex1/email-assets/campusdex-email-header-banner-v2.png" alt="CampusDex" width="580" style="width: 100%; max-width: 100%; height: auto; display: block; border-top-left-radius: 15px; border-top-right-radius: 15px;" />
        </div>
        <div class="content">
          <div class="greeting">Hi <span>${data.toName || 'Student'}</span>, 👋</div>
          <p>We noticed your <strong>CampusDex Student Profile</strong> is still missing key academic details. To ensure your verified student badge is active and you have full access to campus events, clubs, attendance check-ins, and digital certificates, please complete your profile setup.</p>
          
          <div class="card">
            <div class="card-title">📝 Quick Details Required:</div>
            <ul class="checklist">
              <li><strong>Official University Roll Number</strong> (e.g. 24010001000 or GE/2026/000)</li>
              <li><strong>Department & Degree Program</strong> (e.g. B.Tech CSE, BCA, BBA, B.Pharma)</li>
              <li><strong>Admission Batch & Current Semester</strong></li>
            </ul>
          </div>

          <div class="btn-container">
            <a href="${profileUrl}" class="btn" target="_blank">Complete Profile Now →</a>
          </div>

          <p class="note">
            ⚡ It takes less than 60 seconds to update!
          </p>
        </div>
        <div class="footer">
          <p>© 2026 CampusDex · Gateway Education Campus Portal</p>
          <p>If you have already updated your details, you can safely ignore this email.</p>
        </div>
      </div>
    </body>
    </html>
  `

  return sendEmail({
    to: { email: data.toEmail, name: data.toName },
    subject: 'Action Required: Complete Your CampusDex Student Profile',
    html,
  })
}

/**
 * Send Roll Number Reminder Email (Category 1: Branch set, missing roll number)
 */
export async function sendRollNumberReminderEmail(data: {
  toEmail: string
  toName: string
  department?: string
  course?: string
  batch?: string
  settingsUrl?: string
}) {
  const settingsUrl = data.settingsUrl || 'https://ge.campusdex.com/settings'
  const html = `
    <!DOCTYPE html>
    <html lang="en">
    <head>
      <meta charset="utf-8">
      <meta name="viewport" content="width=device-width, initial-scale=1.0">
      <title>Action Required: Add Your Official Roll Number</title>
      <style>
        body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; background-color: #f0f4f9; color: #334155; margin: 0; padding: 24px 16px; -webkit-font-smoothing: antialiased; }
        .wrapper { max-width: 580px; margin: 0 auto; background: #ffffff; border: 1px solid #e2e8f0; border-radius: 16px; overflow: hidden; box-shadow: 0 10px 25px -5px rgba(0, 50, 150, 0.08); }
        .header-banner { width: 100%; display: block; line-height: 0; background: #ffffff; }
        .header-banner img { width: 100%; max-width: 100%; height: auto; display: block; border-top-left-radius: 15px; border-top-right-radius: 15px; }
        .content { padding: 36px 32px 32px; font-size: 15px; line-height: 1.65; color: #334155; }
        .greeting { font-size: 20px; font-weight: 800; color: #0f172a; margin-bottom: 14px; letter-spacing: -0.3px; }
        .greeting span { color: #0066ff; }
        .card { background: #f0f7ff; border: 1px solid #bfdbfe; border-radius: 12px; padding: 20px; margin: 22px 0; }
        .card-title { font-size: 15px; font-weight: 700; color: #0052cc; margin-top: 0; margin-bottom: 12px; }
        .status-table { width: 100%; font-size: 14px; border-collapse: collapse; }
        .status-table td { padding: 5px 0; }
        .status-label { color: #64748b; width: 40%; }
        .status-val { font-weight: 600; color: #0f172a; }
        .status-missing { font-weight: 700; color: #dc2626; }
        .btn-container { text-align: center; margin: 30px 0 18px; }
        .btn { display: inline-block; background: linear-gradient(135deg, #0066ff 0%, #0047cc 100%); color: #ffffff !important; text-decoration: none; padding: 14px 38px; border-radius: 10px; font-weight: 700; font-size: 15px; letter-spacing: 0.2px; box-shadow: 0 4px 14px 0 rgba(0, 102, 255, 0.38); }
        .tip { font-size: 13px; color: #64748b; text-align: center; margin-top: 16px; }
        .tip code { background: #e2e8f0; padding: 2px 6px; border-radius: 4px; font-size: 12px; color: #0f172a; font-family: monospace; }
        .footer { padding: 24px; text-align: center; font-size: 12px; color: #64748b; border-top: 1px solid #e2e8f0; background: #f8fafc; }
      </style>
    </head>
    <body>
      <div class="wrapper">
        <div class="header-banner">
          <img src="https://ik.imagekit.io/campusdex1/email-assets/campusdex-email-header-banner-v2.png" alt="CampusDex" width="580" style="width: 100%; max-width: 100%; height: auto; display: block; border-top-left-radius: 15px; border-top-right-radius: 15px;" />
        </div>
        <div class="content">
          <div class="greeting">Hi <span>${data.toName || 'Student'}</span>, 👋</div>
          <p>Your <strong>${data.course || 'Degree Program'}</strong> profile on CampusDex is almost ready! We noticed your <strong>Official Roll Number</strong> has not been added yet.</p>
          
          <p>A verified roll number is required to participate in official campus events, join clubs, record attendance check-ins, and receive verifiable digital certificates.</p>

          <div class="card">
            <div class="card-title">📋 Your Academic Profile Status:</div>
            <table class="status-table">
              <tr>
                <td class="status-label">Department:</td>
                <td class="status-val">${data.department || 'Dept of Computer Science (DCS)'}</td>
              </tr>
              <tr>
                <td class="status-label">Program & Batch:</td>
                <td class="status-val">${data.course || 'B.Tech CSE'} (${data.batch || '2026-2030'})</td>
              </tr>
              <tr>
                <td class="status-label">Roll Number:</td>
                <td class="status-missing">⚠️ Missing — Action Required</td>
              </tr>
            </table>
          </div>

          <div class="btn-container">
            <a href="${settingsUrl}" class="btn" target="_blank">Add Roll Number in Settings →</a>
          </div>

          <p class="tip">
            💡 <em>Freshers (2026 Batch): Please enter your roll number in the standard <code>GE/2026/XXX</code> format.</em>
          </p>
        </div>
        <div class="footer">
          <p style="margin: 0 0 6px;">© 2026 CampusDex · Gateway Education Student Community</p>
          <p style="margin: 0;">If you have already updated your details, you can safely ignore this email.</p>
        </div>
      </div>
    </body>
    </html>
  `

  return sendEmail({
    to: { email: data.toEmail, name: data.toName },
    subject: 'Action Required: Add Your Official Roll Number on CampusDex',
    html,
  })
}


