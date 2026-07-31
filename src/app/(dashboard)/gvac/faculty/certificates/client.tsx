'use client'

import { useEffect, useMemo, useState } from 'react'
import { toast } from 'sonner'
import { cn } from '@/lib/utils'
import { EmptyState } from '@/components/ui/empty-state'
import { Skeleton } from '@/components/ui/skeleton'
import { DashboardContainer } from '@/components/ui/dashboard-container'
import { GvacBackButton } from '@/components/gvac/back-button'
import { Button, Field, Panel, SearchInput, TextInput } from '@/components/gvac/controls'
import { ConfirmDialog } from '@/components/gvac/confirm-dialog'
import { SeatMeter } from '@/components/gvac/badges'
import { getCourseRoster, issueCertificates } from '@/actions/gvac-faculty'
import { getIssuedCertificates } from '@/actions/gvac-admin'
import type { GvacCourse, GvacRosterStudent } from '@/types/gvac'
import { Award, BookOpen, Check, CheckCircle2, Users } from 'lucide-react'

const TODAY = () => new Date().toISOString().slice(0, 10)

export function FacultyCertificatesClient({ courses }: { courses: GvacCourse[] }) {
  const [courseId, setCourseId] = useState(courses[0]?.id ?? '')
  const [roster, setRoster] = useState<GvacRosterStudent[]>([])
  const [issuedIds, setIssuedIds] = useState<Set<string>>(new Set())
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const [completionDate, setCompletionDate] = useState(TODAY)
  const [confirming, setConfirming] = useState(false)
  const [working, setWorking] = useState(false)

  const course = courses.find((c) => c.id === courseId)

  const loadData = async () => {
    if (!courseId) return
    setLoading(true)
    setSelected(new Set())
    const [rosterList, certs] = await Promise.all([
      getCourseRoster(courseId),
      getIssuedCertificates(courseId),
    ])
    setRoster(rosterList)
    setIssuedIds(new Set(certs))
    setLoading(false)
  }

  useEffect(() => {
    loadData()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [courseId])

  const visibleRoster = useMemo(() => {
    const term = search.trim().toLowerCase()
    if (!term) return roster
    return roster.filter(
      (s) =>
        s.full_name.toLowerCase().includes(term) || (s.roll_no ?? '').toLowerCase().includes(term)
    )
  }, [roster, search])

  const toggle = (id: string) => {
    setSelected((current) => {
      const next = new Set(current)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  const handleIssue = async () => {
    if (!courseId) return
    setWorking(true)
    const result = await issueCertificates(courseId, [...selected], completionDate)
    setWorking(false)
    setConfirming(false)

    if (!result.success) return toast.error(result.error)
    toast.success(`${result.data.issued} certificate${result.data.issued === 1 ? '' : 's'} issued successfully!`)
    setSelected(new Set())
    loadData()
  }

  return (
    <DashboardContainer
      backButton={<GvacBackButton href="/gvac/faculty" label="Back to Faculty Portal" />}
      title="Certificates to Issue"
      subtitle="Issue course completion certificates for students enrolled in your assigned courses."
    >
      {/* 1. Course Selection Tiles */}
      <Panel title="Select Course" description="Click on a course tile to manage & issue certificates">
        {courses.length === 0 ? (
          <EmptyState
            icon={BookOpen}
            title="No courses assigned"
            description="You are not currently assigned as coordinator for any active GVAC course."
          />
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
            {courses.map((c) => {
              const isSelected = c.id === courseId
              return (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setCourseId(c.id)}
                  className={cn(
                    'relative text-left p-4 rounded-2xl border transition-all cursor-pointer flex flex-col justify-between gap-3',
                    isSelected
                      ? 'bg-blue-500/10 border-blue-500/50 ring-2 ring-blue-500/50 shadow-md'
                      : 'bg-[hsl(var(--card))] border-[hsl(var(--border)/0.5)] hover:border-blue-500/30 hover:bg-[hsl(var(--muted)/0.3)]'
                  )}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <span className="inline-block px-2 py-0.5 rounded-md bg-blue-500/10 text-blue-500 text-[10px] font-bold tracking-wider uppercase mb-1">
                        {c.code}
                      </span>
                      <h3 className="text-sm font-bold text-[hsl(var(--foreground))] line-clamp-1">{c.title}</h3>
                    </div>
                    {isSelected && (
                      <span className="w-6 h-6 rounded-full bg-blue-500 text-white flex items-center justify-center shrink-0 shadow-sm">
                        <Check className="w-3.5 h-3.5 stroke-[3]" />
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-3 text-[11px] text-[hsl(var(--muted-foreground))] font-semibold pt-2 border-t border-[hsl(var(--border)/0.3)]">
                    <span>{c.duration_weeks} Weeks</span>
                    {c.department && <span>· {c.department}</span>}
                    {c.category && <span>· {c.category}</span>}
                  </div>
                </button>
              )
            })}
          </div>
        )}
      </Panel>

      {course && (
        <div className="p-4 rounded-2xl bg-[hsl(var(--muted)/0.35)] border border-[hsl(var(--border)/0.4)]">
          <SeatMeter course={course} />
        </div>
      )}

      {/* 2. Certificate Issuance Panel */}
      <Panel
        title={`Certificates to Issue — ${course?.code ?? 'Course'}`}
        description={`${roster.length} allocated students · ${issuedIds.size} certificates issued`}
        action={
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1.5">
              <span className="text-xs font-bold text-[hsl(var(--muted-foreground))] whitespace-nowrap">Completion Date:</span>
              <TextInput
                type="date"
                value={completionDate}
                onChange={(e) => setCompletionDate(e.target.value)}
                aria-label="Completion date"
                className="py-1 text-xs w-36"
              />
            </div>
            <Button
              size="sm"
              icon={Award}
              disabled={selected.size === 0}
              onClick={() => setConfirming(true)}
            >
              Issue Certificates ({selected.size})
            </Button>
          </div>
        }
        bodyClassName="p-4"
      >
        <SearchInput
          value={search}
          onChange={setSearch}
          placeholder="Search student by name or roll number…"
          className="mb-3 w-full sm:max-w-sm"
        />

        {loading ? (
          <div className="space-y-2">
            {[...Array(4)].map((_, i) => (
              <Skeleton key={i} className="h-12 w-full rounded-xl" />
            ))}
          </div>
        ) : roster.length === 0 ? (
          <EmptyState
            icon={Users}
            title="No students allocated"
            description="Students allocated to this course will appear here for certificate issuance."
          />
        ) : visibleRoster.length === 0 ? (
          <EmptyState icon={Users} title="No students match" description="Try a different search query." />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm border-collapse border border-[hsl(var(--border)/0.5)]">
              <thead>
                <tr className="bg-[hsl(var(--muted)/0.3)]">
                  <th className="px-4 py-3 border border-[hsl(var(--border)/0.5)] w-10 text-center">
                    <input
                      type="checkbox"
                      aria-label="Select all un-issued students"
                      checked={
                        selected.size > 0 &&
                        selected.size === visibleRoster.filter((s) => !issuedIds.has(s.id)).length
                      }
                      onChange={(e) => {
                        if (e.target.checked) {
                          const unissued = visibleRoster.filter((s) => !issuedIds.has(s.id)).map((s) => s.id)
                          setSelected(new Set(unissued))
                        } else {
                          setSelected(new Set())
                        }
                      }}
                      className="w-4 h-4 rounded accent-blue-500 cursor-pointer"
                    />
                  </th>
                  {['Student', 'Roll No', 'Department', 'Status'].map((header, i) => (
                    <th
                      key={i}
                      className="text-left px-4 py-3 text-[10px] font-bold uppercase tracking-wider text-[hsl(var(--muted-foreground))] whitespace-nowrap border border-[hsl(var(--border)/0.5)]"
                    >
                      {header}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {visibleRoster.map((student) => {
                  const hasCert = issuedIds.has(student.id)
                  const isChecked = selected.has(student.id)
                  return (
                    <tr key={student.id} className="hover:bg-[hsl(var(--muted)/0.2)]">
                      <td className="px-4 py-3 border border-[hsl(var(--border)/0.4)] text-center">
                        <input
                          type="checkbox"
                          disabled={hasCert}
                          aria-label={`Select ${student.full_name}`}
                          checked={isChecked}
                          onChange={() => toggle(student.id)}
                          className="w-4 h-4 rounded accent-blue-500 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                        />
                      </td>
                      <td className="px-4 py-3 font-semibold text-xs whitespace-nowrap border border-[hsl(var(--border)/0.4)]">
                        {student.full_name}
                      </td>
                      <td className="px-4 py-3 text-xs text-[hsl(var(--muted-foreground))] whitespace-nowrap border border-[hsl(var(--border)/0.4)]">
                        {student.roll_no ?? '—'}
                      </td>
                      <td className="px-4 py-3 text-xs text-[hsl(var(--muted-foreground))] whitespace-nowrap border border-[hsl(var(--border)/0.4)]">
                        {student.department ?? '—'}
                      </td>
                      <td className="px-4 py-3 text-xs whitespace-nowrap border border-[hsl(var(--border)/0.4)]">
                        {hasCert ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md bg-emerald-500/10 text-emerald-500 font-bold text-[11px]">
                            <CheckCircle2 className="w-3 h-3" />
                            Issued
                          </span>
                        ) : (
                          <span className="inline-block px-2.5 py-0.5 rounded-md bg-blue-500/10 text-blue-500 font-bold text-[11px]">
                            Eligible
                          </span>
                        )}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </Panel>

      <ConfirmDialog
        open={confirming}
        title="Issue completion certificates?"
        description={`${selected.size} student${selected.size === 1 ? '' : 's'} will be marked complete with completion date ${completionDate} and notified that a certificate is available.`}
        confirmLabel="Issue Certificates"
        loading={working}
        onCancel={() => setConfirming(false)}
        onConfirm={handleIssue}
      />
    </DashboardContainer>
  )
}
