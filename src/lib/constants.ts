// XP and Campus Coins (CC) rewards for various actions
export const XP_REWARDS = {
  // Core Point Actions
  JOIN_CLUB: 10,
  ATTEND_CLUB_MEETING: 5,
  ATTEND_EVENT: 10,
  SUBMIT_EVENT_FEEDBACK: 5,
  SOCIAL_MEDIA_PROMOTION: 15,
  COMPETITION_PARTICIPATE: 15,
  VOLUNTEER_EVENT: 15,
  CO_ORGANIZER: 20,
  ORGANIZE_EVENT_LEAD: 25,
  
  // Competition Results
  WIN_3RD_PRIZE: 20,
  WIN_2ND_PRIZE: 25,
  WIN_1ST_PRIZE: 30,

  // Milestone Bonuses
  BONUS_VOLUNTEER_5: 20,
  BONUS_VOLUNTEER_10: 40,
  BONUS_LEAD_ORGANIZER_3: 30,

  // Legacy fallback compatibility
  CREATE_POST: 10,
  RECEIVE_LIKE: 2,
  COMMENT: 5,
  RECEIVE_COMMENT: 3,
  CREATE_EVENT: 25,
  FIRST_POST: 50,
  PROFILE_COMPLETE: 40,
  VOLUNTEER_COMPLETE: 15,
  CERTIFICATE_VERIFIED: 30,
  EVENT_REGISTER: 5,
  MENTORSHIP_COMPLETE: 40,
} as const

export const PENALTIES = {
  REGISTERED_ABSENT: -5,
  VOLUNTEER_NO_SHOW: -10,
  ORGANIZER_NO_SHOW: -20,
} as const

// Rescaled 50-Level XP Thresholds (Matching actual 4-year campus activity)
export const LEVEL_THRESHOLDS = [
  // Explorer (Levels 1-5)
  0, 40, 90, 160, 250,
  // Contributor (Levels 6-10)
  340, 450, 580, 730, 900,
  // Achiever (Levels 11-15)
  1080, 1280, 1500, 1740, 2000,
  // Leader (Levels 16-20)
  2260, 2560, 2880, 3220, 3600,
  // Champion (Levels 21-25)
  3950, 4340, 4760, 5210, 5700,
  // Ambassador (Levels 26-30)
  6140, 6620, 7140, 7700, 8300,
  // Visionary (Levels 31-35)
  8860, 9460, 10090, 10760, 11500,
  // Elite (Levels 36-40)
  12180, 12900, 13660, 14460, 15300,
  // Legend (Levels 41-45)
  16080, 16910, 17790, 18720, 19700,
  // Sovereign (Levels 46-50)
  20600, 21550, 22550, 23600, 24700
] as const

export const MAX_LEVEL = LEVEL_THRESHOLDS.length

export function getLevelFromXP(xp: number): number {
  for (let i = LEVEL_THRESHOLDS.length - 1; i >= 0; i--) {
    if (xp >= LEVEL_THRESHOLDS[i]) return i + 1
  }
  return 1
}

export function getXPForNextLevel(currentLevel: number): number {
  if (currentLevel >= MAX_LEVEL) return LEVEL_THRESHOLDS[MAX_LEVEL - 1]
  return LEVEL_THRESHOLDS[currentLevel]
}

export function getXPProgress(xp: number, level: number): number {
  const currentThreshold = LEVEL_THRESHOLDS[level - 1] || 0
  const nextThreshold = LEVEL_THRESHOLDS[level] || LEVEL_THRESHOLDS[MAX_LEVEL - 1]
  const progress = ((xp - currentThreshold) / (nextThreshold - currentThreshold)) * 100
  return Math.min(Math.max(progress, 0), 100)
}

const STAGES = [
  'Explorer',
  'Contributor',
  'Achiever',
  'Leader',
  'Champion',
  'Ambassador',
  'Visionary',
  'Elite',
  'Legend',
  'Sovereign'
]

