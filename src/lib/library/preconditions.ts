/**
 * CampusDex — Can this member borrow this copy?
 * ---------------------------------------------------------------------------
 * Pure decision function shared by the real issue and the desk's dry-run
 * check, so the banner the librarian sees before scanning and the refusal they
 * get after scanning can never disagree.
 *
 * Checks run in a fixed order and the FIRST failure wins: the desk shows one
 * clear reason, not a wall of them. Codes are machine-readable so the UI can
 * decide what to offer — an override control, a "collect dues first" button.
 */

import type { CirculationRule, MemberStatus, CopyStatus } from '@/types/library'

export type IssueBlockCode =
  | 'MEMBER_NOT_FOUND' | 'MEMBER_SUSPENDED' | 'MEMBER_EXPIRED'
  | 'COPY_NOT_FOUND' | 'COPY_NOT_AVAILABLE'
  | 'LIMIT_EXCEEDED' | 'HAS_OVERDUE' | 'DUES_EXCEEDED'

export type RenewalBlockCode =
  | 'MAX_RENEWALS_REACHED' | 'ALREADY_OVERDUE' | 'DUES_EXCEEDED'

export type ReservationBlockCode =
  | 'MEMBER_NOT_FOUND' | 'MEMBER_SUSPENDED' | 'MEMBER_EXPIRED'
  | 'RESERVATIONS_DISABLED' | 'RESERVATION_LIMIT' | 'ALREADY_QUEUED'
  | 'ALREADY_HOLDING' | 'NOTHING_TO_QUEUE_FOR' | 'DUES_EXCEEDED'

export interface Block<C extends string> {
  code: C
  message: string
}

/**
 * The three the librarian may push past with a typed reason. A suspended member
 * or an unavailable copy is never overridable: one is a disciplinary decision
 * that is not the desk's to reverse, the other would create a second active
 * loan on one physical book.
 */
export const OVERRIDABLE_ISSUE_BLOCKS: IssueBlockCode[] = [
  'LIMIT_EXCEEDED', 'HAS_OVERDUE', 'DUES_EXCEEDED',
]

export interface IssueContext {
  member: { status: MemberStatus; valid_until: string | null } | null
  copy: { status: CopyStatus } | null
  rule: CirculationRule
  activeLoanCount: number
  overdueLoanCount: number
  balancePaise: number
  /** Today in IST — pass istToday(), never a UTC date. */
  today: string
}

export function checkIssue(ctx: IssueContext): Block<IssueBlockCode> | null {
  const { member, copy, rule } = ctx

  if (!member) {
    return { code: 'MEMBER_NOT_FOUND', message: 'No library membership found for that person.' }
  }
  if (member.status === 'suspended') {
    return { code: 'MEMBER_SUSPENDED', message: 'This membership is suspended.' }
  }
  if (member.valid_until && member.valid_until < ctx.today) {
    return { code: 'MEMBER_EXPIRED', message: `This membership expired on ${member.valid_until}.` }
  }
  if (!copy) {
    return { code: 'COPY_NOT_FOUND', message: 'No copy with that accession number.' }
  }
  // 'reserved_hold' is deliberately not accepted here: honouring a hold means
  // checking whose it is, which is reservation logic and lands with it.
  if (copy.status !== 'available') {
    return { code: 'COPY_NOT_AVAILABLE', message: `That copy is ${copy.status.replace('_', ' ')}.` }
  }
  if (ctx.activeLoanCount >= rule.max_copies) {
    return {
      code: 'LIMIT_EXCEEDED',
      message: `Already holding ${ctx.activeLoanCount} of ${rule.max_copies} allowed books.`,
    }
  }
  if (rule.block_on_overdue && ctx.overdueLoanCount > 0) {
    return {
      code: 'HAS_OVERDUE',
      message: `${ctx.overdueLoanCount} book(s) already overdue.`,
    }
  }
  if (rule.block_threshold_paise !== null && ctx.balancePaise > rule.block_threshold_paise) {
    return {
      code: 'DUES_EXCEEDED',
      message: `Outstanding dues of ₹${(ctx.balancePaise / 100).toFixed(2)} exceed the limit.`,
    }
  }
  return null
}

