/**
 * CampusDex — Library day boundaries (Asia/Kolkata)
 * ---------------------------------------------------------------------------
 * Every due date, overdue count and fine accrual in the library is decided
 * here. The library runs on IST: a book handed back at 19:30 UTC is already
 * the next day in Kolkata and owes one more day. Nothing outside this module
 * may do timezone or calendar arithmetic.
 *
 * Pure by design — the fine-accrual cron in api-worker imports it too, so no
 * Next.js or Supabase imports may enter this file.
 *
 * Calendar dates are 'YYYY-MM-DD' throughout, parsed at UTC midnight so whole
 * day arithmetic never drifts with the host timezone or DST.
 */

const DAY_MS = 86_400_000

/** A timestamp (ISO 8601) as the IST calendar date it falls on. */
export function istDateOf(iso: string): string {
  return new Date(iso).toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' })
}

/** Today in Kolkata. `toISOString()` would hand back yesterday before 05:30. */
export function istToday(): string {
  return new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' })
}

/** `date` shifted by n whole days. */
export function addDays(date: string, n: number): string {
  return new Date(Date.parse(date + 'T00:00:00Z') + n * DAY_MS).toISOString().slice(0, 10)
}

/** The first day from `date` onwards that the library is open. */
export function nextOpenDay(date: string, closures: Set<string>): string {
  let d = date
  while (closures.has(d)) d = addDays(d, 1)
  return d
}

/**
 * Days a loan is charged for: those strictly after the grace period ends, up to
 * and including `endDate`, skipping days the library was shut. Never negative.
 *
 * ponytail: walks one day at a time, so a loan overdue by years costs a few
 * thousand iterations. Fine caps stop that mattering in practice; switch to a
 * closure count between two dates if an uncapped category ever runs long.
 */
export function chargeableDays(
  dueDate: string,
  graceDays: number,
  endDate: string,
  closures: Set<string>,
): number {
  let days = 0
  for (let d = addDays(dueDate, graceDays + 1); d <= endDate; d = addDays(d, 1)) {
    if (!closures.has(d)) days++
  }
  return days
}
