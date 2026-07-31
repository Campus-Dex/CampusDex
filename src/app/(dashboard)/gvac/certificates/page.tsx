import { redirect } from 'next/navigation'
import { DashboardContainer } from '@/components/ui/dashboard-container'
import { EmptyState } from '@/components/ui/empty-state'
import { Panel } from '@/components/gvac/controls'
import { GvacStatusBadge } from '@/components/gvac/badges'
import { getMyAllocation, getMyCertificates } from '@/actions/gvac'
import { isAdmin, isFaculty } from '@/lib/roles'
import { GVAC_STATUS, formatDuration, formatGvacDate } from '@/lib/gvac'
import { GvacBackButton } from '@/components/gvac/back-button'
import { GvacCertificateCard } from '@/components/gvac/certificate-card'
import { Award } from 'lucide-react'
import { getSessionProfile, getSessionUser } from '@/lib/auth'

export const dynamic = 'force-dynamic'

export default async function StudentCertificatesPage() {
  const user = await getSessionUser()
  if (!user) redirect('/portal')

  const profile = await getSessionProfile()
  if (isAdmin(profile?.role)) redirect('/gvac/admin/reports')
  if (isFaculty(profile?.role)) redirect('/gvac/faculty/certificates')

  const [certificates, allocation] = await Promise.all([getMyCertificates(), getMyAllocation()])

  const completed = allocation?.status === 'completed'
  const inProgress = allocation?.status === 'allocated'

  return (
    <DashboardContainer
      backButton={<GvacBackButton href="/gvac" label="Back to GVAC" />}
      title="Certificates"
      subtitle="Completion status and certificates for your GVAC courses."
    >
      {/* Completion status of the current course */}
      {allocation?.course && (
        <Panel title="Course Completion Status">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="min-w-0">
              <p className="text-sm font-bold">{allocation.course.title}</p>
              <p className="text-xs text-[hsl(var(--muted-foreground))] mt-0.5">
                {allocation.course.code} · {formatDuration(allocation.course.duration_weeks)}
                {allocation.completed_at && ` · Completed ${formatGvacDate(allocation.completed_at)}`}
              </p>
            </div>
            <GvacStatusBadge
              status={completed ? GVAC_STATUS.COURSE_COMPLETED : inProgress ? GVAC_STATUS.COURSE_ACTIVE : GVAC_STATUS.PENDING_REVIEW}
            />
          </div>
        </Panel>
      )}

      {certificates.length === 0 ? (
        <Panel>
          <EmptyState
            icon={Award}
            title="No certificates yet"
            description={
              inProgress
                ? 'Your certificate will appear here once your coordinator marks the course complete.'
                : 'Complete a GVAC course to earn a certificate.'
            }
          />
        </Panel>
      ) : (
        <ul className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {certificates.map((certificate) => (
            <GvacCertificateCard
              key={certificate.id}
              certificate={certificate}
              studentName={profile?.full_name}
            />
          ))}
        </ul>
      )}
    </DashboardContainer>
  )
}