export interface ReservationContext {
  member: { status: MemberStatus; valid_until: string | null } | null
  rule: CirculationRule
  /** Live holds this member already has, across all titles. */
  activeReservationCount: number
  /** They are already in the queue for THIS book. */
  alreadyQueued: boolean
  /** They are already holding a copy of this book on loan. */
  alreadyOnLoan: boolean
  /** Copies of this title that exist and are not withdrawn/lost. */
  circulatingCopies: number
  balancePaise: number
  today: string
}

/**
 * Can this member queue for this title? Same first-failure-wins shape as
 * checkIssue, and deliberately stricter in one place: nothing here is
 * overridable. A hold is not urgent — the librarian pushing past a limit at the
 * desk is helping someone standing in front of them, whereas overriding a
 * queue rule just moves one student ahead of another.
 */
export function checkReservation(ctx: ReservationContext): Block<ReservationBlockCode> | null {
  const { member, rule } = ctx

  if (!member) {
    return { code: 'MEMBER_NOT_FOUND', message: 'No library membership found for you yet — borrow a book once and one is created.' }
  }
  if (member.status === 'suspended') {
    return { code: 'MEMBER_SUSPENDED', message: 'This membership is suspended.' }
  }
  if (member.valid_until && member.valid_until < ctx.today) {
    return { code: 'MEMBER_EXPIRED', message: `This membership expired on ${member.valid_until}.` }
  }
  if (!rule.reservations_allowed) {
    return { code: 'RESERVATIONS_DISABLED', message: 'Your member category cannot place holds.' }
  }
  // Queueing for a book you are already holding would let one person hold a
  // copy and block the next one at the same time.
  if (ctx.alreadyOnLoan) {
    return { code: 'ALREADY_HOLDING', message: 'You already have this book out. Renew it instead.' }
  }
  if (ctx.alreadyQueued) {
    return { code: 'ALREADY_QUEUED', message: 'You are already in the queue for this book.' }
  }
  // A title whose every copy is written off or lost will never come back to
  // satisfy the hold, so the queue would be a promise nobody can keep.
  if (ctx.circulatingCopies === 0) {
    return { code: 'NOTHING_TO_QUEUE_FOR', message: 'The library has no circulating copies of this title.' }
  }
  if (ctx.activeReservationCount >= rule.max_active_reservations) {
    return {
      code: 'RESERVATION_LIMIT',
      message: `You already have ${ctx.activeReservationCount} of ${rule.max_active_reservations} allowed holds.`,
    }
  }
  if (rule.block_threshold_paise !== null && ctx.balancePaise > rule.block_threshold_paise) {
    return {
      code: 'DUES_EXCEEDED',
      message: `Clear ₹${(ctx.balancePaise / 100).toFixed(2)} in dues before placing a hold.`,
    }
  }
  return null
}

export interface RenewalContext {
  renewalCount: number
  maxRenewals: number
  dueDate: string
  balancePaise: number
  blockThresholdPaise: number | null
  today: string
}

export function checkRenewal(ctx: RenewalContext): Block<RenewalBlockCode> | null {
  if (ctx.renewalCount >= ctx.maxRenewals) {
    return {
      code: 'MAX_RENEWALS_REACHED',
      message: ctx.maxRenewals === 0
        ? 'This category cannot renew books.'
        : `Already renewed ${ctx.renewalCount} time(s) of ${ctx.maxRenewals} allowed.`,
    }
  }
  // An overdue book is brought back to the desk, not extended from a phone.
  if (ctx.dueDate < ctx.today) {
    return { code: 'ALREADY_OVERDUE', message: 'This book is overdue — return it at the desk.' }
  }
  if (ctx.blockThresholdPaise !== null && ctx.balancePaise > ctx.blockThresholdPaise) {
    return {
      code: 'DUES_EXCEEDED',
      message: `Clear ₹${(ctx.balancePaise / 100).toFixed(2)} in dues before renewing.`,
    }
  }
  return null
}
