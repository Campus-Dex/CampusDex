'use client'

import { useState, useEffect, useCallback } from 'react'
import { toast } from 'sonner'
import { Globe, Building2, Building, Users, CalendarDays, IdCard, Plus, Loader2 } from 'lucide-react'
import { StatCard } from '@/components/ui/stat-card'
import { EmptyState } from '@/components/ui/empty-state'
import { ListSkeleton } from '@/components/ui/skeleton'
import {
  getPlatformStats, listOrganizations, createOrganization,
  listInstitutions, createInstitution,
  type PlatformStats, type OrganizationRow, type InstitutionRow,
} from '@/actions/platform'

const INSTITUTION_TYPES = [
  'engineering', 'medical', 'management', 'arts_science',
  'architecture', 'hotel_management', 'law', 'university', 'other',
]

const inputCls =
  'w-full px-3 py-2.5 rounded-xl bg-[hsl(var(--muted))] border border-transparent text-sm focus:outline-none focus:ring-2 focus:ring-[hsl(var(--ring)/0.5)] transition-all'

export function SuperAdminPanels({ tab }: { tab: string }) {
  if (tab === 'platform') return <PlatformPanel />
  if (tab === 'organizations') return <OrganizationsPanel />
  if (tab === 'institutions') return <InstitutionsPanel />
  return null
}

/* ---------------- Platform analytics ---------------- */
function PlatformPanel() {
  const [stats, setStats] = useState<PlatformStats | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    getPlatformStats().then(({ stats, error }) => {
      if (error) toast.error(error)
      else setStats(stats!)
      setLoading(false)
    })
  }, [])

  if (loading) return <ListSkeleton />
  if (!stats) return <EmptyState icon={Globe} title="No platform data" description="Platform analytics are unavailable." />

  const tiles = [
    { label: 'Organizations', value: stats.organizations, icon: Globe, color: 'text-blue-400' },
    { label: 'Institutions', value: stats.institutions, icon: Building, color: 'text-sky-400' },
    { label: 'Users', value: stats.users, icon: IdCard, color: 'text-violet-400' },
    { label: 'Clubs', value: stats.clubs, icon: Users, color: 'text-emerald-400' },
    { label: 'Events', value: stats.events, icon: CalendarDays, color: 'text-amber-400' },
  ]
  return (
    <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-4 animate-fade-in">
      {tiles.map((t, i) => (
        <StatCard key={t.label} title={t.label} value={t.value} icon={t.icon} colorClass={t.color} delay={(i + 1) * 0.05} />
      ))}
    </div>
  )
}

