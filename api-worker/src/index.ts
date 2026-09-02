import { handleImagekitAuth } from './routes/imagekit-auth'
import { handleEventReportDocxPreflight } from './routes/event-report-docx-preflight'
import { handleAnalyzeCreative } from './routes/analyze-creative'
import { handleEventReport } from './routes/event-report'
import { handleEventReportDocx } from './routes/event-report-docx'
import { handleIssueCertificates } from './routes/issue-certificates'
import { handleExtractSkills } from './routes/extract-skills'
import { handleAttendanceCsv } from './routes/attendance-csv'
import { settleEventRewards } from './routes/settle-event-rewards'
import { accrueLibraryFines } from './routes/accrue-library-fines'
import { rateLimit } from './rate-limit'

export default {
  // Hourly: pay out XP/CC for events that have ended (migration 176).
  // ctx is typed structurally: the root tsconfig also compiles this file and
  // does not load @cloudflare/workers-types, so ExecutionContext is not global there.
  async scheduled(_event: unknown, _env: unknown, ctx: { waitUntil(p: Promise<unknown>): void }): Promise<void> {
    ctx.waitUntil(
      settleEventRewards()
        .then((n) => n > 0 && console.log(`settle_event_rewards: settled ${n} event(s)`))
        .catch((e) => console.error('settle_event_rewards:', e instanceof Error ? e.message : e)),
    )
    // Overdue library fines. Idempotent by construction (migration 189), so
    // sharing the hourly trigger costs nothing and needs no second cron.
    ctx.waitUntil(
      accrueLibraryFines()
        .then((n) => n > 0 && console.log(`accrue_library_fines: wrote ${n} accrual(s)`))
        .catch((e) => console.error('accrue_library_fines:', e instanceof Error ? e.message : e)),
    )
  },

  async fetch(request: Request): Promise<Response> {
    const { pathname } = new URL(request.url)
    const { method } = request

    const limited = rateLimit(request, pathname)
    if (limited) return limited

    if (method === 'GET' && pathname === '/api/imagekit-auth') {
      return handleImagekitAuth(request)
    }

    if (method === 'POST' && pathname === '/api/ai/event-report/docx/preflight') {
      return handleEventReportDocxPreflight(request)
    }

    if (method === 'POST' && pathname === '/api/ai/event-report/docx/analyze-creative') {
      return handleAnalyzeCreative(request)
    }

    if (method === 'POST' && pathname === '/api/ai/event-report') {
      return handleEventReport(request)
    }

    if (method === 'POST' && pathname === '/api/ai/event-report/docx') {
      return handleEventReportDocx(request)
    }

    if (method === 'POST' && pathname === '/api/ai/extract-skills') {
      return handleExtractSkills(request)
    }

    const certMatch = pathname.match(/^\/api\/events\/([^/]+)\/issue-certificates$/)
    if (method === 'POST' && certMatch) {
      return handleIssueCertificates(request, certMatch[1])
    }

    const csvMatch = pathname.match(/^\/api\/events\/([^/]+)\/attendance-csv$/)
    if (method === 'GET' && csvMatch) {
      return handleAttendanceCsv(request, csvMatch[1])
    }

    if (method === 'GET' && pathname === '/.well-known/security.txt') {
      return new Response(
        'Contact: mailto:campusdex1@gmail.com\n' +
          'Expires: 2027-08-13T00:00:00.000Z\n' +
          'Preferred-Languages: en\n',
        { headers: { 'Content-Type': 'text/plain; charset=utf-8' } },
      )
    }

    return new Response('Not found', { status: 404 })
  },
}
