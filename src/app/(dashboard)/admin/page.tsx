'use client'

import { useState, useEffect } from 'react'
import dynamic from 'next/dynamic'
import { PageSkeleton } from '@/components/ui/page-skeleton'
import { getUserRole } from '@/actions/auth'
import { isSuperAdmin } from '@/lib/roles'

// Code-split both views so they stay off the edge isolate until needed
const CampusAdminView = dynamic(() => import('./admin-view'), {
  ssr: false,
  loading: () => <PageSkeleton variant="table" />,
})

const SuperAdminControlCenter = dynamic(
  () => import('@/components/admin/superadmin-control-center').then(m => m.SuperAdminControlCenter),
  {
    ssr: false,
    loading: () => <PageSkeleton variant="table" />,
  }
)

export default function AdminPage() {
  const [role, setRole] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [viewMode, setViewMode] = useState<'control-center' | 'campus'>('control-center')

  useEffect(() => {
    getUserRole().then((r) => {
      setRole(r)
      setLoading(false)
    })
  }, [])

  if (loading) {
    return <PageSkeleton variant="table" />
  }

  // Super Admin: Defaults to the dedicated, clutter-free Super Admin Control Center
  if (isSuperAdmin(role)) {
    if (viewMode === 'campus') {
      return <CampusAdminView onSwitchToSuperAdmin={() => setViewMode('control-center')} />
    }
    return <SuperAdminControlCenter onSwitchToCampusView={() => setViewMode('campus')} />
  }

  // Regular Campus Administrator: Standard campus view
  return <CampusAdminView />
}
