import type { Profile } from '@/types/database'

const FRESHER_BATCHES = ['2026-2030', '2026-2029', '2026-2028']
const ADMIN_ROLES = ['admin', 'superadmin', 'super_admin', 'organization_admin', 'institution_admin']

/**
 * Profile fields a user must fill before they get full campus access.
 * Shared by the nag modal and the server-side registration guard so both
 * agree on what "complete" means.
 */
export function getMissingProfileFields(
  profile: Partial<Profile> | null
): { key: string; label: string }[] {
  if (!profile) return []
  if (profile.role && ADMIN_ROLES.includes(profile.role)) return []

  const isFaculty = profile.role === 'faculty'
  const isStudent = profile.role === 'student' || !profile.role
  const isPharmacy =
    (profile.department || '').toLowerCase().includes('pharmacy') ||
    (profile.course || '').toLowerCase().includes('pharm')
  const isFresher = !isPharmacy && (profile.year === 1 || FRESHER_BATCHES.includes(profile.batch || ''))
  const invalidFresherRoll =
    isStudent && isFresher && !!profile.roll_no && !/^GE\/2026\/\d{2,4}$/i.test(profile.roll_no.trim())

  const missing: { key: string; label: string }[] = []

  if (!profile.department || profile.department.trim() === '') {
    missing.push({ key: 'department', label: isFaculty ? 'Department Name' : 'Department / Branch' })
  }
  if (isStudent && (!profile.roll_no || profile.roll_no.trim() === '' || invalidFresherRoll)) {
    missing.push({
      key: 'roll_no',
      label: isFresher ? 'Roll Number in GE/2026/000 format' : 'Roll Number / Student ID',
    })
  }
  if (isStudent && (!profile.batch || profile.batch.trim() === '')) {
    missing.push({ key: 'batch', label: 'Batch / Graduation Year' })
  }
  if (!profile.phone && !(profile as any).mobile_number) {
    missing.push({ key: 'mobile', label: 'Mobile Number' })
  }

  return missing
}

export const INCOMPLETE_PROFILE_ERROR =
  'Complete your profile before registering for events'
