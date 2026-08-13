import { handleImagekitAuth } from './routes/imagekit-auth'
import { handleEventReportDocxPreflight } from './routes/event-report-docx-preflight'
import { handleAnalyzeCreative } from './routes/analyze-creative'
import { handleEventReport } from './routes/event-report'
import { handleEventReportDocx } from './routes/event-report-docx'
import { handleIssueCertificates } from './routes/issue-certificates'
import { handleExtractSkills } from './routes/extract-skills'
import { handleAttendanceCsv } from './routes/attendance-csv'

export default {
  async fetch(request: Request): Promise<Response> {
    const { pathname } = new URL(request.url)
    const { method } = request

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
