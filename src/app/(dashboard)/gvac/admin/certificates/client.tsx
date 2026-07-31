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
  BookOpen,
  Check,
  CheckCircle2,
  Download,
  Image as ImageIcon,
  Move,
  Save,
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
  { hex: '#b45309', label: 'Classic Gold' },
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

  // Load course-wise saved template config
  useEffect(() => {
    if (!courseId) return
    loadData()

    try {
      const saved = localStorage.getItem(`gvac_cert_template_${courseId}`)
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
  }, [courseId])

  // Save template configuration course-wise
  const saveTemplateConfig = (customImg?: string) => {
    if (!courseId) return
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
      localStorage.setItem(`gvac_cert_template_${courseId}`, JSON.stringify(config))
      toast.success(`Template saved for ${course?.code ?? 'course'}!`)
    } catch (e) {
      toast.error('Failed to save template. Image size may be too large.')
    }
  }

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
        const imgData = reader.result
        setTemplateImage(imgData)
        saveTemplateConfig(imgData)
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
      (student) =>
        student.full_name.toLowerCase().includes(term) || (student.roll_no ?? '').toLowerCase().includes(term)
    )
  }, [roster, search])

  const handleIssueAll = async () => {
    if (!courseId || eligibleStudents.length === 0) return
    setWorking(true)
    const result = await issueCertificates(
      courseId,
      eligibleStudents.map((s) => s.id),
      completionDate
    )
    setWorking(false)
    setConfirmingAll(false)

    if (!result.success) return toast.error(result.error)
    toast.success(`Successfully issued ${result.data.issued} certificates!`)
    loadData()
  }

  const handleIssueSingle = async () => {
    if (!courseId || !singleStudent) return
    setWorking(true)
    const result = await issueCertificates(courseId, [singleStudent.id], completionDate)
    setWorking(false)
    setSingleStudent(null)

    if (!result.success) return toast.error(result.error)
    toast.success(`Certificate issued for ${singleStudent.full_name}!`)
    loadData()
  }

  return (
    <div className="space-y-6">
      {/* Course Selection Tiles */}
      <Panel title="Select Course" description="Click on a course tile to manage its certificate template & issuance">
        {courses.length === 0 ? (
          <EmptyState
            icon={BookOpen}
            title="No courses available"
            description="Create and publish courses to start designing certificate templates."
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

      {/* Main Designer Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left Column: Interactive Template Preview Canvas */}
        <div className="lg:col-span-7 space-y-4">
          <Panel
            title="Live Template Preview"
            description="Drag sliders on the right to position student name on the template canvas"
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

              {/* Overlaid Student Name */}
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
          <Panel
            title="Certificate Controls"
            description="Configure template image, placement & typography"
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

              {/* Sample Name Input */}
              <Field label="Sample Preview Name">
                <TextInput
                  value={sampleName}
                  onChange={(e) => setSampleName(e.target.value)}
                  placeholder="Enter name for live preview…"
                  className="text-xs"
                />
              </Field>

              {/* Position Controls */}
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

              {/* Typography Controls */}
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

      {/* Roster & Issuance Section */}
      <Panel
        title={`Issued Certificates — ${course?.code ?? 'Course'}`}
        description={`${roster.length} allocated students · ${issuedIds.size} issued · ${eligibleStudents.length} eligible for issuance`}
        action={
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1.5">
              <span className="text-xs font-bold text-[hsl(var(--muted-foreground))] whitespace-nowrap">Completion Date:</span>
              <TextInput
                type="date"
                value={completionDate}
                onChange={(e) => setCompletionDate(e.target.value)}
                className="py-1 text-xs w-36"
              />
            </div>
            <Button
              size="sm"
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
          <EmptyState icon={Users} title="No students allocated" description="Allocate students to this course to issue completion certificates." />
        ) : visibleRoster.length === 0 ? (
          <EmptyState icon={Users} title="No students match" description="Try a different search query." />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm border-collapse border border-[hsl(var(--border)/0.5)]">
              <thead>
                <tr className="bg-[hsl(var(--muted)/0.3)]">
                  {['Student', 'Roll No', 'Department', 'Status', 'Action'].map((header, i) => (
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
                  const isIssued = issuedIds.has(student.id)
                  return (
                    <tr key={student.id} className="hover:bg-[hsl(var(--muted)/0.2)]">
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
                        {isIssued ? (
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
                      <td className="px-4 py-3 text-xs whitespace-nowrap border border-[hsl(var(--border)/0.4)]">
                        {!isIssued && (
                          <Button
                            size="sm"
                            variant="secondary"
                            onClick={() => setSingleStudent(student)}
                            className="text-[11px] py-1"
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

      <ConfirmDialog
        open={confirmingAll}
        title="Issue completion certificates?"
        description={`Issue completion certificates for all ${eligibleStudents.length} eligible students in ${course?.title ?? 'this course'} with completion date ${completionDate}?`}
        confirmLabel="Issue All Certificates"
        loading={working}
        onCancel={() => setConfirmingAll(false)}
        onConfirm={handleIssueAll}
      />

      <ConfirmDialog
        open={Boolean(singleStudent)}
        title={`Issue certificate for ${singleStudent?.full_name}?`}
        description={`Mark ${singleStudent?.full_name} complete for ${course?.title} as of ${completionDate}?`}
        confirmLabel="Issue Certificate"
        loading={working}
        onCancel={() => setSingleStudent(null)}
        onConfirm={handleIssueSingle}
      />
    </div>
  )
}
