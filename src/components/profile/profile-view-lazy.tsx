'use client'

import dynamic from 'next/dynamic'
import { PageSkeleton } from '@/components/ui/page-skeleton'
import type { Profile } from '@/types/database'

// ProfileView fetches every value it displays — stats, badges, gamification,
// portfolio, activity, batches — from useEffect, so server-rendering its
// ~2500-line tree produced markup with empty data that the browser discarded
// on hydration. Both profile routes sit behind the (dashboard) auth redirect,
// so that HTML is never indexed either. Free-plan Workers give the isolate
// 10ms of CPU for the whole request; this tree does not fit in it.
const ProfileView = dynamic(
  () => import('./profile-view').then(m => m.ProfileView),
  { ssr: false, loading: () => <PageSkeleton variant="detail" /> }
)

export function ProfileViewLazy(props: { profile: Profile; isOwnProfile: boolean }) {
  return <ProfileView {...props} />
}
