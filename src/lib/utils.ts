import { type ClassValue, clsx } from "clsx"
import { twMerge } from "tailwind-merge"

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

/**
 * Before/after diff for activity-log update entries. Only keys present in
 * `after` are compared, so callers can pass just the fields they touched.
 * Non-scalars (e.g. a profile's `skills` array) are compared by value, so
 * re-saving an unchanged array does not log a phantom change.
 */
export function diffFields(
  before: Record<string, any> | null | undefined,
  after: Record<string, any>
): Record<string, { from: any; to: any }> {
  const changes: Record<string, { from: any; to: any }> = {}
  for (const key of Object.keys(after)) {
    const from = before?.[key] ?? null
    const to = after[key] ?? null
    const same = from === to || (
      typeof from === 'object' && typeof to === 'object' &&
      from !== null && to !== null &&
      JSON.stringify(from) === JSON.stringify(to)
    )
    if (!same) changes[key] = { from, to }
  }
  return changes
}

export function formatRelativeTime(dateString: string): string {
  const date = new Date(dateString)
  const now = new Date()
  const diffInSeconds = Math.floor((now.getTime() - date.getTime()) / 1000)

  if (diffInSeconds < 60) return 'just now'
  if (diffInSeconds < 3600) return `${Math.floor(diffInSeconds / 60)}m ago`
  if (diffInSeconds < 86400) return `${Math.floor(diffInSeconds / 3600)}h ago`
  if (diffInSeconds < 604800) return `${Math.floor(diffInSeconds / 86400)}d ago`
  
  return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
}

export function generateUsername(fullName: string): string {
  return fullName
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, '')
    .replace(/\s+/g, '_')
    + '_' + Math.random().toString(36).substring(2, 6)
}

export function getInitials(name: string): string {
  return name
    .split(' ')
    .map(n => n[0])
    .join('')
    .toUpperCase()
    .substring(0, 2)
}

export function capitalizeFirstLetter(str?: string | null): string {
  if (!str) return ''
  return str.charAt(0).toUpperCase() + str.slice(1)
}

