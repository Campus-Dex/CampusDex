/**
 * CampusDex — Library module row types
 * ---------------------------------------------------------------------------
 * Hand-written to mirror migrations 186+, the same way src/types/tenancy.ts
 * mirrors 100/101. `Database` in database.ts is `any`, so these are what the
 * app actually type-checks against.
 *
 * Every field named `*_paise` is an integer count of paise (100 = ₹1). There
 * are no rupee floats in this module.
 */

export type MemberCategory = 'student' | 'faculty' | 'staff' | 'guest'
export type MemberStatus = 'active' | 'suspended' | 'expired'

export type CopyStatus =
  | 'available' | 'issued' | 'reserved_hold' | 'in_transit'
  | 'lost' | 'damaged' | 'withdrawn'

export type CopyCondition = 'new' | 'good' | 'fair' | 'poor'
export type AcquisitionSource = 'purchase' | 'donation' | 'grant' | 'transfer'

export interface LibraryCategory {
  id: string
  name: string
  code: string | null
  parent_id: string | null
}

export interface LibraryBook {
  id: string
  title: string
  subtitle: string | null
  authors: string[]
  isbn_10: string | null
  isbn_13: string | null
  publisher: string | null
  edition: string | null
  publication_year: number | null
  language: string
  category_id: string | null
  subject_tags: string[]
  description: string | null
  cover_url: string | null
  cover_file_id: string | null
  page_count: number | null
  created_at: string
  updated_at: string
}

/** A book row as the catalogue list renders it. */
export type BookWithCounts = LibraryBook & {
  total_copies: number
  available_copies: number
}

export interface LibraryCopy {
  id: string
  book_id: string
  accession_number: string
  barcode: string | null
  status: CopyStatus
  condition: CopyCondition
  shelf_location: string | null
  branch_id: string | null
  acquisition_source: AcquisitionSource | null
  vendor: string | null
  price_paise: number | null
  acquired_on: string | null
  notes: string | null
}

export interface LibraryMember {
  id: string
  user_id: string
  member_code: string
  member_category: MemberCategory
  status: MemberStatus
  suspension_reason: string | null
  valid_until: string | null
}

export interface CirculationRule {
  id: string
  member_category: MemberCategory
  loan_period_days: number
  max_copies: number
  max_renewals: number
  renewal_period_days: number
  fine_per_day_paise: number
  grace_days: number
  max_fine_per_loan_paise: number | null
  block_threshold_paise: number | null
  block_on_overdue: boolean
  reservations_allowed: boolean
  max_active_reservations: number
  reservation_hold_hours: number
}

/**
 * The subset of a rule frozen onto a loan at issue time. Fines are ALWAYS
 * computed from this, never by re-reading library_circulation_rules — a book
 * borrowed at ₹1/day stays at ₹1/day after the rate is raised.
 */
export interface RuleSnapshot {
  loan_period_days: number
  renewal_period_days: number
  max_renewals: number
  fine_per_day_paise: number
  grace_days: number
  max_fine_per_loan_paise: number | null
}

export type ReservationStatus = 'pending' | 'ready' | 'fulfilled' | 'cancelled' | 'expired'

export interface LibraryReservation {
  id: string
  book_id: string
  member_id: string
  status: ReservationStatus
  reserved_at: string
  held_copy_id: string | null
  ready_at: string | null
  expires_at: string | null
}

/** A hold as the member's own page and the desk queue render it. */
export type ReservationView = LibraryReservation & {
  title: string
  authors: string[]
  /** 1-based place in the queue, derived at read time — never stored. */
  position: number
  member_code?: string
  member_name?: string
}

/** Draft returned by the ISBN lookup. Never written to the DB on its own. */
export interface BookDraft {
  title: string
  subtitle: string | null
  authors: string[]
  isbn_10: string | null
  isbn_13: string | null
  publisher: string | null
  publication_year: number | null
  page_count: number | null
  cover_url: string | null
}
