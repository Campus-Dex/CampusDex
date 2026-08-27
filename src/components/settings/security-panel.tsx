'use client'

import { useState } from 'react'
import { MonitorSmartphone, ShieldCheck } from 'lucide-react'
import { LoginHistory } from './login-history'
import { SignInActivity } from './signin-activity'
import { cn } from '@/lib/utils'

const TABS = [
  {
    id: 'devices' as const,
    label: 'Devices',
    icon: MonitorSmartphone,
    hint: 'Where you are signed in right now. Sign out any device you do not recognise.',
  },
  {
    id: 'activity' as const,
    label: 'Sign-in activity',
    icon: ShieldCheck,
    hint: 'Every successful and failed attempt to sign in to your account.',
  },
]

export function SecurityPanel() {
  const [tab, setTab] = useState<'devices' | 'activity'>('devices')
  const active = TABS.find(t => t.id === tab)!

  return (
    <div>
      <div className="flex gap-2 mb-4">
        {TABS.map(t => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={cn(
              'px-4 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-2 cursor-pointer',
              tab === t.id
                ? 'gradient-primary text-white shadow-md'
                : 'bg-[hsl(var(--muted))] text-[hsl(var(--muted-foreground))] hover:text-[hsl(var(--foreground))]'
            )}
          >
            <t.icon className="w-4 h-4" />
            {t.label}
          </button>
        ))}
      </div>

      <p className="text-xs text-[hsl(var(--muted-foreground))] mb-4">{active.hint}</p>

      {tab === 'devices' ? <LoginHistory /> : <SignInActivity />}
    </div>
  )
}
