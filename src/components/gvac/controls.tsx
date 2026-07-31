'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { Check, ChevronDown, ChevronLeft, ChevronRight, Download, FileSpreadsheet, FileText, Loader2, Search, SlidersHorizontal, X } from 'lucide-react'
import { cn } from '@/lib/utils'
import { sanitizeCsvCell } from '@/lib/security/validate'

// ─── Surfaces ───────────────────────────────────────────────────────────────

/** The module's standard panel: glass, rounded, optional titled header. */
export function Panel({
  title,
  description,
  action,
  children,
  className,
  bodyClassName,
}: {
  title?: React.ReactNode
  description?: React.ReactNode
  action?: React.ReactNode
  children: React.ReactNode
  className?: string
  bodyClassName?: string
}) {
  return (
    <section className={cn('glass rounded-2xl relative', className)}>
      {(title || action) && (
        <header className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-4 sm:px-5 py-3.5 sm:py-4 border-b border-[hsl(var(--border)/0.4)]">
          <div className="min-w-0 flex-1">
            {title && <h2 className="text-sm font-bold tracking-tight">{title}</h2>}
            {description && (
              <p className="text-xs text-[hsl(var(--muted-foreground))] mt-0.5">{description}</p>
            )}
          </div>
          {action && (
            <div className="shrink-0 relative z-20 w-full sm:w-auto flex flex-wrap items-center justify-start sm:justify-end gap-2">
              {action}
            </div>
          )}
        </header>
      )}
      <div className={cn('p-4 sm:p-5 rounded-b-2xl', bodyClassName)}>{children}</div>
    </section>
  )
}

// ─── Buttons ────────────────────────────────────────────────────────────────

type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'success'

const VARIANTS: Record<ButtonVariant, string> = {
  primary: 'bg-blue-500 text-white hover:bg-blue-600 shadow-sm',
  secondary:
    'bg-[hsl(var(--card))] border border-[hsl(var(--border))] text-[hsl(var(--foreground))] hover:bg-[hsl(var(--muted))]',
  ghost: 'text-[hsl(var(--muted-foreground))] hover:bg-[hsl(var(--muted))] hover:text-[hsl(var(--foreground))]',
  danger: 'bg-red-500 text-white hover:bg-red-600 shadow-sm',
  success: 'bg-emerald-500 text-white hover:bg-emerald-600 shadow-sm',
}

export function Button({
  variant = 'primary',
  size = 'md',
  loading,
  icon: Icon,
  children,
  className,
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: ButtonVariant
  size?: 'sm' | 'md'
  loading?: boolean
  icon?: React.ComponentType<{ className?: string }>
}) {
  return (
    <button
      {...props}
      disabled={props.disabled || loading}
      className={cn(
        'inline-flex items-center justify-center gap-2 rounded-xl font-semibold transition-all duration-200',
        'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-2 focus-visible:ring-offset-[hsl(var(--background))]',
        'disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:bg-inherit',
        size === 'sm' ? 'px-3 py-1.5 text-xs' : 'px-4 py-2.5 text-sm',
        VARIANTS[variant],
        className
      )}
    >
      {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : Icon && <Icon className="w-4 h-4" />}
      {children}
    </button>
  )
}

// ─── Form fields ────────────────────────────────────────────────────────────

const FIELD_CLASS =
  'w-full px-3.5 py-2.5 rounded-xl bg-[hsl(var(--card))] border border-[hsl(var(--border))] text-sm ' +
  'placeholder:text-[hsl(var(--muted-foreground))] transition-all ' +
  'focus:outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20'

export function Field({
  label,
  hint,
  error,
  required,
  children,
  className,
}: {
  label: string
  hint?: string
  error?: string
  required?: boolean
  children: React.ReactNode
  className?: string
}) {
  return (
    <label className={cn('block space-y-1.5', className)}>
      <span className="text-xs font-semibold text-[hsl(var(--foreground))] flex items-center gap-1">
        {label}
        {required && <span className="text-red-500">*</span>}
      </span>
      {children}
      {error ? (
        <span className="text-[11px] text-red-500 font-medium block">{error}</span>
      ) : (
        hint && <span className="text-[11px] text-[hsl(var(--muted-foreground))] block">{hint}</span>
      )}
    </label>
  )
}

export function TextInput(props: React.InputHTMLAttributes<HTMLInputElement>) {
  return <input {...props} className={cn(FIELD_CLASS, props.className)} />
}

export function TextArea(props: React.TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea {...props} className={cn(FIELD_CLASS, 'resize-y min-h-[80px]', props.className)} />
}

export function Select({
  options,
  ...props
}: React.SelectHTMLAttributes<HTMLSelectElement> & { options: { value: string; label: string }[] }) {
  return (
    <select {...props} className={cn(FIELD_CLASS, 'cursor-pointer truncate pr-8 max-w-full', props.className)}>
      {options.map((option) => (
        <option key={option.value} value={option.value}>
          {option.label}
        </option>
      ))}
    </select>
  )
}

