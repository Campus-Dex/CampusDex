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
