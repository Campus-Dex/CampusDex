'use client'

import { useState } from 'react'
import { BarChart3, BookMarked, Bookmark, Repeat, ScanLine, Users } from 'lucide-react'
import { cn } from '@/lib/utils'

import { CirculationPanel } from './circulation-panel'
import { CatalogPanel } from './catalog-panel'
import { MembersPanel } from './members-panel'
import { HoldsPanel } from './holds-panel'
import { ReportsPanel } from './reports-panel'
import { AuditPanel } from './audit-panel'

const TABS = [
  { value: 'circulation', label: 'Circulation', icon: Repeat },
  { value: 'catalog', label: 'Catalogue', icon: BookMarked },
  { value: 'members', label: 'Members', icon: Users },
  { value: 'holds', label: 'Holds', icon: Bookmark },
  { value: 'reports', label: 'Reports', icon: BarChart3 },
  { value: 'audit', label: 'Audit', icon: ScanLine },
] as const

/**
 * The librarian's desk. Tabs are hand-rolled buttons, matching the admin panel
 * and the profile view — this app has no tabs component and does not need one
 * for three of them.
 */
export function LibraryDesk() {
  const [tab, setTab] = useState<(typeof TABS)[number]['value']>('circulation')

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap gap-2">
        {TABS.map(({ value, label, icon: Icon }) => (
          <button
            key={value}
            onClick={() => setTab(value)}
            className={cn(
              'flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-semibold transition-all',
              tab === value
                ? 'gradient-primary text-white shadow-md'
                : 'bg-[hsl(var(--muted))] text-[hsl(var(--muted-foreground))] hover:text-[hsl(var(--foreground))]',
            )}
          >
            <Icon className="w-4 h-4" />
            {label}
          </button>
        ))}
      </div>

      {tab === 'circulation' && <CirculationPanel />}
      {tab === 'catalog' && <CatalogPanel />}
      {tab === 'members' && <MembersPanel />}
      {tab === 'holds' && <HoldsPanel />}
      {tab === 'reports' && <ReportsPanel />}
      {tab === 'audit' && <AuditPanel />}
    </div>
  )
}
