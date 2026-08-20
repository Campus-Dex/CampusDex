'use client'

import { useState, useEffect } from 'react'
import { fetchBatches, createBatch, deleteBatch, setStudentBatch, promoteBatch, setBatchStatus, type BatchRow } from '@/actions/batches'
import { fetchAllUsers } from '@/actions/admin'
import { GraduationCap, Loader2, Plus, Search, Trash2, ArrowUpCircle } from 'lucide-react'
import { toast } from 'sonner'
import { cn } from '@/lib/utils'

export function BatchesTab() {
  const [batches, setBatches] = useState<BatchRow[]>([])
  const [loading, setLoading] = useState(true)
  const [newBatch, setNewBatch] = useState('')
  const [busy, setBusy] = useState<string | null>(null)

  const [search, setSearch] = useState('')
  const [students, setStudents] = useState<any[]>([])
  const [searching, setSearching] = useState(false)

  // Bumped by every mutation to re-run the loader below.
  const [tick, setTick] = useState(0)
  const reload = () => setTick(t => t + 1)

  useEffect(() => {
    async function load() {
      const res = await fetchBatches()
      if (res.error) toast.error(res.error)
      setBatches(res.batches)
      setLoading(false)
    }
    load()
  }, [tick])

  async function onCreate(e: React.FormEvent) {
    e.preventDefault()
    setBusy('create')
    const res = await createBatch(newBatch)
    if (res.error) toast.error(res.error)
    else { toast.success(res.success!); setNewBatch(''); reload() }
    setBusy(null)
  }

  async function onDelete(b: BatchRow) {
    setBusy(b.id)
    const res = await deleteBatch(b.id, b.name)
    if (res.error) toast.error(res.error)
    else { toast.success(res.success!); reload() }
    setBusy(null)
  }

  async function onPromote(b: BatchRow) {
    setBusy(b.id)
    const res = await promoteBatch(b.name)
    if (res.error) toast.error(res.error)
    else toast.success(res.success!)
    setBusy(null)
  }

  async function onToggleStatus(b: BatchRow) {
    setBusy(b.id)
    const next = b.status === 'active' ? 'graduated' : 'active'
    const res = await setBatchStatus(b.id, b.name, next)
    if (res.error) toast.error(res.error)
    else { toast.success(res.success!); reload() }
    setBusy(null)
  }

  async function onSearch(e: React.FormEvent) {
    e.preventDefault()
    setSearching(true)
    const res = await fetchAllUsers(search, 1, 'students')
    if (res.error) toast.error(res.error)
    setStudents(res.users || [])
    setSearching(false)
  }

  async function onAssign(userId: string, batch: string) {
    const res = await setStudentBatch(userId, batch)
    if (res.error) toast.error(res.error)
    else {
      toast.success(res.success!)
      setStudents(prev => prev.map(s => (s.id === userId ? { ...s, batch } : s)))
      reload()
    }
  }

  return (
    <div className="space-y-6">
      {/* Batch list */}
      <div className="glass rounded-3xl border border-[hsl(var(--border)/0.5)] shadow-md p-6">
        <h3 className="text-lg font-bold flex items-center gap-2 mb-1">
          <GraduationCap className="w-5 h-5 text-blue-500" /> Batches
        </h3>
        <p className="text-xs text-[hsl(var(--muted-foreground))] mb-5">
          Removing a batch takes it out of the dropdown only — no student record is changed.
        </p>

        <form onSubmit={onCreate} className="flex gap-2 mb-5">
          <input
            value={newBatch}
            onChange={e => setNewBatch(e.target.value)}
            placeholder="2026-2030"
            pattern="^\d{4}-\d{4}$"
            title="Format must be YYYY-YYYY (e.g. 2026-2030)."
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
        ) : batches.length === 0 ? (
          <p className="text-sm text-[hsl(var(--muted-foreground))] py-6 text-center">No batches yet.</p>
        ) : (
          <div className="space-y-2">
            {batches.map(b => (
              <div key={b.id} className="flex items-center justify-between gap-3 p-3.5 rounded-2xl bg-card border border-[hsl(var(--border)/0.5)]">
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-[hsl(var(--foreground))] flex items-center gap-2">
                    {b.name}
                    <span className={cn(
                      'text-xs font-semibold px-2 py-0.5 rounded-full uppercase tracking-wide',
                      b.status === 'graduated'
                        ? 'bg-amber-500/10 text-amber-600 dark:text-amber-400'
                        : 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'
                    )}>
                      {b.status}
                    </span>
                  </p>
                  <p className="text-xs text-[hsl(var(--muted-foreground))] mt-0.5">
                    {b.students} student{b.students === 1 ? '' : 's'}
                  </p>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    onClick={() => onPromote(b)}
                    disabled={busy === b.id}
                    title="Move everyone in this batch up one year (+2 semesters)"
                    className="p-2 rounded-lg hover:bg-blue-500/10 text-blue-600 dark:text-blue-400 transition-colors disabled:opacity-50"
                  >
                    {busy === b.id ? <Loader2 className="w-4 h-4 animate-spin" /> : <ArrowUpCircle className="w-4 h-4" />}
                  </button>
                  <button
                    onClick={() => onToggleStatus(b)}
                    disabled={busy === b.id}
                    className="px-2.5 py-1.5 rounded-lg text-xs font-semibold hover:bg-[hsl(var(--muted))] transition-colors disabled:opacity-50"
                  >
                    {b.status === 'active' ? 'Graduate' : 'Reactivate'}
                  </button>
                  <button
                    onClick={() => onDelete(b)}
                    disabled={busy === b.id}
                    title="Remove from the dropdown list"
                    className="p-2 rounded-lg hover:bg-red-500/10 text-red-500 transition-colors disabled:opacity-50"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Assign a student's batch */}
      <div className="glass rounded-3xl border border-[hsl(var(--border)/0.5)] shadow-md p-6">
        <h3 className="text-lg font-bold mb-1">Set a student&apos;s batch</h3>
        <p className="text-xs text-[hsl(var(--muted-foreground))] mb-5">
          Admin override — this does not use up the student&apos;s own one-time batch change.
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
                value={s.batch || ''}
                onChange={e => onAssign(s.id, e.target.value)}
                className="px-3 py-2 rounded-xl bg-[hsl(var(--muted))] border border-transparent focus:border-[hsl(var(--ring)/0.5)] outline-none text-sm font-medium shrink-0"
              >
                <option value="">No batch</option>
                {batches.map(b => <option key={b.id} value={b.name}>{b.name}</option>)}
              </select>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}
