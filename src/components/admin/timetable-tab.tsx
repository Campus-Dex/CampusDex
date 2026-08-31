'use client'

import { useState, useEffect } from 'react'
import {
  fetchClasses, createClass, deleteClass, setClassTimetable,
  fetchClassStudents, setStudentClass, bulkAddToClass, type ClassRow,
} from '@/actions/classes'
import { fetchBatches, type BatchRow } from '@/actions/batches'
import { fetchAllUsers } from '@/actions/admin'
import { Upload } from '@/components/ui/upload'
import { MediaLightbox } from '@/components/ui/media-lightbox'
import { isPdfUrl, pdfThumbnailUrl } from '@/lib/media'
import { CalendarDays, Loader2, Plus, Search, Trash2, ChevronRight, X } from 'lucide-react'
import { toast } from 'sonner'
import { cn } from '@/lib/utils'

type Roster = { id: string; full_name: string; roll_no: string | null }[]

export function TimetableTab() {
  const [classes, setClasses] = useState<ClassRow[]>([])
  const [batches, setBatches] = useState<BatchRow[]>([])
  const [loading, setLoading] = useState(true)
  const [newClass, setNewClass] = useState('')
  const [busy, setBusy] = useState<string | null>(null)

  const [search, setSearch] = useState('')
  const [students, setStudents] = useState<any[]>([])
  const [searching, setSearching] = useState(false)

  const [expanded, setExpanded] = useState<string | null>(null)
  const [rosters, setRosters] = useState<Record<string, Roster>>({})
  const [preview, setPreview] = useState<string | null>(null)

  // Bumped by every mutation to re-run the loader below. Rosters go stale the
  // moment a student is reassigned, so drop those too.
  const [tick, setTick] = useState(0)
  const reload = () => { setRosters({}); setTick(t => t + 1) }

  useEffect(() => {
    async function load() {
      const [cls, bat] = await Promise.all([fetchClasses(), fetchBatches()])
      if (cls.error) toast.error(cls.error)
      setClasses(cls.classes)
      setBatches(bat.batches)
      setLoading(false)
    }
    load()
  }, [tick])

  async function toggleClass(id: string) {
    if (expanded === id) { setExpanded(null); return }
    setExpanded(id)
    if (rosters[id]) return
    const res = await fetchClassStudents(id)
    if (res.error) { toast.error(res.error); return }
    setRosters(prev => ({ ...prev, [id]: res.students }))
  }

  async function onCreate(e: React.FormEvent) {
    e.preventDefault()
    setBusy('create')
    const res = await createClass(newClass)
    if (res.error) toast.error(res.error)
    else { toast.success(res.success!); setNewClass(''); reload() }
    setBusy(null)
  }

  // Deleting a class un-assigns every student in it and drops the timetable
  // image, so the first click only arms the button. It disarms after 4s.
  const [armed, setArmed] = useState<string | null>(null)

  async function onDelete(c: ClassRow) {
    if (armed !== c.id) {
      setArmed(c.id)
      setTimeout(() => setArmed(a => (a === c.id ? null : a)), 4000)
      return
    }
    setArmed(null)
    setBusy(c.id)
    const res = await deleteClass(c.id, c.name)
    if (res.error) toast.error(res.error)
    else { toast.success(res.success!); setExpanded(null); reload() }
    setBusy(null)
  }

  async function onTimetable(classId: string, url: string, fileId: string) {
    const res = await setClassTimetable(classId, url, fileId)
    if (res.error) toast.error(res.error)
    else { toast.success(res.success!); reload() }
  }

  async function onSearch(e: React.FormEvent) {
    e.preventDefault()
    setSearching(true)
    const res = await fetchAllUsers(search, 1, 'students')
    if (res.error) toast.error(res.error)
    setStudents(res.users || [])
    setSearching(false)
  }

  async function onAssign(userId: string, classId: string) {
    const res = await setStudentClass(userId, classId)
    if (res.error) toast.error(res.error)
    else {
      toast.success(res.success!)
      setStudents(prev => prev.map(s => (s.id === userId ? { ...s, class_id: classId || null } : s)))
      reload()
    }
  }

  async function onRemove(userId: string, classId: string) {
    const res = await setStudentClass(userId, '')
    if (res.error) { toast.error(res.error); return }
    toast.success(res.success!)
    setRosters(prev => ({ ...prev, [classId]: (prev[classId] || []).filter(s => s.id !== userId) }))
    setClasses(prev => prev.map(c => (c.id === classId ? { ...c, students: c.students - 1 } : c)))
  }

  // ─── Bulk add ───────────────────────────────────────────────
  const [bulkClass, setBulkClass] = useState('')
  const [bulkBatch, setBulkBatch] = useState('')
  const [bulkCourse, setBulkCourse] = useState('')
  const [bulkArmed, setBulkArmed] = useState(false)

  const bulkCourses = batches.find(b => b.name === bulkBatch)?.courses || []
  const bulkCount = bulkCourses.find(c => c.name === bulkCourse)?.students || 0

  async function onBulk() {
    if (!bulkArmed) {
      setBulkArmed(true)
      setTimeout(() => setBulkArmed(false), 4000)
      return
    }
    setBulkArmed(false)
    setBusy('bulk')
    const res = await bulkAddToClass(bulkClass, bulkBatch, bulkCourse)
    if (res.error) toast.error(res.error)
    else { toast.success(res.success!); reload() }
    setBusy(null)
  }

  return (
    <div className="space-y-6">
      {/* Class list */}
      <div className="glass rounded-3xl border border-[hsl(var(--border)/0.5)] shadow-md p-6">
        <h3 className="text-lg font-bold flex items-center gap-2 mb-1">
          <CalendarDays className="w-5 h-5 text-blue-500" /> Classes
        </h3>
        <p className="text-xs text-[hsl(var(--muted-foreground))] mb-5">
          One timetable per class. Students only see the timetable of the class you put them in.
        </p>

        <form onSubmit={onCreate} className="flex gap-2 mb-5">
          <input
            value={newClass}
            onChange={e => setNewClass(e.target.value)}
            placeholder="BTech CSE 1st Year (A)"
            required
            className="flex-1 px-3 py-2 rounded-xl bg-[hsl(var(--muted))] border border-transparent focus:border-[hsl(var(--ring)/0.5)] focus:ring-2 focus:ring-[hsl(var(--ring)/0.5)] outline-none transition-all text-sm"
          />
          <button
            type="submit"
            disabled={busy === 'create'}
            className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white text-sm font-semibold transition-colors flex items-center gap-2"
          >
            {busy === 'create' ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />}
            Add
          </button>
        </form>

        {loading ? (
          <div className="flex justify-center py-8"><Loader2 className="w-5 h-5 animate-spin text-[hsl(var(--muted-foreground))]" /></div>
        ) : classes.length === 0 ? (
          <p className="text-sm text-[hsl(var(--muted-foreground))] py-6 text-center">No classes yet.</p>
        ) : (
          <div className="space-y-2">
            {classes.map(c => (
              <div key={c.id} className="rounded-2xl bg-card border border-[hsl(var(--border)/0.5)] overflow-hidden">
                <div className="flex items-center justify-between gap-3 p-3.5">
                  <button
                    type="button"
                    onClick={() => toggleClass(c.id)}
                    aria-expanded={expanded === c.id}
                    className="min-w-0 text-left flex-1 group"
                  >
                    <p className="text-sm font-semibold text-[hsl(var(--foreground))] flex items-center gap-2 group-hover:text-blue-600 dark:group-hover:text-blue-400 transition-colors">
                      <ChevronRight className={cn('w-4 h-4 shrink-0 transition-transform', expanded === c.id && 'rotate-90')} />
                      {c.name}
                      <span className={cn(
                        'text-xs font-semibold px-2 py-0.5 rounded-full uppercase tracking-wide',
                        c.image_url
                          ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'
                          : 'bg-amber-500/10 text-amber-600 dark:text-amber-400'
                      )}>
                        {c.image_url ? 'timetable set' : 'no timetable'}
                      </span>
                    </p>
                    <p className="text-xs text-[hsl(var(--muted-foreground))] mt-0.5 pl-6">
                      {c.students} student{c.students === 1 ? '' : 's'}
                    </p>
                  </button>

                  <button
                    onClick={() => onDelete(c)}
                    disabled={busy === c.id}
                    title={armed === c.id
                      ? `Click again — this un-assigns all ${c.students} students and deletes the timetable`
                      : 'Delete this class'}
                    className={cn(
                      'shrink-0 rounded-lg transition-colors disabled:opacity-50 flex items-center gap-1.5 text-red-500',
                      armed === c.id ? 'px-2.5 py-1.5 bg-red-500/15 text-xs font-semibold' : 'p-2 hover:bg-red-500/10'
                    )}
                  >
                    {busy === c.id ? <Loader2 className="w-4 h-4 animate-spin" /> : <Trash2 className="w-4 h-4" />}
                    {armed === c.id && 'Confirm'}
                  </button>
                </div>

                {expanded === c.id && (
                  <div className="border-t border-[hsl(var(--border)/0.5)] bg-[hsl(var(--muted)/0.3)] px-3.5 py-3 space-y-4">
                    {/* Timetable */}
                    <div>
                      <p className="text-xs font-semibold mb-2">Timetable</p>
                      {c.image_url && (
                        <button
                          type="button"
                          onClick={() => setPreview(c.image_url!)}
                          className="block mb-2 rounded-xl overflow-hidden border border-[hsl(var(--border))] hover:opacity-90 transition-opacity"
                        >
                          <img
                            src={isPdfUrl(c.image_url) ? pdfThumbnailUrl(c.image_url, 1, 400) : c.image_url}
                            alt=""
                            className="max-h-40 w-auto"
                          />
                        </button>
                      )}
                      <Upload
                        folder="timetables"
                        compact
                        label={c.image_url ? 'Replace timetable' : 'Upload timetable'}
                        onComplete={r => onTimetable(c.id, r.url, r.fileId)}
                      />
                    </div>

                    {/* Roster */}
                    <div>
                      <p className="text-xs font-semibold mb-2">Students</p>
                      {!rosters[c.id] ? (
                        <p className="text-xs text-[hsl(var(--muted-foreground))] flex items-center gap-2">
                          <Loader2 className="w-3 h-3 animate-spin" /> Loading…
                        </p>
                      ) : rosters[c.id].length === 0 ? (
                        <p className="text-xs text-[hsl(var(--muted-foreground))]">
                          No students yet — add them below.
                        </p>
                      ) : (
                        <ul className="space-y-1">
                          {rosters[c.id].map(s => (
                            <li key={s.id} className="flex items-center justify-between gap-3 text-xs py-0.5">
                              <span className="truncate text-[hsl(var(--foreground))]">{s.full_name}</span>
                              <span className="flex items-center gap-2 shrink-0">
                                <span className="text-[hsl(var(--muted-foreground))] tabular-nums">{s.roll_no || '—'}</span>
                                <button
                                  onClick={() => onRemove(s.id, c.id)}
                                  title="Remove from this class"
                                  className="p-1 rounded-md hover:bg-red-500/10 text-red-500 transition-colors"
                                >
                                  <X className="w-3.5 h-3.5" />
                                </button>
                              </span>
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Add students */}
      <div className="glass rounded-3xl border border-[hsl(var(--border)/0.5)] shadow-md p-6">
        <h3 className="text-lg font-bold mb-1">Add students to a class</h3>
        <p className="text-xs text-[hsl(var(--muted-foreground))] mb-5">
          A student can be in one class at a time — picking a new one moves them.
        </p>

        <form onSubmit={onSearch} className="flex gap-2 mb-5">
          <input
            value={search}
            onChange={e => setSearch(e.target.value)}
            placeholder="Search by name, roll no, or email"
            className="flex-1 px-3 py-2 rounded-xl bg-[hsl(var(--muted))] border border-transparent focus:border-[hsl(var(--ring)/0.5)] focus:ring-2 focus:ring-[hsl(var(--ring)/0.5)] outline-none transition-all text-sm"
          />
          <button
            type="submit"
            disabled={searching}
            className="px-4 py-2 rounded-xl bg-[hsl(var(--muted))] hover:bg-[hsl(var(--muted)/0.7)] disabled:opacity-60 text-sm font-semibold transition-colors flex items-center gap-2"
          >
            {searching ? <Loader2 className="w-4 h-4 animate-spin" /> : <Search className="w-4 h-4" />}
            Search
          </button>
        </form>

        <div className="space-y-2">
          {students.map(s => (
            <div key={s.id} className="flex items-center justify-between gap-3 p-3.5 rounded-2xl bg-card border border-[hsl(var(--border)/0.5)]">
              <div className="min-w-0">
                <p className="text-sm font-semibold truncate">{s.full_name}</p>
                <p className="text-xs text-[hsl(var(--muted-foreground))] truncate">{s.roll_no || s.email}</p>
              </div>
              <select
                value={s.class_id || ''}
                onChange={e => onAssign(s.id, e.target.value)}
                className="px-3 py-2 rounded-xl bg-[hsl(var(--muted))] border border-transparent focus:border-[hsl(var(--ring)/0.5)] outline-none text-sm font-medium shrink-0"
              >
                <option value="">No class</option>
                {classes.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </div>
          ))}
        </div>

        {/* Bulk fill — the initial load, so nobody adds 60 students one by one */}
        <div className="mt-6 pt-5 border-t border-[hsl(var(--border)/0.5)]">
          <p className="text-sm font-semibold mb-1">Add a whole batch at once</p>
          <p className="text-xs text-[hsl(var(--muted-foreground))] mb-3">
            Moves every student in this batch and course into the class, including any already in another one.
          </p>
          <div className="flex flex-wrap gap-2">
            <select
              value={bulkClass}
              onChange={e => setBulkClass(e.target.value)}
              className="px-3 py-2 rounded-xl bg-[hsl(var(--muted))] border border-transparent focus:border-[hsl(var(--ring)/0.5)] outline-none text-sm font-medium"
            >
              <option value="">Pick a class</option>
              {classes.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
            <select
              value={bulkBatch}
              onChange={e => { setBulkBatch(e.target.value); setBulkCourse('') }}
              className="px-3 py-2 rounded-xl bg-[hsl(var(--muted))] border border-transparent focus:border-[hsl(var(--ring)/0.5)] outline-none text-sm font-medium"
            >
              <option value="">Pick a batch</option>
              {batches.map(b => <option key={b.id} value={b.name}>{b.name}</option>)}
            </select>
            <select
              value={bulkCourse}
              onChange={e => setBulkCourse(e.target.value)}
              disabled={!bulkBatch}
              className="px-3 py-2 rounded-xl bg-[hsl(var(--muted))] border border-transparent focus:border-[hsl(var(--ring)/0.5)] outline-none text-sm font-medium disabled:opacity-50"
            >
              <option value="">Pick a course</option>
              {bulkCourses.map(c => (
                <option key={c.name} value={c.name}>{c.name} ({c.students})</option>
              ))}
            </select>
            <button
              onClick={onBulk}
              disabled={!bulkClass || !bulkBatch || !bulkCourse || busy === 'bulk'}
              className={cn(
                'px-4 py-2 rounded-xl text-sm font-semibold transition-colors flex items-center gap-2 disabled:opacity-50',
                bulkArmed
                  ? 'bg-amber-500/15 text-amber-600 dark:text-amber-400'
                  : 'bg-blue-600 hover:bg-blue-700 text-white'
              )}
            >
              {busy === 'bulk' && <Loader2 className="w-4 h-4 animate-spin" />}
              {bulkArmed ? `Confirm — moves ${bulkCount}` : `Add all${bulkCount ? ` (${bulkCount})` : ''}`}
            </button>
          </div>
        </div>
      </div>

      {preview && <MediaLightbox src={preview} onClose={() => setPreview(null)} />}
    </div>
  )
}
