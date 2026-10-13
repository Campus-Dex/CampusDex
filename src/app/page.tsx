import { getSessionUser } from '@/lib/auth'
import { redirect } from 'next/navigation'
import { LandingView } from '@/components/landing/landing-view'
import type { Metadata } from 'next'

export const metadata: Metadata = {
  title: { absolute: 'CampusDex – Campus Clubs, Events & Student Community' },
}

export default async function LandingPage() {
  const user = await getSessionUser()

  if (user) {
    redirect('/feed')
  }

  return <LandingView />
}
