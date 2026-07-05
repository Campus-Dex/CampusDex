'use client'

import { useEffect, useState } from 'react'
import { toast } from 'sonner'
import { Building2, Users, GraduationCap, Layers } from 'lucide-react'
import { ListSkeleton } from '@/components/ui/skeleton'
import { EmptyState } from '@/components/ui/empty-state'
import { getInstitutionAnalytics, type InstitutionAnalytics, type Breakdown } from '@/actions/admin'

/** A labelled horizontal bar list (department / year / batch distributions). */
function BreakdownList({ title, icon: Icon, items }: { title: string; icon: any; items: Breakdown[] }) {
  const max = Math.max(1, ...items.map(i => i.count))
  return (
    <div className="glass rounded-2xl p-5">
      <div className="flex items-center gap-2 mb-4">
        <Icon className="w-4 h-4 text-[hsl(var(--primary))]" />
        <h3 className="font-semibold text-sm">{title}</h3>
      </div>
      {items.length === 0 ? (
        <p className="text-xs text-[hsl(var(--muted-foreground))]">No data.</p>
      ) : (
        <div className="space-y-3">
          {items.map(i => (
            <div key={i.label}>
              <div className="flex items-center justify-between text-xs mb-1">
                <span className="font-medium truncate pr-2">{i.label}</span>
                <span className="text-[hsl(var(--muted-foreground))] shrink-0">{i.count}</span>
              </div>
              <div className="h-2 rounded-full bg-[hsl(var(--muted))] overflow-hidden">
                <div className="h-full rounded-full gradient-primary" style={{ width: `${(i.count / max) * 100}%` }} />
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

export function AdminInstitutionPanel() {
  const [data, setData] = useState<InstitutionAnalytics | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    getInstitutionAnalytics().then(({ data, error }) => {
      if (error) toast.error(error)
      else setData(data!)
      setLoading(false)
    })
  }, [])

  if (loading) return <ListSkeleton />
  if (!data) return <EmptyState icon={Building2} title="No institution data" description="User analytics are unavailable." />

  const stats = [
    { label: 'Total Users', value: data.totalUsers, icon: Users },
    { label: 'Students', value: data.totalStudents, icon: GraduationCap },
    { label: 'Faculty', value: data.totalFaculty, icon: Users },
  ]

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Working organization / institution header */}
      <div className="glass rounded-2xl p-5 flex items-center gap-4">
        <div className="w-12 h-12 rounded-2xl gradient-primary flex items-center justify-center text-white shrink-0">
          <Building2 className="w-6 h-6" />
        </div>
        <div>
          <p className="text-xs text-[hsl(var(--muted-foreground))] uppercase tracking-wider">Your institution</p>
          <h2 className="text-lg font-black">{data.institution}</h2>
        </div>
      </div>

      {/* Headline counts */}
      <div className="grid grid-cols-3 gap-4">
        {stats.map(s => (
          <div key={s.label} className="glass rounded-2xl p-5">
            <div className="flex items-center justify-between">
              <span className="text-xs text-[hsl(var(--muted-foreground))]">{s.label}</span>
              <s.icon className="w-4 h-4 text-[hsl(var(--primary))]" />
            </div>
            <div className="mt-2 text-2xl font-black">{s.value}</div>
          </div>
        ))}
      </div>

      {/* Distributions */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <BreakdownList title="Users by Department" icon={Building2} items={data.byDepartment} />
        <BreakdownList title="Users by Year" icon={GraduationCap} items={data.byYear} />
        <BreakdownList title="Users by Batch" icon={Layers} items={data.byBatch} />
      </div>
    </div>
  )
}