const NUMERALS = ['I', 'II', 'III', 'IV', 'V']

export function getStageTitle(level: number): string {
  const safeLevel = Math.max(1, Math.min(50, level))
  const stageIndex = Math.floor((safeLevel - 1) / 5)
  const subLevelIndex = (safeLevel - 1) % 5
  return `${STAGES[stageIndex]} ${NUMERALS[subLevelIndex]}`
}

// Campus Coins (CC) Store Catalog
export interface StoreItem {
  id: string
  name: string
  category: string
  ccCost: number
  tier: number
  description: string
  image: string
  stock: number
}

export const REDEMPTION_CATALOG: StoreItem[] = [
  // Tier 1 - Starter
  { id: 't1-stickers', name: 'Event Sticker Pack', category: 'Starter', ccCost: 15, tier: 1, description: 'Cool vinyl stickers for laptop & notebooks', image: '🎨', stock: 100 },
  { id: 't1-keychain', name: 'Keychain / Badge Pin', category: 'Starter', ccCost: 25, tier: 1, description: 'Branded metal badge pin or acrylic keychain', image: '🔑', stock: 100 },
  { id: 't1-bookmark', name: 'Bookmark Set', category: 'Starter', ccCost: 25, tier: 1, description: 'Set of 3 premium inspirational bookmarks', image: '🔖', stock: 100 },
  
  // Tier 2 - Everyday
  { id: 't2-canteen', name: 'Canteen Voucher (₹100)', category: 'Everyday', ccCost: 90, tier: 2, description: 'Redeemable for snacks at campus canteen', image: '🍔', stock: 50 },
  { id: 't2-notebook', name: 'Notebook / Diary', category: 'Everyday', ccCost: 90, tier: 2, description: 'Hardcover branded college journal', image: '📓', stock: 50 },
  { id: 't2-mug', name: 'Branded Coffee Mug', category: 'Everyday', ccCost: 110, tier: 2, description: 'Ceramic mug with CampusDex artwork', image: '☕', stock: 40 },

  // Special Perk
  { id: 't-priority-pass', name: 'Priority Event Pass', category: 'Perk', ccCost: 200, tier: 3, description: 'Skip-the-line check-in & guaranteed front row seating', image: '🎫', stock: 30 },

  // Tier 3 - Popular
  { id: 't3-totebag', name: 'Campus Tote Bag', category: 'Popular', ccCost: 150, tier: 3, description: 'Eco-friendly canvas tote bag', image: '🛍️', stock: 40 },
  { id: 't3-waterbottle', name: 'Stainless Water Bottle', category: 'Popular', ccCost: 180, tier: 3, description: 'Insulated 750ml stainless steel bottle', image: '🧴', stock: 30 },
  { id: 't3-tshirt', name: 'Club / Event T-Shirt', category: 'Popular', ccCost: 220, tier: 3, description: 'High-quality cotton branded tee', image: '👕', stock: 30 },

  // Tier 4 - Premium
  { id: 't4-pendrive-32', name: 'Pendrive (32GB USB 3.0)', category: 'Premium', ccCost: 300, tier: 4, description: 'Fast USB 3.0 flash drive for docs & media', image: '💾', stock: 20 },
  { id: 't4-pendrive-64', name: 'Pendrive (64GB USB 3.0)', category: 'Premium', ccCost: 400, tier: 4, description: 'High-capacity flash storage', image: '💾', stock: 15 },
  { id: 't4-backpack', name: 'Campus Backpack', category: 'Premium', ccCost: 550, tier: 4, description: 'Padded laptop compartment backpack', image: '🎒', stock: 10 },

  // Tier 5 - Elite
  { id: 't5-earphones', name: 'Wireless Earphones', category: 'Elite', ccCost: 650, tier: 5, description: 'TWS Bluetooth earbuds with charging case', image: '🎧', stock: 8 },
  { id: 't5-powerbank', name: 'Power Bank (10,000 mAh)', category: 'Elite', ccCost: 700, tier: 5, description: 'Dual port fast-charging battery bank', image: '🔋', stock: 8 },
  { id: 't5-hoodie', name: 'Campus Hoodie / Jacket', category: 'Elite', ccCost: 750, tier: 5, description: 'Premium fleece embroidered hoodie', image: '🧥', stock: 5 },

  // Tier 6 - Flagship
  { id: 't6-speaker', name: 'Bluetooth Speaker', category: 'Flagship', ccCost: 1000, tier: 6, description: 'Portable wireless stereo speaker', image: '🔊', stock: 3 },
  { id: 't6-giftcard', name: 'Amazon Gift Card (₹500)', category: 'Flagship', ccCost: 1000, tier: 6, description: 'Digital Amazon shopping voucher', image: '💳', stock: 5 },
  { id: 't6-smartwatch', name: 'Budget Smartwatch', category: 'Flagship', ccCost: 1200, tier: 6, description: 'Fitness tracker with heart-rate & display', image: '⌚', stock: 2 },
]

