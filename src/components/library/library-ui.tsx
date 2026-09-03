'use client'

import { useState } from 'react'
import { Loader2 } from 'lucide-react'
import { toast } from 'sonner'
import { cn } from '@/lib/utils'

/** The copy's accession number — the one string the desk and the borrower match on. */
export function BookCode({ code }: { code: string }) {
  return (
    <span className="px-2 py-0.5 rounded-md bg-[hsl(var(--muted))] text-[11px] font-mono font-semibold tracking-wider text-[hsl(var(--muted-foreground))]">
      {code}
    </span>
  )
}

export function Cell({ label, value, danger }: { label: string; value: string; danger?: boolean }) {
  return (
    <div>
      <p className="text-[10px] uppercase tracking-widest text-[hsl(var(--muted-foreground))]">{label}</p>
      <p className={cn('text-sm font-medium', danger ? 'text-red-500' : 'text-[hsl(var(--foreground))]')}>
        {value}
      </p>
    </div>
  )
}

export function Field({
  label, value, onChange, placeholder, className, type = 'text', mono, ...rest
}: {
  label?: string
  value: string
  onChange: (v: string) => void
  placeholder?: string
  className?: string
  type?: string
  mono?: boolean
} & Omit<React.InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange' | 'type' | 'className'>) {
  return (
    <label className={cn('flex flex-col gap-1', className)}>
      {label && (
        <span className="text-[10px] uppercase tracking-widest text-[hsl(var(--muted-foreground))]">{label}</span>
      )}
      <input
        type={type}
        value={value}
        placeholder={placeholder}
        onChange={e => onChange(e.target.value)}
        className={cn(
          'px-4 py-2.5 rounded-xl border border-[hsl(var(--border))] bg-[hsl(var(--background))] text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/50',
          mono && 'font-mono',
        )}
        {...rest}
      />
    </label>
  )
}

/** Field's sibling for a fixed set of choices — same label, same control shell. */
export function Select<T extends string>({
  label, value, onChange, options, className,
}: {
  label?: string
  value: T
  onChange: (v: T) => void
  options: readonly { value: T; label: string }[]
  className?: string
}) {
  return (
    <label className={cn('flex flex-col gap-1', className)}>
      {label && (
        <span className="text-[10px] uppercase tracking-widest text-[hsl(var(--muted-foreground))]">{label}</span>
      )}
      <select
        value={value}
        onChange={e => onChange(e.target.value as T)}
        className="px-4 py-2.5 rounded-xl border border-[hsl(var(--border))] bg-[hsl(var(--background))] text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/50"
      >
        {options.map(o => (
          <option key={o.value} value={o.value}>{o.label}</option>
        ))}
      </select>
    </label>
  )
}

export function PrimaryButton({
  children, onClick, disabled, busy, type = 'button',
}: {
  children: React.ReactNode
  onClick?: () => void
  disabled?: boolean
  busy?: boolean
  type?: 'button' | 'submit'
}) {
  return (
    <button
      type={type}
      onClick={onClick}
      disabled={disabled || busy}
      className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-blue-600 to-blue-500 text-white text-sm font-bold disabled:opacity-50 shadow-md hover:shadow-lg active:scale-95 transition-all inline-flex items-center gap-2"
    >
      {busy && <Loader2 className="w-4 h-4 animate-spin" />}
      {children}
    </button>
  )
}

/**
 * Two-click confirm, same as the admin tabs and the old desk: every one of
 * these changes somebody's record or somebody's money.
 */
export function Action({ id, label, icon: Icon, busy, setBusy, run, onDone }: {
  id: string
  label: string
  icon?: any
  busy: string | null
  setBusy: (b: string | null) => void
  run: () => Promise<{ error?: string; success?: string }>
  onDone: () => void
}) {
  const [armed, setArmed] = useState(false)

  async function onClick() {
    if (!armed) {
      setArmed(true)
      setTimeout(() => setArmed(false), 4000)
      return
    }
    setArmed(false)
    setBusy(id)
    const res = await run()
    setBusy(null)
    if (res.error) return toast.error(res.error)
    toast.success(res.success!)
    onDone()
  }

  return (
    <button
      onClick={onClick}
      disabled={busy === id}
      className={cn(
        'flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors disabled:opacity-50',
        armed
          ? 'bg-red-500 text-white'
          : 'bg-[hsl(var(--muted))] text-[hsl(var(--foreground))] hover:bg-blue-500/10 hover:text-blue-600 dark:hover:text-blue-400',
      )}
    >
      {busy === id ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : Icon && <Icon className="w-3.5 h-3.5" />}
      {armed ? 'Confirm' : label}
    </button>
  )
}

export function Section({ title, icon: Icon, children, action }: {
  title: string
  icon?: any
  children: React.ReactNode
  action?: React.ReactNode
}) {
  return (
    <section className="p-5 rounded-2xl border border-[hsl(var(--border))] bg-[hsl(var(--card))] space-y-4">
      <div className="flex items-center justify-between gap-3">
        <h2 className="font-bold text-sm flex items-center gap-2">
          {Icon && <Icon className="w-4 h-4 text-blue-600 dark:text-blue-400" />}
          {title}
        </h2>
        {action}
      </div>
      {children}
    </section>
  )
}

export function Spinner() {
  return (
    <div className="flex justify-center py-16">
      <Loader2 className="w-5 h-5 animate-spin text-[hsl(var(--muted-foreground))]" />
    </div>
  )
}

/**
 * Rupees in, paise out. Everything downstream — the ledger, the rules, the
 * fine maths — is integer paise; this is the only place a rupee figure the
 * librarian typed becomes one, so rounding happens once.
 */
export function rupeesToPaise(input: string): number {
  const rupees = Number(input)
  return Number.isFinite(rupees) ? Math.round(rupees * 100) : NaN
}

export const paise = (p: number) => {
  const rupees = p / 100
  return `₹${Number.isInteger(rupees) ? rupees : rupees.toFixed(2)}`
}
