'use client'

import { useState, useEffect } from 'react'
import { fetchResources, fetchCourses, fetchPyqSubjects, addResource, deleteResource, replaceResourceFile, renameResource, type ResourceKind, type ResourceRow } from '@/actions/academics'
import { useUpload } from '@/hooks/useUpload'
import { FileText, Loader2, Trash2, ExternalLink, Upload as UploadIcon, CheckCircle2, RefreshCw, Pencil, Check, X } from 'lucide-react'
import { toast } from 'sonner'
import { cn } from '@/lib/utils'

const inputCls = 'w-full px-3.5 py-2.5 rounded-xl bg-[hsl(var(--muted)/0.5)] border border-[hsl(var(--border))] text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/30'

/** One admin tab per kind: <AcademicsTab kind="syllabus" /> and <AcademicsTab kind="pyq" />. */
export function AcademicsTab({ kind }: { kind: ResourceKind }) {
  const [rows, setRows] = useState<ResourceRow[]>([])
  const [courses, setCourses] = useState<string[]>([])
  const [subjects, setSubjects] = useState<string[]>([])
  const [loading, setLoading] = useState(true)
  const [tick, setTick] = useState(0)

  const [title, setTitle] = useState('')
  const [subject, setSubject] = useState('')
  const [course, setCourse] = useState('')
  const [semester, setSemester] = useState('')
  const [examYear, setExamYear] = useState('')
  const [file, setFile] = useState<{ url: string; fileId: string; name: string } | null>(null)
  // Uploads straight to ImageKit the moment a file is picked — no separate "upload" click.
  const { upload, isUploading, progress } = useUpload({ folder: kind === 'pyq' ? 'pyqs' : 'syllabus', onError: m => toast.error(m) })
  const [saving, setSaving] = useState(false)
  const [armed, setArmed] = useState<string | null>(null)
  const [replacing, setReplacing] = useState<string | null>(null)
  const [editing, setEditing] = useState<{ id: string; title: string } | null>(null)

  useEffect(() => { fetchCourses().then(setCourses) }, [])
  useEffect(() => {
    setLoading(true)
    fetchResources(kind).then(r => {
      if (r.error) toast.error(r.error)
      setRows(r.resources)
      setLoading(false)
    })
    if (kind === 'pyq') fetchPyqSubjects().then(setSubjects)
  }, [kind, tick])

  async function onPick(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0]
    e.target.value = ''
    if (!f) return
    const r = await upload(f)
    if (r) setFile({ url: r.url, fileId: r.fileId, name: f.name })
  }

  async function onAdd(e: React.FormEvent) {
    e.preventDefault()
    if (!file) { toast.error('Choose a file first.'); return }
    setSaving(true)
    const res = await addResource({
      kind, title, subject, course,
      semester: Number(semester),
      examYear: examYear ? Number(examYear) : null,
      fileUrl: file.url, fileId: file.fileId,
    })
    setSaving(false)
    if (res.error) { toast.error(res.error); return }
    toast.success(res.success!)
    setTitle(''); setSemester(''); setExamYear(''); setFile(null)
    // Keep the subject: the next paper usually goes into the same folder.
    setTick(t => t + 1)
  }

  async function onRename(e: React.FormEvent) {
    e.preventDefault()
    if (!editing) return
    const res = await renameResource(editing.id, editing.title)
    if (res.error) { toast.error(res.error); return }
    toast.success(res.success!)
    setEditing(null)
    setTick(t => t + 1)
  }

  async function onReplace(r: ResourceRow, e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0]
    e.target.value = ''
    if (!f) return
    setReplacing(r.id)
    const up = await upload(f)
    if (up) {
      const res = await replaceResourceFile(r.id, up.url, up.fileId)
      if (res.error) toast.error(res.error)
      else { toast.success(res.success!); setTick(t => t + 1) }
    }
    setReplacing(null)
  }

  // Deleting also removes the file from ImageKit, so the first click only arms the button.
  async function onDelete(r: ResourceRow) {
    if (armed !== r.id) {
      setArmed(r.id)
      setTimeout(() => setArmed(a => (a === r.id ? null : a)), 4000)
      return
    }
    setArmed(null)
    const res = await deleteResource(r.id)
    if (res.error) toast.error(res.error)
    else { toast.success(res.success!); setTick(t => t + 1) }
  }

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Upload form */}
      <form onSubmit={onAdd} className="glass rounded-2xl p-5 space-y-4">
        <h3 className="font-semibold text-sm">Add {kind === 'pyq' ? 'a question paper' : 'a subject syllabus'}</h3>
        {kind === 'syllabus'
          ? <p className="text-xs text-[hsl(var(--muted-foreground))]">Upload one file per subject so students can search for exactly the subject they need.</p>
          : <p className="text-xs text-[hsl(var(--muted-foreground))]">Papers are grouped into a folder per subject. Type the subject name — pick an existing one to add to that folder.</p>}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {kind === 'pyq' ? (
            <div>
              <input list="pyq-subjects" value={subject} onChange={e => setSubject(e.target.value)} placeholder="Subject folder, e.g. Multimedia Technology" required className={inputCls} />
              <datalist id="pyq-subjects">{subjects.map(x => <option key={x} value={x} />)}</datalist>
            </div>
          ) : (
            <input value={title} onChange={e => setTitle(e.target.value)} placeholder="Subject, e.g. Data Structures" required className={inputCls} />
          )}
          <select value={course} onChange={e => setCourse(e.target.value)} required className={inputCls}>
            <option value="">Course</option>
            {courses.map(c => <option key={c} value={c}>{c}</option>)}
          </select>
          <select value={semester} onChange={e => setSemester(e.target.value)} required className={inputCls}>
            <option value="">Semester</option>
            {Array.from({ length: 8 }, (_, i) => i + 1).map(n => <option key={n} value={n}>Semester {n}</option>)}
          </select>
          {kind === 'pyq' && (
            <input type="number" min={2000} max={2100} value={examYear} onChange={e => setExamYear(e.target.value)} placeholder="Exam year, e.g. 2025" required className={inputCls} />
          )}
          {kind === 'pyq' && (
            <input value={title} onChange={e => setTitle(e.target.value)} placeholder="Paper label (optional), e.g. End Sem / Mid Term" className={inputCls} />
          )}
        </div>
        <label className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-xl bg-[hsl(var(--muted))] hover:bg-[hsl(var(--muted))]/80 cursor-pointer">
          <input type="file" accept="application/pdf,image/jpeg,image/png,image/webp" onChange={onPick} disabled={isUploading} className="hidden" />
          {isUploading ? <Loader2 className="w-4 h-4 animate-spin" /> : file ? <CheckCircle2 className="w-4 h-4 text-emerald-500" /> : <UploadIcon className="w-4 h-4" />}
          {isUploading ? `Uploading… ${progress.percentage}%` : file ? `${file.name} — change` : 'Choose PDF or image'}
        </label>
        <div className="flex justify-end">
          <button type="submit" disabled={saving || isUploading || !file} className="px-5 py-2.5 gradient-primary text-white rounded-xl text-xs font-bold flex items-center gap-2 disabled:opacity-50">
            {saving && <Loader2 className="w-3.5 h-3.5 animate-spin" />} Add
          </button>
        </div>
      </form>

      {/* List */}
      <div className="glass rounded-2xl overflow-hidden">
        {loading ? (
          <p className="p-5 text-xs text-[hsl(var(--muted-foreground))] flex items-center gap-2"><Loader2 className="w-3.5 h-3.5 animate-spin" /> Loading…</p>
        ) : rows.length === 0 ? (
          <p className="p-5 text-xs text-[hsl(var(--muted-foreground))]">Nothing uploaded yet.</p>
        ) : rows.map(r => (
          <div key={r.id} className="px-5 py-3 border-b border-[hsl(var(--border)/0.3)] last:border-0 flex items-center gap-3">
            <FileText className="w-4 h-4 text-blue-500 shrink-0" />
            <div className="min-w-0 flex-1">
              {editing?.id === r.id ? (
                <form onSubmit={onRename} className="flex items-center gap-2">
                  <input
                    autoFocus
                    value={editing.title}
                    onChange={e => setEditing({ id: r.id, title: e.target.value })}
                    onKeyDown={e => { if (e.key === 'Escape') setEditing(null) }}
                    className="flex-1 min-w-0 px-2.5 py-1.5 rounded-lg bg-[hsl(var(--muted)/0.5)] border border-[hsl(var(--border))] text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/30"
                  />
                  <button type="submit" className="p-1.5 rounded-lg text-emerald-600 hover:bg-emerald-500/10" title="Save"><Check className="w-4 h-4" /></button>
                  <button type="button" onClick={() => setEditing(null)} className="p-1.5 rounded-lg hover:bg-[hsl(var(--muted))]" title="Cancel"><X className="w-4 h-4" /></button>
                </form>
              ) : (
                <p className="text-sm font-semibold truncate">{r.title}</p>
              )}
              <p className="text-xs text-[hsl(var(--muted-foreground))]">
                {r.subject ? `${r.subject} · ` : ''}{r.course}{r.semester ? ` · Sem ${r.semester}` : ''}{r.exam_year ? ` · ${r.exam_year}` : ''}
              </p>
            </div>
            <button onClick={() => setEditing({ id: r.id, title: r.title })} className="p-2 rounded-lg hover:bg-[hsl(var(--muted))]" title="Rename">
              <Pencil className="w-4 h-4" />
            </button>
            <a href={r.file_url} target="_blank" rel="noreferrer" className="p-2 rounded-lg hover:bg-[hsl(var(--muted))]" title="Open">
              <ExternalLink className="w-4 h-4" />
            </a>
            <label className="p-2 rounded-lg hover:bg-[hsl(var(--muted))] cursor-pointer" title="Replace file">
              <input type="file" accept="application/pdf,image/jpeg,image/png,image/webp" onChange={e => onReplace(r, e)} disabled={replacing === r.id} className="hidden" />
              {replacing === r.id ? <Loader2 className="w-4 h-4 animate-spin" /> : <RefreshCw className="w-4 h-4" />}
            </label>
            <button onClick={() => onDelete(r)} className={cn('p-2 rounded-lg text-xs font-bold', armed === r.id ? 'bg-red-500 text-white' : 'hover:bg-red-500/10 text-red-500')} title="Delete">
              {armed === r.id ? 'Sure?' : <Trash2 className="w-4 h-4" />}
            </button>
          </div>
        ))}
      </div>
    </div>
  )
}
