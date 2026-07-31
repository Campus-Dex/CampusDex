/**
 * GVAC — Gateway Value Added Courses
 * ---------------------------------------------------------------------------
 * Row shapes mirroring `supabase/migrations/150_gvac_module.sql`. Hand-written
 * to match the rest of `src/types/database.ts` rather than generated, so the
 * embedded-relation shapes the actions actually select are typed too.
 */

import type { Profile } from './database'

export type GvacCourseStatus =
  | 'draft'
  | 'open'
  | 'closed'
  | 'allocating'
  | 'active'
  | 'completed'
  | 'archived'

export type GvacSubmissionStatus =
  | 'draft'
  | 'submitted'
  | 'under_review'
  | 'allocated'
  | 'waitlisted'
  | 'rejected'

export type GvacAllocationStatus =
  | 'allocated'
  | 'waitlisted'
  | 'rejected'
  | 'completed'
  | 'dropped'

export type GvacAllocationType = 'manual' | 'auto' | 'override'

export type GvacAttendanceStatus = 'present' | 'absent' | 'late' | 'excused'

export type GvacResourceType = 'pdf' | 'ppt' | 'video' | 'link'

/** Every state a student's GVAC journey can be surfaced in. */
export type GvacStudentStage =
  | 'window_closed'
  | 'window_open'
  | 'submitted'
  | 'under_review'
  | 'allocated'
  | 'waitlisted'
  | 'rejected'
  | 'active'
  | 'completed'

export interface GvacSettings {
  id: boolean
  academic_term: string
  preference_window_open: boolean
  preference_opens_at: string | null
  preference_deadline: string | null
  required_preferences: number
  allow_auto_allocation: boolean
  allow_preference_edit: boolean
  announcement: string | null
  updated_by: string | null
  updated_at: string
}

export interface GvacCourse {
  id: string
  code: string
  title: string
  short_description: string | null
  description: string | null
  image_url: string | null
  image_file_id: string | null
  category: string
  department: string | null
  duration_weeks: number
  schedule: string | null
  venue: string | null
  total_seats: number
  allocated_seats: number
  faculty_coordinator_id: string | null
  registration_start: string | null
  preference_deadline: string | null
  course_start_date: string | null
  course_end_date: string | null
  status: GvacCourseStatus
  created_by: string | null
  created_at: string
  updated_at: string
  /** Embedded via `faculty_coordinator_id (…)`. */
  coordinator?: Pick<Profile, 'id' | 'full_name' | 'avatar_url' | 'department'> | null
}

export interface GvacPreferenceChoice {
  id: string
  submission_id: string
  course_id: string
  rank: number
  created_at: string
  course?: GvacCourse | null
}

export interface GvacSubmission {
  id: string
  student_id: string
  department: string | null
  semester: string | null
  batch: string | null
  status: GvacSubmissionStatus
  submitted_at: string
  updated_at: string
  choices?: GvacPreferenceChoice[]
  student?: Pick<Profile, 'id' | 'full_name' | 'avatar_url' | 'roll_no' | 'department' | 'semester' | 'email'> | null
}

export interface GvacAllocation {
  id: string
  student_id: string
  course_id: string | null
  allocation_type: GvacAllocationType
  preference_rank: number | null
  reason: string | null
  status: GvacAllocationStatus
  allocated_by: string | null
  allocated_at: string
  completed_at: string | null
  created_at: string
  updated_at: string
  course?: GvacCourse | null
  student?: Pick<Profile, 'id' | 'full_name' | 'avatar_url' | 'roll_no' | 'department' | 'semester'> | null
  allocator?: Pick<Profile, 'id' | 'full_name'> | null
}

export interface GvacSession {
  id: string
  course_id: string
  title: string
  session_date: string
  start_time: string | null
  end_time: string | null
  section: string
  created_by: string | null
  created_at: string
}

export interface GvacAttendanceRecord {
  id: string
  session_id: string
  course_id: string
  student_id: string
  status: GvacAttendanceStatus
  marked_by: string | null
  marked_at: string
  session?: GvacSession | null
  student?: Pick<Profile, 'id' | 'full_name' | 'avatar_url' | 'roll_no'> | null
}

export interface GvacResource {
  id: string
  course_id: string
  title: string
  description: string | null
  resource_type: GvacResourceType
  file_url: string | null
  file_id: string | null
  external_link: string | null
  uploaded_by: string | null
  created_at: string
  course?: Pick<GvacCourse, 'id' | 'title' | 'code'> | null
}

export interface GvacCertificate {
  id: string
  course_id: string
  student_id: string
  certificate_url: string | null
  completion_date: string
  issued_by: string | null
  issued_at: string
  course?: Pick<GvacCourse, 'id' | 'title' | 'code' | 'duration_weeks'> | null
  student?: Pick<Profile, 'id' | 'full_name' | 'roll_no' | 'department' | 'course'> | null
}

/** Roster entry used by the faculty attendance sheet. */
export interface GvacRosterStudent {
  id: string
  full_name: string
  roll_no: string | null
  avatar_url: string | null
  department: string | null
  semester: string | null
  course?: string | null
}

/** Aggregated attendance for one student in one course. */
export interface GvacAttendanceSummary {
  total: number
  present: number
  absent: number
  percentage: number
}

/** Everything the student shell needs in a single round trip. */
export interface GvacStudentContext {
  settings: GvacSettings | null
  submission: GvacSubmission | null
  allocation: GvacAllocation | null
  stage: GvacStudentStage
  availableCourses: number
  canEditPreferences: boolean
}

export interface GvacAdminStats {
  totalCourses: number
  activeCourses: number
  totalSeats: number
  allocatedSeats: number
  submissions: number
  allocated: number
  waitlisted: number
  pending: number
}

export interface GvacCourseReportRow {
  course: GvacCourse
  allocated: number
  waitlisted: number
  utilisation: number
  attendance: number
  preferenceDemand: [number, number, number, number]
}
