/**
 * CampusDex — Multi-Tenant Domain Types
 * ---------------------------------------------------------------------------
 * Hand-written row types mirroring migrations 100 & 101. Keep in sync with the
 * SQL enums via the shared string-literal types imported from the RBAC layer.
 * (When you wire up `supabase gen types`, these can be replaced by the
 * generated `Database` type — the app code depends only on these shapes.)
 */

import type {
  SystemRole,
  FacultyDesignation,
  ClubRole,
  TenantStatus,
  EventStatus,
} from '@/lib/rbac/roles'

export type UUID = string
export type Timestamp = string

export type InstitutionType =
  | 'engineering' | 'medical' | 'management' | 'arts_science'
  | 'architecture' | 'hotel_management' | 'law' | 'university' | 'other'

export type SubscriptionTier = 'free' | 'starter' | 'growth' | 'enterprise'
export type SubscriptionStatus = 'trialing' | 'active' | 'past_due' | 'canceled'
export type ClubStatus = 'active' | 'inactive' | 'archived'
export type JoinRequestStatus = 'pending' | 'approved' | 'rejected' | 'withdrawn'
export type RegistrationStatus = 'registered' | 'waitlisted' | 'cancelled'
export type VolunteerStatus = 'assigned' | 'confirmed' | 'declined' | 'completed'

export interface Organization {
  id: UUID
  name: string
  slug: string
  logo_url: string | null
  website: string | null
  email: string | null
  status: TenantStatus
  branding: Record<string, unknown>
  settings: Record<string, unknown>
  created_at: Timestamp
  updated_at: Timestamp
}

export interface Subscription {
  id: UUID
  organization_id: UUID
  tier: SubscriptionTier
  status: SubscriptionStatus
  max_institutions: number | null
  max_users: number | null
  current_period_end: Timestamp | null
  created_at: Timestamp
  updated_at: Timestamp
}

export interface Institution {
  id: UUID
  organization_id: UUID
  name: string
  code: string
  type: InstitutionType
  logo_url: string | null
  email: string | null
  address: string | null
  status: TenantStatus
  settings: Record<string, unknown>
  created_at: Timestamp
  updated_at: Timestamp
}

export interface User {
  id: UUID
  organization_id: UUID | null
  institution_id: UUID | null
  role: SystemRole
  full_name: string
  email: string
  avatar_url: string | null
  phone: string | null
  status: TenantStatus
  approved_by: UUID | null
  approved_at: Timestamp | null
  last_seen_at: Timestamp | null
  created_at: Timestamp
  updated_at: Timestamp
}

export interface FacultyProfile {
  user_id: UUID
  institution_id: UUID
  designation: FacultyDesignation
  employee_id: string | null
  department: string | null
  created_at: Timestamp
}

export interface StudentProfile {
  user_id: UUID
  institution_id: UUID
  student_id: string | null
  course: string | null
  branch: string | null
  year: number | null
  section: string | null
  created_at: Timestamp
}

export interface Club {
  id: UUID
  organization_id: UUID
  institution_id: UUID
  mentor_id: UUID | null
  name: string
  slug: string
  description: string | null
  tagline: string | null
  logo_url: string | null
  banner_url: string | null
  category: string | null
  status: ClubStatus
  member_count: number
  settings: Record<string, unknown>
  created_by: UUID | null
  created_at: Timestamp
  updated_at: Timestamp
}

export interface ClubMember {
  id: UUID
  club_id: UUID
  institution_id: UUID
  student_id: UUID
  role: ClubRole
  title: string | null
  joined_at: Timestamp
}

export interface ClubJoinRequest {
  id: UUID
  club_id: UUID
  institution_id: UUID
  student_id: UUID
  message: string | null
  status: JoinRequestStatus
  reviewed_by: UUID | null
  reviewed_at: Timestamp | null
  created_at: Timestamp
}

export interface ClubAnnouncement {
  id: UUID
  club_id: UUID
  institution_id: UUID
  author_id: UUID | null
  title: string | null
  content: string
  media_urls: string[]
  pinned: boolean
  created_at: Timestamp
}

export interface CampusEvent {
  id: UUID
  organization_id: UUID
  institution_id: UUID
  club_id: UUID | null
  title: string
  description: string | null
  banner_url: string | null
  venue: string | null
  category: string | null
  is_flagship: boolean
  start_date: Timestamp
  end_date: Timestamp
  capacity: number | null
  registered_count: number
  checked_in_count: number
  status: EventStatus
  created_by: UUID | null
  approved_by: UUID | null
  approved_at: Timestamp | null
  rejection_reason: string | null
  created_at: Timestamp
  updated_at: Timestamp
}

export interface EventRegistration {
  id: UUID
  event_id: UUID
  institution_id: UUID
  student_id: UUID
  status: RegistrationStatus
  qr_token: UUID
  checked_in: boolean
  checked_in_at: Timestamp | null
  checked_in_by: UUID | null
  created_at: Timestamp
}

export interface EventVolunteer {
  id: UUID
  event_id: UUID
  institution_id: UUID
  student_id: UUID
  team: string | null
  responsibilities: string | null
  status: VolunteerStatus
  can_scan: boolean
  assigned_by: UUID | null
  created_at: Timestamp
}

export interface Certificate {
  id: UUID
  event_id: UUID
  institution_id: UUID
  student_id: UUID
  certificate_url: string | null
  serial_no: string | null
  role_label: string
  issued_by: UUID | null
  issued_at: Timestamp
}

export interface EventGalleryItem {
  id: UUID
  event_id: UUID
  institution_id: UUID
  image_url: string
  caption: string | null
  uploaded_by: UUID | null
  created_at: Timestamp
}

export interface EventFeedback {
  id: UUID
  event_id: UUID
  institution_id: UUID
  student_id: UUID
  rating: number | null
  comment: string | null
  responses: Record<string, unknown>
  created_at: Timestamp
}

export interface AuditLog {
  id: number
  organization_id: UUID | null
  institution_id: UUID | null
  actor_id: UUID | null
  actor_role: SystemRole | null
  action: string
  resource_type: string
  resource_id: UUID | null
  metadata: Record<string, unknown>
  ip_address: string | null
  created_at: Timestamp
}
