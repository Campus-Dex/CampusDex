/**
 * CampusDex — Which loans get reminded about, and what they are told
 * ---------------------------------------------------------------------------
 * Pure, like dates.ts and fines.ts, because the api-worker cron imports it and
 * carries no Next.js path mapping or runtime.
 *
 * The decision this file makes is WHEN to nag, and it is the whole feature:
 * a reminder that arrives every day a book is late gets muted after the second
 * one, and a muted channel cannot deliver the message that actually matters.
 * So the cadence thins out as the book gets later, and the caller dedupes on
 * (loan, event, day) so the hourly cron cannot send the same thing 24 times.
 */

import { addDays } from './dates'

export type ReminderEvent = 'due_soon' | 'due_today' | 'overdue'

/** Days late at which an overdue nag is sent; after 7 it goes weekly. */
const OVERDUE_DAYS = [1, 3, 7]

/**
 * The event this loan earns today, or null for silence.
 *
 * `dueDate` and `today` are IST calendar dates ('YYYY-MM-DD').
 */
export function reminderFor(dueDate: string, today: string): ReminderEvent | null {
  if (dueDate === addDays(today, 1)) return 'due_soon'
  if (dueDate === today) return 'due_today'
  if (dueDate > today) return null

  const late = daysBetween(dueDate, today)
  return OVERDUE_DAYS.includes(late) || late % 7 === 0 ? 'overdue' : null
}

/** Whole days from `from` to `to`, both IST calendar dates. */
export function daysBetween(from: string, to: string): number {
  return Math.round((Date.parse(to + 'T00:00:00Z') - Date.parse(from + 'T00:00:00Z')) / 86_400_000)
}

/**
 * What the student reads. The fine is quoted only when there is one — telling
 * someone they owe ₹0 is noise, and telling a faculty member (fine rate 0) that
 * they owe money would be wrong.
 */
export function reminderText(
  event: ReminderEvent,
  title: string,
  dueDate: string,
  finePaise: number,
): { title: string; message: string } {
  const rupees = `₹${Number.isInteger(finePaise / 100) ? finePaise / 100 : (finePaise / 100).toFixed(2)}`
  const owed = finePaise > 0 ? ` ${rupees} has accrued so far.` : ''

  if (event === 'due_soon') {
    return {
      title: 'Book due tomorrow',
      message: `"${title}" is due tomorrow. Return or renew it to avoid a fine.`,
    }
  }
  if (event === 'due_today') {
    return {
      title: 'Book due today',
      message: `"${title}" is due today. Return or renew it at the library.`,
    }
  }
  return {
    title: 'Book overdue',
    message: `"${title}" was due on ${dueDate} and is still out.${owed}`,
  }
}
