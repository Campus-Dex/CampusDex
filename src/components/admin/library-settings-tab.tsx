'use client'

import { useState, useEffect } from 'react'
import { fetchLibrarySettings, updateLibrarySettings } from '@/actions/library'
import { Loader2 } from 'lucide-react'
import { toast } from 'sonner'

/** The overdue rate is campus policy, so an admin sets it here — the librarian
 *  only applies it at the desk. */
export function LibrarySettingsTab() {
  const [finePerDay, setFinePerDay] = useState('')
  const [loanDays, setLoanDays] = useState('')
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    fetchLibrarySettings().then(s => {
      setFinePerDay(String(s.finePerDay))
      setLoanDays(String(s.loanDays))
      setLoading(false)
    })
  }, [])

  async function onSave() {
    setSaving(true)
    const res = await updateLibrarySettings(Number(finePerDay), Number(loanDays))
    setSaving(false)
    if (res.error) return toast.error(res.error)
    toast.success(res.success!)
  }

  if (loading) {
    return (
      <div className="flex justify-center py-12">
        <Loader2 className="w-5 h-5 animate-spin text-[hsl(var(--muted-foreground))]" />
      </div>
    )
  }

  return (
    <div className="max-w-md space-y-4 p-5 rounded-2xl border border-[hsl(var(--border))] bg-[hsl(var(--card))]">
      <div>
        <label className="block text-sm font-medium mb-1.5">Fine per day (₹)</label>
        <input
          type="number" min="0" step="0.5" value={finePerDay}
          onChange={e => setFinePerDay(e.target.value)}
          className="w-full px-4 py-2.5 rounded-xl border border-[hsl(var(--border))] bg-[hsl(var(--background))] text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/50"
        />
        <p className="text-xs text-[hsl(var(--muted-foreground))] mt-1">
          Charged for each day a book is kept past its due date. Changing it re-prices every unsettled fine.
        </p>
      </div>

      <div>
        <label className="block text-sm font-medium mb-1.5">Loan length (days)</label>
        <input
          type="number" min="1" max="365" step="1" value={loanDays}
          onChange={e => setLoanDays(e.target.value)}
          className="w-full px-4 py-2.5 rounded-xl border border-[hsl(var(--border))] bg-[hsl(var(--background))] text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/50"
        />
        <p className="text-xs text-[hsl(var(--muted-foreground))] mt-1">
          Pre-fills the due date at the desk. The librarian can still override it per book.
        </p>
      </div>

      <button
        onClick={onSave}
        disabled={saving}
        className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-blue-600 to-blue-500 text-white text-sm font-bold disabled:opacity-50 shadow-md hover:shadow-lg active:scale-95 transition-all"
      >
        {saving ? 'Saving...' : 'Save'}
      </button>
    </div>
  )
}