/* ---------------- Organizations ---------------- */
function OrganizationsPanel() {
  const [orgs, setOrgs] = useState<OrganizationRow[]>([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [form, setForm] = useState({ name: '', slug: '', domain: '', email: '' })

  const load = useCallback(async () => {
    setLoading(true)
    const { organizations, error } = await listOrganizations()
    if (error) toast.error(error)
    setOrgs(organizations)
    setLoading(false)
  }, [])
  useEffect(() => { load() }, [load])

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    setSaving(true)
    const { error } = await createOrganization(form)
    setSaving(false)
    if (error) return toast.error(error)
    toast.success('Organization created')
    setForm({ name: '', slug: '', domain: '', email: '' })
    load()
  }

  return (
    <div className="space-y-6 animate-fade-in">
      <form onSubmit={submit} className="glass rounded-2xl p-5 grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div className="sm:col-span-2 font-semibold text-sm">Create organization</div>
        <input className={inputCls} placeholder="Name (e.g. Gateway Education)" value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} required />
        <input className={inputCls} placeholder="Slug (e.g. gateway)" value={form.slug} onChange={e => setForm({ ...form, slug: e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, '') })} required />
        <input className={inputCls} placeholder="Domain (e.g. gateway.edu.in)" value={form.domain} onChange={e => setForm({ ...form, domain: e.target.value })} />
        <input className={inputCls} type="email" placeholder="Contact email (optional)" value={form.email} onChange={e => setForm({ ...form, email: e.target.value })} />
        <div className="sm:col-span-2">
          <button disabled={saving} className="inline-flex items-center gap-2 gradient-primary text-white text-sm font-semibold px-4 py-2.5 rounded-xl disabled:opacity-50">
            {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />} Create
          </button>
        </div>
      </form>

      {loading ? <ListSkeleton /> : orgs.length === 0 ? (
        <EmptyState icon={Globe} title="No organizations" description="Create the first education group above." />
      ) : (
        <div className="glass rounded-2xl overflow-hidden">
          {orgs.map(o => (
            <div key={o.id} className="flex items-center justify-between gap-4 px-5 py-3 border-b border-[hsl(var(--border)/0.3)] last:border-0">
              <div className="min-w-0">
                <p className="text-sm font-medium truncate">{o.name}</p>
                <p className="text-xs text-[hsl(var(--muted-foreground))] truncate">/{o.slug}{o.domain ? ` · ${o.domain}` : ''}</p>
              </div>
              <div className="flex items-center gap-3 shrink-0 text-xs text-[hsl(var(--muted-foreground))]">
                <span>{o.institution_count} institutions</span>
                <span className="rounded-full bg-emerald-500/15 text-emerald-500 px-2 py-0.5 capitalize">{o.status}</span>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

/* ---------------- Institutions ---------------- */
function InstitutionsPanel() {
  const [orgs, setOrgs] = useState<OrganizationRow[]>([])
  const [institutions, setInstitutions] = useState<InstitutionRow[]>([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [form, setForm] = useState({ organizationId: '', name: '', code: '', type: 'other', domain: '' })

  const load = useCallback(async () => {
    setLoading(true)
    const [{ organizations }, { institutions, error }] = await Promise.all([listOrganizations(), listInstitutions()])
    if (error) toast.error(error)
    setOrgs(organizations)
    setInstitutions(institutions)
    setLoading(false)
  }, [])
  useEffect(() => { load() }, [load])

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    if (!form.organizationId) return toast.error('Choose an organization')
    setSaving(true)
    const { error } = await createInstitution(form)
    setSaving(false)
    if (error) return toast.error(error)
    toast.success('Institution created')
    setForm({ organizationId: form.organizationId, name: '', code: '', type: 'other', domain: '' })
    load()
  }

  return (
    <div className="space-y-6 animate-fade-in">
      <form onSubmit={submit} className="glass rounded-2xl p-5 grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div className="sm:col-span-2 font-semibold text-sm">Create institution</div>
        <select className={inputCls} value={form.organizationId} onChange={e => setForm({ ...form, organizationId: e.target.value })} required>
          <option value="">Select organization…</option>
          {orgs.map(o => <option key={o.id} value={o.id}>{o.name}</option>)}
        </select>
        <select className={inputCls} value={form.type} onChange={e => setForm({ ...form, type: e.target.value })}>
          {INSTITUTION_TYPES.map(t => <option key={t} value={t} className="capitalize">{t.replace('_', ' ')}</option>)}
        </select>
        <input className={inputCls} placeholder="Name (e.g. Gateway Institute of Engineering)" value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} required />
        <input className={inputCls} placeholder="Code (e.g. GIET)" value={form.code} onChange={e => setForm({ ...form, code: e.target.value.toUpperCase() })} required />
        <input className={inputCls} placeholder="Domain (optional)" value={form.domain} onChange={e => setForm({ ...form, domain: e.target.value })} />
        <div className="sm:col-span-2">
          <button disabled={saving} className="inline-flex items-center gap-2 gradient-primary text-white text-sm font-semibold px-4 py-2.5 rounded-xl disabled:opacity-50">
            {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />} Create
          </button>
        </div>
      </form>

      {loading ? <ListSkeleton /> : institutions.length === 0 ? (
        <EmptyState icon={Building2} title="No institutions" description="Create an institution under an organization above." />
      ) : (
        <div className="glass rounded-2xl overflow-hidden">
          {institutions.map(i => (
            <div key={i.id} className="flex items-center justify-between gap-4 px-5 py-3 border-b border-[hsl(var(--border)/0.3)] last:border-0">
              <div className="min-w-0">
                <p className="text-sm font-medium truncate">{i.name} <span className="text-[hsl(var(--muted-foreground))]">({i.code})</span></p>
                <p className="text-xs text-[hsl(var(--muted-foreground))] truncate">{i.org_name} · {i.type.replace('_', ' ')}{i.domain ? ` · ${i.domain}` : ''}</p>
              </div>
              <span className="shrink-0 text-xs rounded-full bg-emerald-500/15 text-emerald-500 px-2 py-0.5 capitalize">{i.status}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