// Post categories
export const POST_CATEGORIES = [
  { value: 'general', label: 'General', color: 'bg-slate-500' },
  { value: 'academic', label: 'Academic', color: 'bg-blue-500' },
  { value: 'social', label: 'Social', color: 'bg-sky-500' },
  { value: 'events', label: 'Events', color: 'bg-emerald-500' },
  { value: 'announcements', label: 'Announcements', color: 'bg-amber-500' },
  { value: 'achievements', label: 'Achievements', color: 'bg-rose-500' },
] as const

// Club categories
export const CLUB_CATEGORIES = [
  'Technology',
  'Arts',
  'Sports',
  'Music',
  'Science',
  'Literature',
  'Social Service',
  'Business',
  'Gaming',
  'Other',
] as const

// Departments
export const DEPARTMENTS = [
  'Computer Science (DCS)',
  'Electrical Engineering (EE)',
  'Mechanical Engineering (ME)',
  'Civil Engineering (CE)',
  'Electronics (ECE)',
  'Information Technology (IT)',
  'Biotechnology (BT)',
  'Chemical Engineering (CHE)',
  'Mathematics',
  'Physics',
  'Chemistry',
  'Business Administration (MBA)',
  'Other',
] as const

// Volunteer team types
export const VOLUNTEER_TEAM_TYPES = [
  { value: 'technical', label: 'Technical Team', icon: '💻' },
  { value: 'registration', label: 'Registration Team', icon: '📋' },
  { value: 'hospitality', label: 'Hospitality Team', icon: '🤝' },
  { value: 'logistics', label: 'Logistics Team', icon: '📦' },
  { value: 'photography', label: 'Photography Team', icon: '📸' },
  { value: 'media', label: 'Media Team', icon: '🎬' },
  { value: 'other', label: 'Other', icon: '⚙️' },
] as const

// Certificate platforms
export const CERTIFICATE_PLATFORMS = [
  { value: 'ibm', label: 'IBM', icon: '🔵' },
  { value: 'google', label: 'Google', icon: '🟢' },
  { value: 'microsoft', label: 'Microsoft', icon: '🟦' },
  { value: 'cisco', label: 'Cisco', icon: '🔴' },
  { value: 'aws', label: 'AWS', icon: '🟧' },
  { value: 'coursera', label: 'Coursera', icon: '📘' },
  { value: 'udemy', label: 'Udemy', icon: '🟣' },
  { value: 'nptel', label: 'NPTEL', icon: '🇮🇳' },
  { value: 'hackathon', label: 'Hackathon', icon: '🏆' },
  { value: 'workshop', label: 'Workshop', icon: '🔧' },
  { value: 'internship', label: 'Internship', icon: '💼' },
  { value: 'other', label: 'Other', icon: '📄' },
] as const