export function Toggle({
  checked,
  onChange,
  label,
  description,
}: {
  checked: boolean
  onChange: (next: boolean) => void
  label: string
  description?: string
}) {
  return (
    <div className="flex items-start justify-between gap-4 py-2">
      <div className="min-w-0">
        <p className="text-sm font-semibold">{label}</p>
        {description && (
          <p className="text-xs text-[hsl(var(--muted-foreground))] mt-0.5 leading-relaxed">{description}</p>
        )}
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={label}
        onClick={() => onChange(!checked)}
        className={cn(
          'relative w-11 h-6 rounded-full transition-colors shrink-0 mt-0.5',
          'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-2 focus-visible:ring-offset-[hsl(var(--background))]',
          checked ? 'bg-blue-500' : 'bg-[hsl(var(--muted))]'
        )}
      >
        <span
          className={cn(
            'absolute top-0.5 left-0.5 w-5 h-5 rounded-full bg-white shadow-sm transition-transform',
            checked && 'translate-x-5'
          )}
        />
      </button>
    </div>
  )
}

// ─── Search & filters ───────────────────────────────────────────────────────

/** Debounced search box — never fires a query per keystroke. */
export function SearchInput({
  value,
  onChange,
  placeholder = 'Search…',
  className,
  debounceMs = 250,
}: {
  value: string
  onChange: (next: string) => void
  placeholder?: string
  className?: string
  debounceMs?: number
}) {
  const [local, setLocal] = useState(value)
  const first = useRef(true)

  useEffect(() => setLocal(value), [value])

  useEffect(() => {
    if (first.current) {
      first.current = false
      return
    }
    const timer = setTimeout(() => onChange(local), debounceMs)
    return () => clearTimeout(timer)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [local, debounceMs])

  return (
    <div className={cn('relative', className)}>
      <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[hsl(var(--muted-foreground))] pointer-events-none" />
      <input
        type="search"
        value={local}
        onChange={(e) => setLocal(e.target.value)}
        placeholder={placeholder}
        aria-label={placeholder}
        className={cn(FIELD_CLASS, 'pl-9 pr-9')}
      />
      {local && (
        <button
          onClick={() => setLocal('')}
          aria-label="Clear search"
          className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded-full hover:bg-[hsl(var(--muted))] text-[hsl(var(--muted-foreground))]"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      )}
    </div>
  )
}

export interface FilterSpec {
  key: string
  label: string
  value: string
  options: { value: string; label: string }[]
  onChange: (next: string) => void
}

export function FilterMenuPopover({ filter }: { filter: FilterSpec }) {
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const onClickAway = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener('mousedown', onClickAway)
    return () => document.removeEventListener('mousedown', onClickAway)
  }, [])

  const active = filter.value && filter.value !== 'all'

  return (
    <div className="relative inline-flex items-center shrink-0" ref={ref}>
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-label={filter.label}
        className={cn(
          'w-10 h-10 rounded-xl flex items-center justify-center border transition-all shadow-sm shrink-0 relative',
          active
            ? 'bg-blue-500 text-white border-blue-500 shadow-blue-500/25 ring-2 ring-blue-500/30'
            : 'bg-[hsl(var(--card))] border-[hsl(var(--border))] text-[hsl(var(--muted-foreground))] hover:text-[hsl(var(--foreground))] hover:bg-[hsl(var(--muted))]'
        )}
      >
        <SlidersHorizontal className="w-4 h-4" />
        {active && (
          <span className="absolute -top-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-blue-500 ring-2 ring-[hsl(var(--background))]" />
        )}
      </button>

      {open && (
        <div
          role="menu"
          className="absolute left-0 sm:left-auto sm:right-0 top-full mt-2 w-48 glass-strong rounded-2xl p-1.5 shadow-2xl border border-[hsl(var(--border)/0.6)] z-50 animate-scale-in origin-top-left sm:origin-top-right space-y-0.5"
        >
          {filter.options.map((option) => {
            const isSelected = filter.value === option.value
            return (
              <button
                key={option.value}
                type="button"
                role="menuitem"
                onClick={() => {
                  filter.onChange(option.value)
                  setOpen(false)
                }}
                className={cn(
                  'w-full flex items-center justify-between gap-2 px-3 py-2 text-xs font-bold rounded-xl transition-all text-left',
                  isSelected
                    ? 'bg-blue-500/15 text-blue-600 dark:text-blue-400'
                    : 'text-[hsl(var(--foreground))] hover:bg-[hsl(var(--muted))]'
                )}
              >
                <span className="truncate">{option.label}</span>
                {isSelected && <Check className="w-3.5 h-3.5 text-blue-500 shrink-0" />}
              </button>
            )
          })}
        </div>
      )}
    </div>
  )
}

/** Search + a row of custom glass filter popovers, side-by-side on all screens. */
export function FilterBar({
  search,
  onSearchChange,
  searchPlaceholder,
  filters = [],
  actions,
  className,
}: {
  search?: string
  onSearchChange?: (next: string) => void
  searchPlaceholder?: string
  filters?: FilterSpec[]
  actions?: React.ReactNode
  className?: string
}) {
  const hasActive = filters.some((f) => f.value && f.value !== 'all') || Boolean(search)

  return (
    <div className={cn('flex items-center gap-2 w-full', className)}>
      {onSearchChange && (
        <SearchInput
          value={search ?? ''}
          onChange={onSearchChange}
          placeholder={searchPlaceholder}
          className="flex-1 min-w-0"
        />
      )}

      {filters.length > 0 && (
        <div className="flex items-center gap-1.5 shrink-0">
          {filters.map((filter) => (
            <FilterMenuPopover key={filter.key} filter={filter} />
          ))}

          {hasActive && (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                onSearchChange?.('')
                filters.forEach((f) => f.onChange('all'))
              }}
            >
              Reset
            </Button>
          )}
        </div>
      )}

      {actions && <div className="flex items-center gap-2 shrink-0">{actions}</div>}
    </div>
  )
}

