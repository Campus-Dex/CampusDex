'use client'

import { useEffect, useMemo, useState } from 'react'
import { toast } from 'sonner'
import { cn } from '@/lib/utils'
import { EmptyState } from '@/components/ui/empty-state'
import { Skeleton } from '@/components/ui/skeleton'
import {
  Button,
  Field,
  Panel,
  SearchInput,
  Select,
  TextInput,
} from '@/components/gvac/controls'
import { ConfirmDialog } from '@/components/gvac/confirm-dialog'
import { getCourseRoster, issueCertificates } from '@/actions/gvac-faculty'
import { getIssuedCertificates } from '@/actions/gvac-admin'
import type { GvacCourse, GvacRosterStudent } from '@/types/gvac'
import {
  Award,
  CheckCircle2,
  Download,
  Image as ImageIcon,
  Move,
  Type,
  Upload,
  Users,
  Wand2,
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

// Built-in SVG Certificate Preset Template
const DEFAULT_PRESET_SVG = `data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" width="1000" height="700" viewBox="0 0 1000 700"><rect width="1000" height="700" fill="%23f8fafc"/><rect x="30" y="30" width="940" height="640" fill="%23ffffff" stroke="%23cbd5e1" stroke-width="4"/><rect x="45" y="45" width="910" height="610" fill="none" stroke="%23e2e8f0" stroke-width="2"/><rect x="55" y="55" width="890" height="590" fill="none" stroke="%23b45309" stroke-width="1.5" stroke-dasharray="8,4"/><text x="500" y="140" font-family="Georgia, serif" font-size="34" font-weight="bold" fill="%230f172a" text-anchor="middle" letter-spacing="4">CERTIFICATE OF COMPLETION</text><text x="500" y="180" font-family="sans-serif" font-size="14" fill="%2364748b" text-anchor="middle" letter-spacing="2">GATEWAY VALUE ADDED COURSES (GVAC)</text><line x1="400" y1="210" x2="600" y2="210" stroke="%23b45309" stroke-width="2"/><text x="500" y="270" font-family="sans-serif" font-size="15" fill="%23475569" text-anchor="middle">This is to proudly certify that</text><text x="500" y="410" font-family="sans-serif" font-size="15" fill="%23475569" text-anchor="middle">has successfully completed all requirements for the course</text><line x1="200" y1="580" x2="400" y2="580" stroke="%2394a3b8" stroke-width="1.5"/><text x="300" y="605" font-family="sans-serif" font-size="12" fill="%2364748b" text-anchor="middle">Faculty Coordinator Signature</text><line x1="600" y1="580" x2="800" y2="580" stroke="%2394a3b8" stroke-width="1.5"/><text x="700" y="605" font-family="sans-serif" font-size="12" fill="%2364748b" text-anchor="middle">GVAC Office Registrar</text></svg>`

export function AdminCertificatesClient({ courses }: { courses: GvacCourse[] }) {
  const [courseId, setCourseId] = useState(courses[0]?.id ?? '')
  const [roster, setRoster] = useState<GvacRosterStudent[]>([])
  const [issuedIds, setIssuedIds] = useState<Set<string>>(new Set())
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')

  // Template Design State per Course
  const [templateImage, setTemplateImage] = useState<string>(DEFAULT_PRESET_SVG)
  const [sampleName, setSampleName] = useState('Alexander Vance')
  const [posX, setPosX] = useState(50) // percentage
  const [posY, setPosY] = useState(47) // percentage
  const [fontSize, setFontSize] = useState(32)
  const [fontFamily, setFontFamily] = useState('Georgia, serif')
  const [fontColor, setFontColor] = useState('#b45309')
  const [textAlign, setTextAlign] = useState<'center' | 'left' | 'right'>('center')

  // Issuing state
  const [completionDate, setCompletionDate] = useState(TODAY)
  const [confirmingAll, setConfirmingAll] = useState(false)
  const [singleStudent, setSingleStudent] = useState<GvacRosterStudent | null>(null)
  const [working, setWorking] = useState(false)

  const course = courses.find((c) => c.id === courseId)

  // Load course roster & existing issued certificate IDs
  const loadData = async () => {
    if (!courseId) return
    setLoading(true)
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

  // Custom template upload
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
        setTemplateImage(reader.result)
        toast.success('Custom certificate template loaded!')
      }
    }
    reader.readAsDataURL(file)
  }

  const eligibleStudents = useMemo(() => {
    return roster.filter((s) => !issuedIds.has(s.id))
  }, [roster, issuedIds])

  const visibleRoster = useMemo(() => {
    const term = search.trim().toLowerCase()
    if (!term) return roster
    return roster.filter(
      (s) =>
        s.full_name.toLowerCase().includes(term) || (s.roll_no ?? '').toLowerCase().includes(term)
    )
  }, [roster, search])

  // Handle single issuance
  const handleIssueSingle = async () => {
    if (!singleStudent || !courseId) return
    setWorking(true)
    const result = await issueCertificates(courseId, [singleStudent.id], completionDate)
    setWorking(false)
    setSingleStudent(null)

    if (!result.success) return toast.error(result.error)
    toast.success(`Certificate issued for ${singleStudent.full_name}`)
    loadData()
  }

  // Handle Issue All
  const handleIssueAll = async () => {
    if (!courseId || eligibleStudents.length === 0) return
    setWorking(true)
    const ids = eligibleStudents.map((s) => s.id)
    const result = await issueCertificates(courseId, ids, completionDate)
    setWorking(false)
    setConfirmingAll(false)

    if (!result.success) return toast.error(result.error)
    toast.success(`All ${result.data.issued} certificates issued successfully!`)
    loadData()
  }

  return (
    <div className="space-y-6">
      {/* Course Selection Bar */}
      <Panel title="Select Course" description="Choose the course to design certificate layout & issue certificates">
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
          <Field label="Course" className="flex-1">
            <Select
              value={courseId}
              onChange={(e) => setCourseId(e.target.value)}
              options={courses.map((c) => ({ value: c.id, label: `${c.code} — ${c.title}` }))}
            />
          </Field>

          <div className="flex items-center gap-2 pt-2 sm:pt-5">
            <Button
              variant="secondary"
              icon={Wand2}
              onClick={() => setTemplateImage(DEFAULT_PRESET_SVG)}
            >
              Reset Template
            </Button>
            <Button
              icon={Award}
              disabled={eligibleStudents.length === 0}
              onClick={() => setConfirmingAll(true)}
            >
              Issue All ({eligibleStudents.length})
            </Button>
          </div>
        </div>
      </Panel>

      {/* Main Designer Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left Column: Interactive Template Preview Canvas */}
        <div className="lg:col-span-7 space-y-4">
          <Panel
            title="Live Template Preview"
            description="Drag sliders below to position student name on the template canvas"
            bodyClassName="p-4"
          >
            <div className="relative w-full aspect-[1000/700] rounded-2xl overflow-hidden border border-[hsl(var(--border))] bg-slate-900 shadow-xl flex items-center justify-center">
              {/* Template Image Background */}
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={templateImage}
                alt="Certificate Template"
                className="w-full h-full object-contain pointer-events-none"
              />

              {/* Overlaid Student Name Picked Point */}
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
                  fontSize: `${fontSize * 0.75}px`, // scale for preview container
                  color: fontColor,
                  textAlign: textAlign,
                  fontWeight: 'bold',
                }}
              >
                {sampleName || 'Student Name'}
              </div>

              {/* Position Marker Ring */}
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
          <Panel title="Certificate Controls" description="Configure template image, placement & typography">
            <div className="space-y-4">
              {/* Upload Template */}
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

              {/* Sample Student Name */}
              <Field label="Sample Preview Name">
                <TextInput
                  value={sampleName}
                  onChange={(e) => setSampleName(e.target.value)}
                  placeholder="e.g. Johnathan Doe"
                />
              </Field>

              {/* X / Y Position Sliders */}
              <div className="space-y-3 pt-1 border-t border-[hsl(var(--border)/0.4)]">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-bold flex items-center gap-1.5">
                    <Move className="w-3.5 h-3.5 text-blue-500" />
                    <span>Horizontal Position (X)</span>
                  </label>
                  <span className="text-xs font-mono font-bold text-blue-500">{posX}%</span>
                </div>
                <input
                  type="range"
                  min="5"
                  max="95"
                  value={posX}
                  onChange={(e) => setPosX(Number(e.target.value))}
                  className="w-full accent-blue-500 cursor-pointer"
                />

                <div className="flex items-center justify-between pt-1">
                  <label className="text-xs font-bold flex items-center gap-1.5">
                    <Move className="w-3.5 h-3.5 text-blue-500 rotate-90" />
                    <span>Vertical Position (Y)</span>
                  </label>
                  <span className="text-xs font-mono font-bold text-blue-500">{posY}%</span>
                </div>
                <input
                  type="range"
                  min="5"
                  max="95"
                  value={posY}
                  onChange={(e) => setPosY(Number(e.target.value))}
                  className="w-full accent-blue-500 cursor-pointer"
                />
              </div>

              {/* Typography Options */}
              <div className="space-y-3 pt-3 border-t border-[hsl(var(--border)/0.4)]">
                <Field label="Font Family">
                  <Select
                    value={fontFamily}
                    onChange={(e) => setFontFamily(e.target.value)}
                    options={FONTS.map((f) => ({ value: f.value, label: f.label }))}
                  />
                </Field>

                <div className="grid grid-cols-2 gap-3">
                  <Field label="Font Size (px)">
                    <TextInput
                      type="number"
                      min="16"
                      max="72"
                      value={fontSize}
                      onChange={(e) => setFontSize(Number(e.target.value))}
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

                {/* Color Swatches */}
                <Field label="Font Color">
                  <div className="flex items-center gap-2 flex-wrap">
                    {COLORS.map((c) => (
                      <button
                        key={c.hex}
                        type="button"
                        onClick={() => setFontColor(c.hex)}
                        className={cn(
                          'w-7 h-7 rounded-full border-2 transition-all',
                          fontColor === c.hex
                            ? 'scale-110 ring-2 ring-blue-500 border-white'
                            : 'border-transparent hover:scale-105'
                        )}
                        style={{ backgroundColor: c.hex }}
                        title={c.label}
                      />
                    ))}
                    <input
                      type="color"
                      value={fontColor}
                      onChange={(e) => setFontColor(e.target.value)}
                      className="w-7 h-7 rounded-lg border cursor-pointer p-0 bg-transparent"
                      title="Custom Color"
                    />
                  </div>
                </Field>
              </div>
            </div>
          </Panel>
        </div>
      </div>

      {/* Student Certificate Roster & Issue All */}
      <Panel
        title="Course Roster & Certificate Issuance"
        description={
          course
            ? `${roster.length} total students · ${issuedIds.size} issued · ${eligibleStudents.length} pending issuance`
            : undefined
        }
        action={
          <div className="flex items-center gap-2">
            <TextInput
              type="date"
              value={completionDate}
              onChange={(e) => setCompletionDate(e.target.value)}
              aria-label="Completion Date"
              className="w-auto py-1.5 text-xs font-semibold"
            />
            <Button
              icon={Award}
              disabled={eligibleStudents.length === 0}
              onClick={() => setConfirmingAll(true)}
            >
              Issue All ({eligibleStudents.length})
            </Button>
          </div>
        }
        bodyClassName="p-4"
      >
        <SearchInput
          value={search}
          onChange={setSearch}
          placeholder="Search student name or roll number…"
          className="mb-3 max-w-sm"
        />

        {loading ? (
          <div className="space-y-2">
            {[...Array(4)].map((_, i) => (
              <Skeleton key={i} className="h-14 w-full rounded-xl" />
            ))}
          </div>
        ) : roster.length === 0 ? (
          <EmptyState
            icon={Users}
            title="No students allocated"
            description="Students allocated to this course will appear here for certificate issuance."
          />
        ) : visibleRoster.length === 0 ? (
          <EmptyState icon={Users} title="No students match search" description="Try a different query." />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-[hsl(var(--border)/0.5)]">
                  {['Student', 'Roll No', 'Department', 'Certificate Status', 'Action'].map((h) => (
                    <th
                      key={h}
                      className="text-left px-4 py-3 text-[10px] font-bold uppercase tracking-wider text-[hsl(var(--muted-foreground))]"
                    >
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {visibleRoster.map((student) => {
                  const issued = issuedIds.has(student.id)
                  return (
                    <tr key={student.id} className="border-b border-[hsl(var(--border)/0.3)] last:border-0">
                      <td className="px-4 py-3 font-semibold text-xs">{student.full_name}</td>
                      <td className="px-4 py-3 text-xs text-[hsl(var(--muted-foreground))]">
                        {student.roll_no ?? '—'}
                      </td>
                      <td className="px-4 py-3 text-xs text-[hsl(var(--muted-foreground))]">
                        {student.department ?? '—'}
                      </td>
                      <td className="px-4 py-3 text-xs">
                        {issued ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 font-bold text-[11px]">
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            Issued
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-amber-500/15 text-amber-600 dark:text-amber-400 font-bold text-[11px]">
                            Ready to Issue
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-xs">
                        {issued ? (
                          <span className="text-[11px] text-[hsl(var(--muted-foreground))] font-semibold">
                            Completed
                          </span>
                        ) : (
                          <Button
                            size="sm"
                            variant="secondary"
                            icon={Award}
                            onClick={() => setSingleStudent(student)}
                          >
                            Issue Certificate
                          </Button>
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

      {/* Confirm Single Certificate Issuance */}
      <ConfirmDialog
        open={Boolean(singleStudent)}
        title="Issue Certificate?"
        description={`Issue an official course certificate to ${singleStudent?.full_name ?? 'this student'} for ${course?.title ?? 'the course'}.`}
        confirmLabel="Issue Certificate"
        loading={working}
        onCancel={() => setSingleStudent(null)}
        onConfirm={handleIssueSingle}
      />

      {/* Confirm Issue All */}
      <ConfirmDialog
        open={confirmingAll}
        title={`Issue All ${eligibleStudents.length} Certificates?`}
        description={`This will issue official GVAC course certificates to ALL ${eligibleStudents.length} pending eligible students for ${course?.title ?? 'this course'}.`}
        confirmLabel={`Issue All ${eligibleStudents.length} Certificates`}
        loading={working}
        onCancel={() => setConfirmingAll(false)}
        onConfirm={handleIssueAll}
      />
    </div>
  )
}
