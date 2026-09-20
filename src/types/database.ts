export interface Profile {
  id: string
  full_name: string
  email?: string
  avatar_url?: string
  bio?: string
  department?: string
  designation?: string
  college?: string
  year?: number
  roll_no?: string
  username?: string
  is_verified?: boolean
  verification_type?: 'student' | 'faculty' | 'institution' | 'organization' | null
  role: 'student' | 'faculty' | 'admin' | 'superadmin' | 'alumni' | 'club_leader' | 'user' | 'librarian'
  /** Admin-granted faculty capabilities (migration 170). */
  can_create_events?: boolean
  can_create_banners?: boolean
  xp_points: number
  level: number
  rank_tier?: string
  campus_coins: number
  skills?: string[]
  portfolio_bio?: string
  portfolio_projects?: any[]
  is_portfolio_public?: boolean
  portfolio_slug?: string
  instagram_url?: string
  linkedin_url?: string
  github_url?: string
  reputation?: number
  course?: string
  semester?: string
  roll_no_updated?: boolean
  batch_updated?: boolean
  college_updated?: boolean
  domain_updated?: boolean
  batch?: string
  phone?: string
  domain?: string
  created_at: string
  updated_at: string
}

export interface Event {
  id: string
  title: string
  description?: string
  start_date: string
  end_date?: string
  location?: string
  banner_url?: string
  event_type?: string
  organizer_id: string
  club_id?: string
  max_participants?: number
  is_featured?: boolean
  status?: string
  category?: string
  is_team_event?: boolean
  is_faculty_only?: boolean
  checkin_only?: boolean
  clubs?: Club | null
  created_at: string
}

export interface Club {
  id: string
  name: string
  description?: string
  logo_url?: string
  banner_url?: string
  category?: string
  type?: 'club' | 'cell' | string
  leader_id?: string
  is_active?: boolean
  tagline?: string
  created_at: string
}

export interface Post {
  id: string
  author_id: string
  content: string
  category?: string
  image_url?: string
  media_urls?: string[]
  like_count: number
  comment_count: number
  created_at: string
  club_id?: string | null
}

export interface PostWithAuthor extends Post {
  profiles: Profile
  clubs?: Club
  user_has_liked?: boolean
  user_has_saved?: boolean
}

// ─── ImageKit Types ─────────────────────────────────────────────────

export interface ImageKitUploadResult {
  url: string
  fileId: string
  name: string
  filePath: string
  size: number
  width?: number
  height?: number
  thumbnailUrl?: string
}

export interface UploadConfig {
  folder: string
  maxSizeBytes?: number
  allowedTypes?: string[]
  fileName?: string
  tags?: string[]
}

export interface UploadProgress {
  loaded: number
  total: number
  percentage: number
}

export interface UploadState {
  file: File
  preview?: string
  progress: number
  status: 'pending' | 'uploading' | 'success' | 'error'
  error?: string
  result?: ImageKitUploadResult
}

export interface DbNotification {
  id: string
  user_id: string
  title: string
  message: string
  type: string
  link?: string
  is_read: boolean
  created_at?: string
}

export interface ClubWithLeader extends Club {
  profiles?: Profile | null
  member_count: number
}

export interface EventWithOrganizer extends Event {
  profiles?: Profile | null
  registered_count?: number
  max_attendees?: number
}

export type PostWithStatus = PostWithAuthor

export interface CommentWithAuthor {
  id: string
  post_id: string
  user_id?: string
  author_id?: string
  content: string
  created_at?: string
  profiles?: Profile | null
}

export interface Hashtag {
  id: string
  name: string
  post_count: number
}

export type Database = any