// ─── Pagination ─────────────────────────────────────────────────────────────

export function Pagination({
  page,
  pageSize,
  total,
  onPageChange,
  className,
}: {
  page: number
  pageSize: number
  total: number
  onPageChange: (next: number) => void
  className?: string
}) {
  const pages = Math.max(1, Math.ceil(total / pageSize))

  // Window of at most 5 page buttons centred on the current page.
  const windowed = useMemo(() => {
    const start = Math.max(1, Math.min(page - 2, pages - 4))
    return Array.from({ length: Math.min(5, pages) }, (_, i) => start + i).filter((p) => p >= 1 && p <= pages)
  }, [page, pages])

  if (total === 0) return null

  const from = (page - 1) * pageSize + 1
  const to = Math.min(total, page * pageSize)

  return (
    <nav
      aria-label="Pagination"
      className={cn('flex flex-wrap items-center justify-between gap-3 pt-1', className)}
    >
      <p className="text-xs text-[hsl(var(--muted-foreground))] font-medium tabular-nums">
        Showing <span className="text-[hsl(var(--foreground))] font-bold">{from}</span>–
        <span className="text-[hsl(var(--foreground))] font-bold">{to}</span> of{' '}
        <span className="text-[hsl(var(--foreground))] font-bold">{total}</span>
      </p>

      <div className="flex items-center gap-1">
        <button
          onClick={() => onPageChange(page - 1)}
          disabled={page <= 1}
          aria-label="Previous page"
          className="p-2 rounded-lg hover:bg-[hsl(var(--muted))] disabled:opacity-40 disabled:pointer-events-none transition-colors"
        >
          <ChevronLeft className="w-4 h-4" />
        </button>

        {windowed.map((p) => (
          <button
            key={p}
            onClick={() => onPageChange(p)}
            aria-current={p === page ? 'page' : undefined}
            className={cn(
              'min-w-8 h-8 px-2 rounded-lg text-xs font-bold tabular-nums transition-colors',
              p === page
                ? 'bg-blue-500 text-white shadow-sm'
                : 'text-[hsl(var(--muted-foreground))] hover:bg-[hsl(var(--muted))]'
            )}
          >
            {p}
          </button>
        ))}

        <button
          onClick={() => onPageChange(page + 1)}
          disabled={page >= pages}
          aria-label="Next page"
          className="p-2 rounded-lg hover:bg-[hsl(var(--muted))] disabled:opacity-40 disabled:pointer-events-none transition-colors"
        >
          <ChevronRight className="w-4 h-4" />
        </button>
      </div>
    </nav>
  )
}

// ─── Export ─────────────────────────────────────────────────────────────────

export interface ExportColumn<T> {
  header: string
  value: (row: T) => string | number
}

function download(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
  URL.revokeObjectURL(url)
}

