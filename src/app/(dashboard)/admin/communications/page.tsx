'use client'

import dynamic from 'next/dynamic'
import { PageSkeleton } from '@/components/ui/page-skeleton'

// This view fetches everything it displays from Server Actions in useEffect, so
// server-rendering it produced markup with no data that the browser discarded on
// hydration. Workers Free allows 10ms CPU per invocation; that render does not
// fit in it. Client-only render keeps the work off the isolate.
const View = dynamic(() => import('./communications-view'), {
  ssr: false,
  loading: () => <PageSkeleton variant="list" />,
})

export default function CommunicationsPage() {
  return <View />
}
