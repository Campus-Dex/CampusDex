import { SettingsView } from '@/components/settings/settings-view'
import { getSessionRole } from '@/lib/auth'

export default async function SettingsPage() {
  // getSessionRole() reuses the profile the (dashboard) layout already fetched
  // in this request (both are React cache()'d), where getUserRole() issued its
  // own second `profiles` query. Same value, one fewer round trip.
  const role = (await getSessionRole()) ?? 'student'
  return <SettingsView userRole={role} />
}