// Broadcast message types
export const BROADCAST_MESSAGE_TYPES = [
  { value: 'event_reminder', label: 'Event Reminder', icon: '⏰' },
  { value: 'venue_change', label: 'Venue Change', icon: '📍' },
  { value: 'food_announcement', label: 'Food Announcement', icon: '🍕' },
  { value: 'emergency', label: 'Emergency', icon: '🚨' },
  { value: 'deadline_update', label: 'Deadline Update', icon: '📅' },
  { value: 'mentor_announcement', label: 'Mentor Announcement', icon: '👨‍🏫' },
  { value: 'general', label: 'General', icon: '📢' },
  { value: 'custom', label: 'Custom', icon: '✉️' },
] as const

// Badge definitions
export const BADGE_DEFINITIONS = [
  { name: 'First Steps', description: 'Create your first post', criteria: 'first_post', icon: '🚀' },
  { name: 'Social Butterfly', description: 'Join 3 clubs', criteria: 'join_3_clubs', icon: '🦋' },
  { name: 'Event Explorer', description: 'Attend 5 events', criteria: 'attend_5_events', icon: '🎪' },
  { name: 'Rising Star', description: 'Reach Level 5', criteria: 'reach_level_5', icon: '⭐' },
  { name: 'Influencer', description: 'Get 50 likes on posts', criteria: 'receive_50_likes', icon: '💫' },
  { name: 'Commentator', description: 'Write 20 comments', criteria: 'write_20_comments', icon: '💬' },
  { name: 'Club Champion', description: 'Lead a club', criteria: 'lead_club', icon: '🏆' },
  { name: 'Campus Legend', description: 'Reach Level 10', criteria: 'reach_level_10', icon: '👑' },
  { name: 'Event Master', description: 'Organize 3 events', criteria: 'organize_3_events', icon: '🎯' },
  { name: 'Profile Pro', description: 'Complete your profile', criteria: 'complete_profile', icon: '✨' },
  { name: 'Volunteer Hero', description: 'Complete 5 volunteer duties', criteria: 'volunteer_5_events', icon: '🦸' },
  { name: 'Certified Pro', description: 'Verify 3 certificates', criteria: 'verify_3_certs', icon: '📜' },
  { name: 'Mentor Guide', description: 'Complete 3 mentorship sessions', criteria: 'mentor_3_sessions', icon: '🧭' },
  { name: 'Interview Ready', description: 'Complete 3 mock interviews', criteria: 'mock_3_interviews', icon: '🎤' },
] as const

export const POSTS_PER_PAGE = 10
export const LEADERBOARD_PER_PAGE = 25

export const COLLEGE_DEPARTMENTS_COURSES = {
  GIET: {
    'Dept of Computer Science (DCS)': ['B.Tech CSE', 'B.Tech CST', 'B.Tech CSE (AI/ML)'],
    'Dept of Computer Applications (DCA)': ['BCA', 'MCA'],
    'Dept of Management Studies (DMS)': ['BBA', 'MBA'],
  },
  GCAD: {
    'Dept of Architecture (DA)': ['B.Arch'],
  },
  GCP: {
    'Dept of Pharmacy (DP)': ['B.Pharma', 'D.Pharma'],
  },
  BMIET: {
    'Dept of Computer Science (DCS)': ['B.Tech CSE', 'B.Tech CST', 'B.Tech CSE (AI/ML)', 'B.Tech CSE (DS)', 'B.Tech IT'],
    'Dept of Computer Applications (DCA)': ['BCA', 'MCA'],
    'Dept of Management Studies (DMS)': ['BBA', 'MBA'],
    'Dept of Electronics & Communication (ECE)': ['B.Tech ECE'],
    'Dept of Mechanical Engineering (ME)': ['B.Tech ME'],
    'Dept of Civil Engineering (CE)': ['B.Tech CE'],
  },
  GE: {
    'General / Administration': ['General'],
  },
} as const

