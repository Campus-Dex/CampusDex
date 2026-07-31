'use client'

import { useEffect, useMemo, useState } from 'react'
import { toast } from 'sonner'
import { cn } from '@/lib/utils'
import { EmptyState } from '@/components/ui/empty-state'
import { Skeleton } from '@/components/ui/skeleton'
import { DashboardContainer } from '@/components/ui/dashboard-container'
import { GvacBackButton } from '@/components/gvac/back-button'
import { Button, Field, Panel, SearchInput, Select, TextInput } from '@/components/gvac/controls'
import { ConfirmDialog } from '@/components/gvac/confirm-dialog'
import { SeatMeter } from '@/components/gvac/badges'
import { getCourseRoster, issueCertificates } from '@/actions/gvac-faculty'
import { getIssuedCertificates } from '@/actions/gvac-admin'
import type { GvacCourse, GvacRosterStudent } from '@/types/gvac'
import {
  ArrowLeft,
  Award,
  BookOpen,
  Check,
  CheckCircle2,
  Move,
  Save,
  Upload,
  Users,
} from 'lucide-react'

const TODAY = () => new Date().toISOString().slice(0, 10)

const FONTS = [
  { value: 'Georgia, serif', label: 'Georgia (Classic Serif)' },
  { value: "'Times New Roman', Times, serif", label: 'Times New Roman (Academic)' },
  { value: "'Courier New', monospace", label: 'Courier New (Monospace)' },
  { value: "'Brush Script MT', cursive, sans-serif", label: 'Brush Script (Calligraphy)' },
  { value: 'system-ui, -apple-system, sans-serif', label: 'Inter / System UI (Clean Sans)' },
  { value: "'Trebuchet MS', sans-serif", label: 'Trebuchet (Bold Sans)' },
]

const COLORS = [
  { hex: '#0f172a', label: 'Dark Slate' },
  { hex: '#b45309', label: 'Academic Gold' },
  { hex: '#1e3a8a', label: 'Royal Blue' },
  { hex: '#047857', label: 'Deep Emerald' },
  { hex: '#be123c', label: 'Crimson Red' },
  { hex: '#000000', label: 'Pure Black' },
]

const DEFAULT_PRESET_SVG = `data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" width="1000" height="700" viewBox="0 0 1000 700"><rect width="1000" height="700" fill="%23f8fafc"/><rect x="30" y="30" width="940" height="640" fill="%23ffffff" stroke="%23cbd5e1" stroke-width="4"/><rect x="45" y="45" width="910" height="610" fill="none" stroke="%23e2e8f0" stroke-width="2"/><rect x="55" y="55" width="890" height="590" fill="none" stroke="%23b45309" stroke-width="1.5" stroke-dasharray="8,4"/><text x="500" y="140" font-family="Georgia, serif" font-size="34" font-weight="bold" fill="%230f172a" text-anchor="middle" letter-spacing="4">CERTIFICATE OF COMPLETION</text><text x="500" y="180" font-family="sans-serif" font-size="14" fill="%2364748b" text-anchor="middle" letter-spacing="2">GATEWAY VALUE ADDED COURSES (GVAC)</text><line x1="400" y1="210" x2="600" y2="210" stroke="%23b45309" stroke-width="2"/><text x="500" y="270" font-family="sans-serif" font-size="15" fill="%23475569" text-anchor="middle">This is to proudly certify that</text><text x="500" y="410" font-family="sans-serif" font-size="15" fill="%23475569" text-anchor="middle">has successfully completed all requirements for the course</text><line x1="200" y1="580" x2="400" y2="580" stroke="%2394a3b8" stroke-width="1.5"/><text x="300" y="605" font-family="sans-serif" font-size="12" fill="%2364748b" text-anchor="middle">Faculty Coordinator Signature</text><line x1="600" y1="580" x2="800" y2="580" stroke="%2394a3b8" stroke-width="1.5"/><text x="700" y="605" font-family="sans-serif" font-size="12" fill="%2364748b" text-anchor="middle">GVAC Office Registrar</text></svg>`

