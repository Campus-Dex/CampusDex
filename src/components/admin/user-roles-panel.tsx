'use client'

import { useEffect, useState } from 'react'
import { Loader2, Plus, X } from 'lucide-react'
import { toast } from 'sonner'

import {
  fetchGrantableRoles, fetchOrgUnits, fetchUserMemberships,
  grantMembership, revokeMembership,
} from '@/actions/admin'
import { formatISTDate } from '@/lib/utils'

type Membership = {
  id: string
  role: string
  label: string
  orgUnitName: string | null
  isPrimary: boolean
  revokedAt: string | null
  revokeReason: string | null
}
type OrgUnit = { id: string; name: string; kind: string; depth: number }
type RoleOption = { role: string; label: string; description: string | null }

/**
 * Grant and revoke scoped roles for one user.
 *
 * The role list comes from `public.app_roles` and the scope list from
 * `public.org_units` — neither is hardcoded here. That is the whole point of
 * moving the matrix into the database: seeding a thirteenth persona makes it
 * appear in this dropdown with no deploy and no edit to this file.
 *
 * Loads on expand rather than with the user list: three reads per row would be
 * ~1700 requests on a 570-user page, and almost nobody opens more than one.
 */
export function UserRolesPanel({ userId, onClose }: { userId: string; onClose?: () => void }) {
  const [open, setOpen] = useState(!onClose ? false : true)
  const [loading, setLoading] = useState(true)
  const [memberships, setMemberships] = useState<Membership[]>([])
  const [roles, setRoles] = useState<RoleOption[]>([])
  const [units, setUnits] = useState<OrgUnit[]>([])
  const [pickedRole, setPickedRole] = useState('')
  const [pickedUnit, setPickedUnit] = useState('')
  const [busy, setBusy] = useState(false)
  const [tick, setTick] = useState(0)

  useEffect(() => {
    if (!open && !onClose) return
    let live = true
    Promise.all([fetchUserMemberships(userId), fetchGrantableRoles(), fetchOrgUnits()])
      .then(([m, r, u]) => {
        if (!live) return
        if (m.error) toast.error(m.error)
        setMemberships(m.memberships as Membership[])
        setRoles(r.roles as RoleOption[])
        setUnits(u.units as OrgUnit[])
        setLoading(false)
      })
    return () => { live = false }
  }, [open, onClose, userId, tick])

  async function onGrant() {
    if (!pickedRole) return toast.error('Pick a role to grant.')
    setBusy(true)
    const res = await grantMembership(userId, pickedRole, pickedUnit || null)
    setBusy(false)
    if (res.error) return toast.error(res.error)
    toast.success('Role granted')
    setPickedRole(''); setPickedUnit('')
    setTick(t => t + 1)
  }

  async function onRevoke(id: string, label: string) {
    // Ending someone's access is deliberate, so it asks — and the reason is
    // kept on the row, because "why did they stop being HOD" is the question
    // someone asks six months later.
    const reason = window.prompt(`End ${label}? The record is kept.

Reason (optional):`)
    if (reason === null) return
    setBusy(true)
    const res = await revokeMembership(id, reason)
    setBusy(false)
    if (res.error) return toast.error(res.error)
    toast.success('Role ended')
    setTick(t => t + 1)
  }

  const handleClose = () => {
    if (onClose) {
      onClose()
    } else {
      setOpen(false)
    }
  }

  if (!open && !onClose) {
    return (
      <button
        onClick={() => setOpen(true)}
        className="text-xs font-semibold text-[hsl(var(--muted-foreground))] hover:text-blue-600 dark:hover:text-blue-400"
      >
        Roles &amp; scope
      </button>
    )
  }

  return (
    <div className="mt-3 p-4 rounded-xl border border-[hsl(var(--border))] bg-[hsl(var(--muted)/0.3)] space-y-3">
      <div className="flex items-center justify-between">
        <h4 className="text-xs font-bold uppercase tracking-wider text-[hsl(var(--muted-foreground))]">
          Roles &amp; scope
        </h4>
        <button
          onClick={handleClose}
          className="p-1 rounded-lg hover:bg-[hsl(var(--muted))] text-[hsl(var(--muted-foreground))]"
          aria-label="Close roles panel"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>

      {loading ? (
        <Loader2 className="w-4 h-4 animate-spin text-[hsl(var(--muted-foreground))]" />
      ) : (
        <>
          <ul className="space-y-1.5">
            {memberships.filter(m => !m.revokedAt).map(m => (
              <li key={m.id} className="flex items-center gap-3 text-xs">
                <span className="font-semibold text-[hsl(var(--foreground))]">{m.label}</span>
                <span className="text-[hsl(var(--muted-foreground))]">
                  {m.orgUnitName ?? 'whole institution'}
                </span>
                {/* The primary row mirrors profiles.role; it changes through the
                    role dropdown, never here, or the two would drift apart. */}
                {m.isPrimary ? (
                  <span className="ml-auto text-[10px] uppercase tracking-wider text-[hsl(var(--muted-foreground))]">
                    main role
                  </span>
                ) : (
                  <button
                    onClick={() => onRevoke(m.id, m.label)}
                    disabled={busy}
                    className="ml-auto text-[hsl(var(--muted-foreground))] hover:text-rose-500 disabled:opacity-50"
                  >
                    end
                  </button>
                )}
              </li>
            ))}
          </ul>

          {/* Roles they used to hold. Kept and shown rather than deleted: a
              membership is a fact about the past as much as a permission for
              the present, and "was HOD until March" has to stay answerable. */}
          {memberships.some(m => m.revokedAt) && (
            <div className="pt-2 border-t border-[hsl(var(--border)/0.6)]">
              <p className="text-[10px] uppercase tracking-wider text-[hsl(var(--muted-foreground))] mb-1.5">
                Previously held
              </p>
              <ul className="space-y-1">
                {memberships.filter(m => m.revokedAt).map(m => (
                  <li key={m.id} className="flex items-center gap-3 text-xs opacity-60">
                    <span className="line-through">{m.label}</span>
                    <span>{m.orgUnitName ?? 'whole institution'}</span>
                    <span className="ml-auto">
                      until {formatISTDate(m.revokedAt!)}
                      {m.revokeReason ? ` · ${m.revokeReason}` : ''}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          <div className="flex flex-wrap items-center gap-2 pt-1">
            <select
              value={pickedRole}
              onChange={e => setPickedRole(e.target.value)}
              className="px-2 py-1.5 rounded-lg border border-[hsl(var(--border))] bg-[hsl(var(--background))] text-xs"
            >
              <option value="">Add a role...</option>
              {roles.map(r => (
                <option key={r.role} value={r.role}>{r.label}</option>
              ))}
            </select>

            <select
              value={pickedUnit}
              onChange={e => setPickedUnit(e.target.value)}
              className="px-2 py-1.5 rounded-lg border border-[hsl(var(--border))] bg-[hsl(var(--background))] text-xs"
            >
              <option value="">Whole institution</option>
              {units.map(u => (
                // Indented by depth so the tree reads as a tree in a flat list.
                <option key={u.id} value={u.id}>
                  {' '.repeat(u.depth * 3)}{u.name}
                </option>
              ))}
            </select>

            <button
              onClick={onGrant}
              disabled={busy || !pickedRole}
              className="flex items-center gap-1 px-3 py-1.5 rounded-lg gradient-primary text-white text-xs font-semibold disabled:opacity-50"
            >
              {busy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Plus className="w-3.5 h-3.5" />}
              Grant
            </button>
          </div>
        </>
      )}
    </div>
  )
}