export function resolveCollegeKey(collegeName?: string): 'GIET' | 'GCAD' | 'GCP' | 'BMIET' | 'GE' | null {
  if (!collegeName) return null
  const upper = collegeName.toUpperCase()
  if (upper.includes('BMIET') || upper.includes('BHAGWAN MAHAVIR')) return 'BMIET'
  if (upper.includes('GIET') || upper.includes('ENGINEERING')) return 'GIET'
  if (upper.includes('GCAD') || upper.includes('ARCHITECTURE')) return 'GCAD'
  if (upper.includes('GCP') || upper.includes('PHARMACY')) return 'GCP'
  if (upper.includes('GATEWAY EDUCATION') || upper.includes('GE')) return 'GE'
  return null
}

export function getShortDepartment(department?: string): string {
  if (!department) return 'N/A'
  const upper = department.toUpperCase().trim()

  if (upper.includes('APPLIED SCIENCE') || upper.includes('HUMANITIES') || upper.includes('ASHC')) return 'ASHC'
  if (upper.includes('COMPUTER SCIENCE') || upper.includes('DCS')) return 'DCS'
  if (upper.includes('COMPUTER APPLICATIONS') || upper.includes('DCA')) return 'DCA'
  if (upper.includes('MANAGEMENT') || upper.includes('DMS')) return 'DMS'
  if (upper.includes('ARCHITECTURE') || upper.includes('DA')) return 'DA'
  if (upper.includes('PHARMACY') || upper.includes('DP')) return 'DP'

  if (upper.includes('ELECTRICAL') || upper === 'EE') return 'EE'
  if (upper.includes('MECHANICAL') || upper === 'ME') return 'ME'
  if (upper.includes('CIVIL') || upper === 'CE') return 'CE'
  if (upper.includes('INFORMATION TECHNOLOGY') || upper === 'IT') return 'IT'
  if (upper.includes('ELECTRONICS') || upper === 'ECE') return 'ECE'
  if (upper.includes('BIOTECHNOLOGY') || upper === 'BT') return 'BT'
  if (upper.includes('CHEMICAL') || upper === 'CHE') return 'CHE'
  if (upper.includes('BUSINESS ADMINISTRATION') || upper === 'MBA') return 'BA'

  return department
}

/** Bucket label for students whose course field is blank, shared by the batches
 *  admin tab and the action that fetches a course roster. */
export const NO_COURSE = 'No course set'

/**
 * Fine owed on one loan, in rupees. Freezes at `returned_on` once the book is
 * back. Both dates are YYYY-MM-DD, which Date.parse reads as UTC midnight —
 * exact whole-day arithmetic with no DST drift. Deliberate; do not "fix" it.
 *
 * ponytail: the rate lives in library_settings, so editing it re-prices every
 * unsettled loan. Add a per-loan rate column only if a rate ever needs
 * grandfathering.
 */
export function libraryFine(dueOn: string, returnedOn: string | null, ratePerDay: number): number {
  const end = returnedOn ?? new Date().toISOString().slice(0, 10)
  const days = Math.floor((Date.parse(end) - Date.parse(dueOn)) / 86_400_000)
  return days > 0 ? days * ratePerDay : 0
}

/** `date` (YYYY-MM-DD) shifted by n days. Parsed as UTC midnight like
 *  libraryFine, so it never drifts a day in a non-UTC timezone. */
export function addDays(date: string, n: number): string {
  return new Date(Date.parse(date + 'T00:00:00Z') + n * 86_400_000).toISOString().slice(0, 10)
}

/** A YYYY-MM-DD date as `05 Sep 2026`. Parsed at local midnight so the day
 *  shown is the day stored. */
export function formatLoanDate(date: string): string {
  return new Date(date + 'T00:00:00').toLocaleDateString('en-GB', {
    day: '2-digit', month: 'short', year: 'numeric',
  })
}

/** Today, in the viewer's own timezone. `toISOString()` would hand back
 *  yesterday for anyone east of UTC before their morning offset. */
export function localToday(): string {
  return new Date().toLocaleDateString('en-CA')
}
