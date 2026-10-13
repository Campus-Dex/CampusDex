import type { Metadata } from 'next'
import { PortalSearch } from './portal-search'

export const metadata: Metadata = {
  title: 'Find Your Campus',
  description: 'Search for your college or university and sign in to its CampusDex portal for clubs, events and the campus feed.',
}

export default function PortalPage() {
  return <PortalSearch />
}