export function FacultyCertificatesClient({ courses }: { courses: GvacCourse[] }) {
  const [selectedCourseId, setSelectedCourseId] = useState<string | null>(null)
  const [roster, setRoster] = useState<GvacRosterStudent[]>([])
  const [issuedIds, setIssuedIds] = useState<Set<string>>(new Set())
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')

  // Template Design State per Course
  const [templateImage, setTemplateImage] = useState<string>(DEFAULT_PRESET_SVG)
  const [sampleName, setSampleName] = useState('Alexander Vance')
  const [posX, setPosX] = useState(50)
  const [posY, setPosY] = useState(47)
  const [fontSize, setFontSize] = useState(32)
  const [fontFamily, setFontFamily] = useState('Georgia, serif')
  const [fontColor, setFontColor] = useState('#b45309')
  const [textAlign, setTextAlign] = useState<'center' | 'left' | 'right'>('center')

  // Issuing state
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const [completionDate, setCompletionDate] = useState(TODAY)
  const [confirming, setConfirming] = useState(false)
  const [working, setWorking] = useState(false)

  const selectedCourse = courses.find((c) => c.id === selectedCourseId)

  const loadData = async (courseId: string) => {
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

  // Load course-wise saved template config when a course is selected
  useEffect(() => {
    if (!selectedCourseId) return
    loadData(selectedCourseId)

    try {
      const saved = localStorage.getItem(`gvac_cert_template_${selectedCourseId}`)
      if (saved) {
        const config = JSON.parse(saved)
        if (config.templateImage) setTemplateImage(config.templateImage)
        if (typeof config.posX === 'number') setPosX(config.posX)
        if (typeof config.posY === 'number') setPosY(config.posY)
        if (typeof config.fontSize === 'number') setFontSize(config.fontSize)
        if (config.fontFamily) setFontFamily(config.fontFamily)
        if (config.fontColor) setFontColor(config.fontColor)
        if (config.textAlign) setTextAlign(config.textAlign)
        if (config.sampleName) setSampleName(config.sampleName)
      } else {
        setTemplateImage(DEFAULT_PRESET_SVG)
        setPosX(50)
        setPosY(47)
        setFontSize(32)
        setFontFamily('Georgia, serif')
        setFontColor('#b45309')
        setTextAlign('center')
        setSampleName('Alexander Vance')
      }
    } catch (e) {
      console.error(e)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedCourseId])

  // Save template configuration course-wise
  const saveTemplateConfig = (customImg?: string) => {
    if (!selectedCourseId) return
    const config = {
      templateImage: customImg ?? templateImage,
      posX,
      posY,
      fontSize,
      fontFamily,
      fontColor,
      textAlign,
      sampleName,
    }
    try {
      localStorage.setItem(`gvac_cert_template_${selectedCourseId}`, JSON.stringify(config))
      toast.success(`Template saved for ${selectedCourse?.code ?? 'course'}!`)
    } catch (e) {
      toast.error('Failed to save template. Image size may be too large.')
    }
  }

  const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    if (file.size > 8 * 1024 * 1024) {
      toast.error('Image file size must be less than 8MB')
      return
    }
    const reader = new FileReader()
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        const imgData = reader.result
        setTemplateImage(imgData)
        saveTemplateConfig(imgData)
      }
    }
    reader.readAsDataURL(file)
  }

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
    if (!selectedCourseId) return
    setWorking(true)
    const result = await issueCertificates(selectedCourseId, [...selected], completionDate)
    setWorking(false)
    setConfirming(false)

    if (!result.success) return toast.error(result.error)
    toast.success(`${result.data.issued} certificate${result.data.issued === 1 ? '' : 's'} issued successfully!`)
    setSelected(new Set())
    loadData(selectedCourseId)
  }

  // 1. Initial Course Grid Selection View
  if (!selectedCourseId || !selectedCourse) {
    return (
      <DashboardContainer
        backButton={<GvacBackButton href="/gvac/faculty" label="Back to Faculty Portal" />}
        title="Certificates to Issue"
        subtitle="Select a course to configure its certificate template & issue student certificates."
      >
        <Panel title="Select Course" description="Click on a course tile to open its dedicated certificate workspace">
          {courses.length === 0 ? (
            <EmptyState
              icon={BookOpen}
              title="No courses assigned"
              description="You are not currently assigned as coordinator for any active GVAC course."
            />
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {courses.map((c) => (
                <div
                  key={c.id}
                  onClick={() => setSelectedCourseId(c.id)}
                  className="group relative p-5 rounded-2xl border border-[hsl(var(--border)/0.5)] bg-[hsl(var(--card))] hover:border-blue-500/50 hover:bg-blue-500/5 transition-all cursor-pointer shadow-sm flex flex-col justify-between gap-4"
                >
                  <div>
                    <span className="inline-block px-2.5 py-1 rounded-md bg-blue-500/10 text-blue-500 text-[10px] font-bold tracking-wider uppercase mb-2">
                      {c.code}
                    </span>
                    <h3 className="text-base font-bold text-[hsl(var(--foreground))] group-hover:text-blue-500 transition-colors line-clamp-1">
                      {c.title}
                    </h3>
                    <p className="text-xs text-[hsl(var(--muted-foreground))] mt-1 line-clamp-2">
                      {c.short_description || c.description || 'No description provided.'}
                    </p>
                  </div>

                  <div className="flex items-center justify-between text-xs text-[hsl(var(--muted-foreground))] font-semibold pt-3 border-t border-[hsl(var(--border)/0.3)]">
                    <span>{c.duration_weeks} Weeks</span>
                    <span className="w-8 h-8 rounded-full bg-blue-500/10 text-blue-500 flex items-center justify-center group-hover:bg-blue-500 group-hover:text-white transition-all">
                      <Award className="w-4 h-4" />
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </Panel>
      </DashboardContainer>
    )
  }

  // 2. Dedicated Course Workspace View
  return (
    <DashboardContainer
      backButton={
        <button
          type="button"
          onClick={() => setSelectedCourseId(null)}
          className="w-9 h-9 rounded-full bg-[hsl(var(--muted)/0.6)] flex items-center justify-center text-[hsl(var(--foreground))] hover:bg-blue-500/10 hover:text-blue-500 transition-colors cursor-pointer"
          title="Back to Courses"
        >
          <ArrowLeft className="w-4.5 h-4.5" />
        </button>
      }
      title={`${selectedCourse.code} — ${selectedCourse.title}`}
      subtitle={`Duration: ${selectedCourse.duration_weeks} Weeks ${selectedCourse.department ? `· ${selectedCourse.department}` : ''}`}
    >
      <div className="space-y-6">
        {/* Seat Meter Badge */}
        <div className="p-4 rounded-2xl bg-[hsl(var(--muted)/0.35)] border border-[hsl(var(--border)/0.4)]">
          <SeatMeter course={selectedCourse} />
        </div>

        {/* Live Template Preview & Designer Controls */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Left Column: Live Template Preview Canvas */}
          <div className="lg:col-span-7 space-y-4">
            <Panel
              title="Live Template Preview"
              description="Drag sliders on the right to adjust student name placement for this course"
              bodyClassName="p-4"
            >
              <div className="relative w-full aspect-[1000/700] rounded-2xl overflow-hidden border border-[hsl(var(--border))] bg-slate-900 shadow-xl flex items-center justify-center">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={templateImage}
                  alt="Certificate Template"
                  className="w-full h-full object-contain pointer-events-none"
                />

                <div
                  className="absolute transition-all duration-75 pointer-events-none px-4 py-1 rounded-lg"
                  style={{
                    top: `${posY}%`,
                    left: `${posX}%`,
                    transform:
                      textAlign === 'center'
                        ? 'translate(-50%, -50%)'
                        : textAlign === 'right'
                        ? 'translate(-100%, -50%)'
                        : 'translate(0, -50%)',
                    fontFamily: fontFamily,
                    fontSize: `${fontSize * 0.75}px`,
                    color: fontColor,
                    textAlign: textAlign,
                    fontWeight: 'bold',
                  }}
                >
                  {sampleName || 'Student Name'}
                </div>

                <div
                  className="absolute w-4 h-4 rounded-full border-2 border-blue-500 bg-blue-500/30 pointer-events-none -translate-x-1/2 -translate-y-1/2 animate-pulse"
                  style={{ top: `${posY}%`, left: `${posX}%` }}
                />
              </div>

              <div className="mt-3 flex items-center justify-between text-xs text-[hsl(var(--muted-foreground))]">
                <span>Preview Resolution: 1000 × 700px</span>
                <span className="font-mono font-bold text-blue-500">
                  X: {posX}% · Y: {posY}%
                </span>
              </div>
            </Panel>
          </div>

          {/* Right Column: Customization Controls */}
          <div className="lg:col-span-5 space-y-4">
            <Panel
              title="Certificate Controls"
              description="Upload custom template image & adjust typography"
              action={
                <Button
                  size="sm"
                  icon={Save}
                  onClick={() => saveTemplateConfig()}
                  className="text-xs"
                >
                  Save Template
                </Button>
              }
            >
              <div className="space-y-4">
                <Field label="Upload Custom Template Image">
                  <label className="flex items-center justify-center gap-2 px-4 py-3 rounded-xl border-2 border-dashed border-[hsl(var(--border))] hover:border-blue-500 hover:bg-blue-500/5 cursor-pointer transition-all">
                    <Upload className="w-4 h-4 text-blue-500" />
                    <span className="text-xs font-bold">Choose Custom Template (PNG/JPG)</span>
                    <input
                      type="file"
                      accept="image/png, image/jpeg, image/webp, image/svg+xml"
                      onChange={handleImageUpload}
                      className="hidden"
                    />
                  </label>
                </Field>

                <Field label="Sample Preview Name">
                  <TextInput
                    value={sampleName}
                    onChange={(e) => setSampleName(e.target.value)}
                    placeholder="Enter name for live preview…"
                    className="text-xs"
                  />
                </Field>

                <div className="space-y-3 pt-2 border-t border-[hsl(var(--border)/0.4)]">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold flex items-center gap-1.5">
                      <Move className="w-3.5 h-3.5 text-blue-500" /> Horizontal Position (X)
                    </span>
                    <span className="text-xs font-mono font-bold text-blue-500">{posX}%</span>
                  </div>
                  <input
                    type="range"
                    min="5"
                    max="95"
                    value={posX}
                    onChange={(e) => setPosX(Number(e.target.value))}
                    className="w-full h-2 rounded-lg bg-[hsl(var(--muted))] accent-blue-500 cursor-pointer"
                  />

                  <div className="flex items-center justify-between pt-2">
                    <span className="text-xs font-bold flex items-center gap-1.5">
                      <Move className="w-3.5 h-3.5 text-blue-500" /> Vertical Position (Y)
                    </span>
                    <span className="text-xs font-mono font-bold text-blue-500">{posY}%</span>
                  </div>
                  <input
                    type="range"
                    min="5"
                    max="95"
                    value={posY}
                    onChange={(e) => setPosY(Number(e.target.value))}
                    className="w-full h-2 rounded-lg bg-[hsl(var(--muted))] accent-blue-500 cursor-pointer"
                  />
                </div>

                <div className="space-y-3 pt-2 border-t border-[hsl(var(--border)/0.4)]">
                  <Field label="Font Family">
                    <Select
                      value={fontFamily}
                      onChange={(e) => setFontFamily(e.target.value)}
                      options={FONTS}
                    />
                  </Field>

                  <div className="grid grid-cols-2 gap-3">
                    <Field label="Font Size (px)">
                      <TextInput
                        type="number"
                        min="14"
                        max="72"
                        value={fontSize}
                        onChange={(e) => setFontSize(Number(e.target.value))}
                        className="text-xs"
                      />
                    </Field>
                    <Field label="Text Alignment">
                      <Select
                        value={textAlign}
                        onChange={(e) => setTextAlign(e.target.value as any)}
                        options={[
                          { value: 'center', label: 'Center' },
                          { value: 'left', label: 'Left' },
                          { value: 'right', label: 'Right' },
                        ]}
                      />
                    </Field>
                  </div>

                  <Field label="Font Color">
                    <div className="flex items-center gap-2 pt-1">
                      {COLORS.map((c) => (
                        <button
                          key={c.hex}
                          type="button"
                          onClick={() => setFontColor(c.hex)}
                          className={cn(
                            'w-6 h-6 rounded-full border-2 transition-all cursor-pointer',
                            fontColor === c.hex
                              ? 'border-blue-500 scale-110 shadow-md ring-2 ring-blue-500/30'
                              : 'border-transparent hover:scale-105'
                          )}
                          style={{ backgroundColor: c.hex }}
                          title={c.label}
                        />
                      ))}
                    </div>
                  </Field>
                </div>

                <Button
                  variant="secondary"
                  size="sm"
                  icon={Save}
                  onClick={() => saveTemplateConfig()}
                  className="w-full text-xs mt-2"
                >
                  Save Course Template Configuration
                </Button>
              </div>
            </Panel>
          </div>
        </div>

        {/* Certificate Issuance Roster Table */}
        <Panel
          title={`Certificates to Issue — ${selectedCourse.code}`}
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
      </div>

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
