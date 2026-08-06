import { getSessionUser } from '@/lib/auth'
import { redirect } from 'next/navigation'
import { LandingView } from '@/components/landing/landing-view'

export default async function LandingPage() {
  const user = await getSessionUser()

  if (user) {
    redirect('/feed')
  }

  return <LandingView />
}
