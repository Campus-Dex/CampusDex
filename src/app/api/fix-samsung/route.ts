import { NextResponse } from 'next/server'

// ─── DISABLED: one-off maintenance endpoint ─────────────────────────
// This route was a one-time data fix that shifted "Samsung Solve" event
// dates back by 5.5 hours. It was NOT idempotent: every call by ANY
// logged-in user shifted the dates again, silently corrupting event data.
// The fix has already been applied, so the endpoint is permanently
// disabled (410 Gone). The original code is in git history (see commit
// log for api/fix-samsung) if it ever needs to be referenced.
//
// SECURITY NOTE: one-off data-fix scripts should run as local scripts or
// SQL migrations — never as deployed API routes reachable in production.

export async function GET() {
  return NextResponse.json(
    { error: 'This one-time maintenance endpoint has been disabled.' },
    { status: 410 }
  )
}