function escapeHtml(value: unknown): string {
  return String(value ?? '').replace(/[&<>"']/g, (c) =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c] as string)
  )
}

/**
 * Excel / CSV / PDF export for any table in the module.
 *
 * All three are generated in the browser from data already on screen — no new
 * endpoint means no new way to leak a roster. CSV cells go through
 * `sanitizeCsvCell` so a student whose name starts with `=` can't smuggle a
 * formula into a registrar's spreadsheet.
 */
export function ExportMenu<T>({
  rows,
  columns,
  filename,
  title,
  disabled,
}: {
  rows: T[]
  columns: ExportColumn<T>[]
  filename: string
  title?: string
  disabled?: boolean
}) {
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const onClickAway = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener('mousedown', onClickAway)
    return () => document.removeEventListener('mousedown', onClickAway)
  }, [])

  const matrix = () => rows.map((row) => columns.map((column) => column.value(row)))

  const exportCsv = () => {
    const content = [
      columns.map((c) => sanitizeCsvCell(c.header)).join(','),
      ...matrix().map((row) => row.map(sanitizeCsvCell).join(',')),
    ].join('\r\n')
    // BOM so Excel reads UTF-8 names correctly.
    download(new Blob(['﻿' + content], { type: 'text/csv;charset=utf-8;' }), `${filename}.csv`)
    setOpen(false)
  }

  const exportExcel = () => {
    const html = `<html xmlns:x="urn:schemas-microsoft-com:office:excel"><head><meta charset="utf-8">
    <style>
      table { border-collapse: collapse; font-family: Arial, sans-serif; font-size: 11pt; }
      th { background-color: #f1f5f9; font-weight: bold; text-align: left; padding: 8px 14px; white-space: nowrap; border: 1px solid #cbd5e1; }
      td { padding: 6px 14px; white-space: nowrap; border: 1px solid #e2e8f0; }
    </style>
    </head><body>
      <table border="1"><thead><tr>${columns.map((c) => `<th>${escapeHtml(c.header)}</th>`).join('')}</tr></thead>
      <tbody>${matrix()
        .map((row) => `<tr>${row.map((cell) => `<td>${escapeHtml(cell)}</td>`).join('')}</tr>`)
        .join('')}</tbody></table></body></html>`
    download(new Blob([html], { type: 'application/vnd.ms-excel;charset=utf-8;' }), `${filename}.xls`)
    setOpen(false)
  }

  const exportPdf = () => {
    // Print-to-PDF keeps the export dependency-free and gives the user the
    // system dialog they already know.
    const win = window.open('', '_blank', 'width=1024,height=768')
    if (!win) return
    win.document.write(`<html><head><title>${escapeHtml(title ?? filename)}</title><style>
      *{box-sizing:border-box}
      body{font-family:Inter,system-ui,sans-serif;padding:32px;color:#0f172a}
      h1{font-size:20px;margin:0 0 4px}
      p.meta{font-size:11px;color:#64748b;margin:0 0 20px}
      table{width:100%;border-collapse:collapse;font-size:11px}
      th{background:#f1f5f9;text-align:left;font-weight:700;text-transform:uppercase;letter-spacing:.04em;font-size:9px;color:#475569}
      th,td{border:1px solid #e2e8f0;padding:6px 8px}
      tr:nth-child(even) td{background:#f8fafc}
      @page{size:A4 landscape;margin:12mm}
    </style></head><body>
      <h1>${escapeHtml(title ?? filename)}</h1>
      <p class="meta">CampusDex · GVAC · Generated ${new Date().toLocaleString('en-IN')} · ${rows.length} records</p>
      <table><thead><tr>${columns.map((c) => `<th>${escapeHtml(c.header)}</th>`).join('')}</tr></thead>
      <tbody>${matrix()
        .map((row) => `<tr>${row.map((cell) => `<td>${escapeHtml(cell)}</td>`).join('')}</tr>`)
        .join('')}</tbody></table>
    </body></html>`)
    win.document.close()
    win.focus()
    setTimeout(() => win.print(), 300)
    setOpen(false)
  }

  return (
    <div className="relative" ref={ref}>
      <Button
        variant="secondary"
        size="sm"
        icon={Download}
        disabled={disabled || rows.length === 0}
        onClick={() => setOpen((v) => !v)}
        aria-haspopup="menu"
        aria-expanded={open}
      >
        Export
      </Button>

      {open && (
        <div
          role="menu"
          className="absolute left-0 sm:left-auto sm:right-0 top-full mt-2 w-48 glass-strong rounded-2xl p-1.5 shadow-2xl border border-[hsl(var(--border)/0.6)] z-50 animate-scale-in origin-top-left sm:origin-top-right space-y-0.5"
        >
          {[
            { label: 'Excel (.xls)', icon: FileSpreadsheet, onClick: exportExcel },
            { label: 'CSV', icon: FileText, onClick: exportCsv },
            { label: 'PDF', icon: FileText, onClick: exportPdf },
          ].map((item) => (
            <button
              key={item.label}
              type="button"
              role="menuitem"
              onClick={item.onClick}
              className="w-full flex items-center gap-2.5 px-3 py-2 text-xs font-bold rounded-xl hover:bg-[hsl(var(--muted))] transition-all text-left text-[hsl(var(--foreground))]"
            >
              <item.icon className="w-4 h-4 text-blue-500 shrink-0" />
              <span>{item.label}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
