'use client'

import { useState, useEffect, useCallback } from 'react'
import { listPlatformAdmins, type PlatformAdminUser } from '@/actions/platform'
import { updateUserRole, adminResetUserPassword, fetchAllUsers } from '@/actions/admin'
import { getInitials, cn } from '@/lib/utils'
import { Shield, Crown, Globe, Building2, Search, KeyRound, Copy, Check, Plus, Loader2, RefreshCw } from 'lucide-react'
import { toast } from 'sonner'
import { Modal } from '@/components/ui/modal'
import { PasswordStrengthMeter } from '@/components/ui/password-strength'
import { evaluatePasswordStrength } from '@/lib/password-validator'
import { generatePassword } from '@/components/admin/create-user-tab'
import { EmptyState } from '@/components/ui/empty-state'
import { ListSkeleton } from '@/components/ui/skeleton'

export function SuperAdminAdminsTab() {
  const [admins, setAdmins] = useState<PlatformAdminUser[]>([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')
  const [tierFilter, setTierFilter] = useState('all')

  // Password reset state
  const [pwTarget, setPwTarget] = useState<PlatformAdminUser | null>(null)
  const [pwValue, setPwValue] = useState('')
  const [savingPw, setSavingPw] = useState(false)
  const [pwDone, setPwDone] = useState<{ email: string; password: string } | null>(null)
  const [pwCopied, setPwCopied] = useState(false)

  // Role change state
  const [roleTarget, setRoleTarget] = useState<PlatformAdminUser | null>(null)
  const [selectedRole, setSelectedRole] = useState('')
  const [savingRole, setSavingRole] = useState(false)

  // Promote new admin modal
  const [showPromoteModal, setShowPromoteModal] = useState(false)
  const [promoteSearch, setPromoteSearch] = useState('')
  const [userSearchResults, setUserSearchResults] = useState<any[]>([])
  const [searchingUsers, setSearchingUsers] = useState(false)
  const [promotedRole, setPromotedRole] = useState('admin')
  const [promotingUserId, setPromotingUserId] = useState<string | null>(null)

  const load = useCallback(async () => {
    setLoading(true)
    const { admins: list, error } = await listPlatformAdmins(search)
    if (error) toast.error(error)
    else setAdmins(list)
    setLoading(false)
  }, [search])

  useEffect(() => {
    load()
  }, [load])

  // Filter admins based on selected tier
  const filteredAdmins = admins.filter(admin => {
    if (tierFilter === 'super') return admin.role === 'superadmin' || admin.role === 'super_admin'
    if (tierFilter === 'org') return admin.role === 'organization_admin'
    if (tierFilter === 'inst') return admin.role === 'admin' || admin.role === 'institution_admin'
    return true
  })

  // Handle Password Reset
  async function handleResetPassword() {
    if (!pwTarget || !pwValue) return
    setSavingPw(true)
    const { error } = await adminResetUserPassword(pwTarget.id, pwValue)
    setSavingPw(false)
    if (error) return toast.error(error)

    toast.success(`Password reset for ${pwTarget.full_name}`)
    setPwDone({ email: pwTarget.email || pwTarget.username || '', password: pwValue })
    setPwTarget(null)
    setPwValue('')
  }

  // Handle Role Change
  async function handleUpdateRole() {
    if (!roleTarget || !selectedRole) return
    setSavingRole(true)
    const { error } = await updateUserRole(roleTarget.id, selectedRole)
    setSavingRole(false)
    if (error) return toast.error(error)

    toast.success(`Role updated for ${roleTarget.full_name}`)
    setRoleTarget(null)
    load()
  }

  // Search candidates to promote
  async function handleSearchPromoteCandidates(term: string) {
    setPromoteSearch(term)
    if (!term || term.trim().length < 2) {
      setUserSearchResults([])
      return
    }
    setSearchingUsers(true)
    const { users } = await fetchAllUsers(term, 1)
    setSearchingUsers(false)
    setUserSearchResults(users.filter((u: any) => !['superadmin', 'super_admin', 'admin', 'institution_admin', 'organization_admin'].includes(u.role)))
  }

  // Execute promotion
  async function handlePromoteCandidate(userId: string, userName: string) {
    setPromotingUserId(userId)
    const { error } = await updateUserRole(userId, promotedRole)
    setPromotingUserId(null)
    if (error) return toast.error(error)

    toast.success(`Promoted ${userName} to administrator`)
    setShowPromoteModal(false)
    setPromoteSearch('')
    setUserSearchResults([])
    load()
  }

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Top Header & Search Controls */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-base sm:text-lg font-bold flex items-center gap-2">
            <Shield className="w-5 h-5 text-primary" />
            Platform Administrators
          </h2>
          <p className="text-xs text-[hsl(var(--muted-foreground))]">
            Global administrative governance. Appoint and configure organization, campus, and platform administrators.
          </p>
        </div>

        <div className="flex items-center gap-2 w-full sm:w-auto">
          <button
            onClick={() => { setShowPromoteModal(true); setPromoteSearch(''); setUserSearchResults([]) }}
            className="inline-flex items-center gap-2 gradient-primary hover:opacity-90 text-white font-semibold text-xs px-4 py-2.5 rounded-xl transition-all shadow-sm active:scale-[0.98]"
          >
            <Plus className="w-4 h-4" />
            Promote Administrator
          </button>
          <button
            onClick={load}
            className="p-2.5 rounded-xl bg-[hsl(var(--muted))] hover:bg-[hsl(var(--card))] border border-[hsl(var(--border)/0.6)] text-[hsl(var(--muted-foreground))] hover:text-[hsl(var(--foreground))] transition-colors"
            title="Refresh list"
          >
            <RefreshCw className={cn("w-4 h-4", loading && "animate-spin")} />
          </button>
        </div>
      </div>

      {/* Filter and Search Bar */}
      <div className="flex flex-col sm:flex-row items-center gap-3">
        <div className="relative flex-1 w-full">
          <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-[hsl(var(--muted-foreground))]" />
          <input
            type="text"
            placeholder="Search admins by name, username, or email..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-[hsl(var(--muted))] border border-transparent text-sm focus:outline-none focus:ring-2 focus:ring-[hsl(var(--ring)/0.5)] transition-all"
          />
        </div>

        <div className="flex items-center gap-1.5 p-1 bg-[hsl(var(--muted))] rounded-xl border border-[hsl(var(--border)/0.5)] w-full sm:w-auto overflow-x-auto">
          {[
            { id: 'all', label: 'All Tiers' },
            { id: 'super', label: 'Super Admins' },
            { id: 'org', label: 'Org Admins' },
            { id: 'inst', label: 'Institution Admins' },
          ].map(f => (
            <button
              key={f.id}
              onClick={() => setTierFilter(f.id)}
              className={cn(
                "px-3 py-1.5 text-xs font-semibold rounded-lg transition-all whitespace-nowrap",
                tierFilter === f.id
                  ? "bg-[hsl(var(--card))] text-primary shadow-sm"
                  : "text-[hsl(var(--muted-foreground))] hover:text-[hsl(var(--foreground))]"
              )}
            >
              {f.label}
            </button>
          ))}
        </div>
      </div>

      {/* Admins Table */}
      {loading ? (
        <ListSkeleton />
      ) : filteredAdmins.length === 0 ? (
        <EmptyState
          icon={Shield}
          title="No administrators found"
          description={search ? "No administrators matched your search query." : "No administrators registered under this tier."}
        />
      ) : (
        <div className="glass rounded-2xl overflow-hidden border border-[hsl(var(--border)/0.5)]">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-[hsl(var(--border)/0.5)] bg-[hsl(var(--muted)/0.5)] text-xs text-[hsl(var(--muted-foreground))] font-semibold">
                  <th className="px-5 py-3">Administrator</th>
                  <th className="px-4 py-3">Administrative Tier</th>
                  <th className="px-4 py-3">Campus / College</th>
                  <th className="px-4 py-3">Account Status</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[hsl(var(--border)/0.2)]">
                {filteredAdmins.map(admin => {
                  const isSuper = admin.role === 'superadmin' || admin.role === 'super_admin'
                  const isOrg = admin.role === 'organization_admin'

                  return (
                    <tr key={admin.id} className="hover:bg-[hsl(var(--muted)/0.3)] transition-colors">
                      <td className="px-5 py-3">
                        <div className="flex items-center gap-3">
                          <div className={cn(
                            "w-9 h-9 rounded-full flex items-center justify-center font-bold text-xs shrink-0 overflow-hidden",
                            isSuper
                              ? "bg-amber-500/15 border border-amber-500/30 text-amber-400"
                              : "bg-primary/10 border border-primary/20 text-primary"
                          )}>
                            {admin.avatar_url ? (
                              <img src={admin.avatar_url} alt="" className="w-full h-full object-cover" />
                            ) : (
                              getInitials(admin.full_name)
                            )}
                          </div>
                          <div className="min-w-0">
                            <p className="font-semibold text-sm flex items-center gap-1.5 truncate">
                              {admin.full_name}
                              {isSuper && <Crown className="w-3.5 h-3.5 text-amber-400 shrink-0" />}
                            </p>
                            <p className="text-xs text-[hsl(var(--muted-foreground))] truncate">
                              {admin.email || (admin.username ? `@${admin.username}` : 'No email')}
                            </p>
                          </div>
                        </div>
                      </td>

                      <td className="px-4 py-3">
                        <span className={cn(
                          "inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold",
                          isSuper ? "bg-gradient-to-r from-amber-500 to-yellow-400 text-black shadow-sm font-bold" :
                          isOrg ? "bg-purple-500/15 text-purple-400 border border-purple-500/30" :
                          "bg-primary/15 text-primary border border-primary/30"
                        )}>
                          {isSuper ? <Crown className="w-3 h-3" /> : isOrg ? <Globe className="w-3 h-3" /> : <Building2 className="w-3 h-3" />}
                          {isSuper ? 'Super Admin' : isOrg ? 'Org Admin' : 'Institution Admin'}
                        </span>
                      </td>

                      <td className="px-4 py-3 text-xs text-[hsl(var(--muted-foreground))]">
                        {admin.college || (isSuper ? 'Platform-wide' : 'Global')}
                      </td>

                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2">
                          <span className={cn(
                            "w-2 h-2 rounded-full",
                            admin.email_confirmed ? "bg-emerald-500" : "bg-amber-500"
                          )} />
                          <span className="text-xs font-medium">
                            {admin.email_confirmed ? 'Active' : 'Unconfirmed'}
                          </span>
                        </div>
                      </td>

                      <td className="px-4 py-3 text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            onClick={() => {
                              setPwTarget(admin)
                              setPwValue(generatePassword())
                            }}
                            className="p-1.5 rounded-lg bg-[hsl(var(--muted))] hover:bg-primary/15 hover:text-primary text-[hsl(var(--muted-foreground))] transition-colors"
                            title="Reset administrator password"
                          >
                            <KeyRound className="w-3.5 h-3.5" />
                          </button>

                          <button
                            onClick={() => {
                              setRoleTarget(admin)
                              setSelectedRole(admin.role)
                            }}
                            className="text-xs px-2.5 py-1 rounded-lg bg-[hsl(var(--muted))] hover:bg-[hsl(var(--card))] border border-[hsl(var(--border)/0.5)] font-medium transition-colors"
                          >
                            Edit Role
                          </button>
                        </div>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Password Reset Modal */}
      {pwTarget && (
        <Modal isOpen={!!pwTarget} onClose={() => setPwTarget(null)} title="Reset Administrator Password">
          <div className="space-y-4">
            <p className="text-xs text-[hsl(var(--muted-foreground))]">
              Generate a temporary high-entropy password for <strong className="text-[hsl(var(--foreground))]">{pwTarget.full_name}</strong>.
            </p>

            <div className="space-y-2">
              <label className="text-xs font-medium text-[hsl(var(--muted-foreground))]">New Password</label>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={pwValue}
                  onChange={(e) => setPwValue(e.target.value)}
                  className="flex-1 px-3 py-2 rounded-xl bg-[hsl(var(--muted))] border border-[hsl(var(--border)/0.5)] text-sm font-mono focus:outline-none focus:ring-2 focus:ring-[hsl(var(--ring)/0.5)]"
                />
                <button
                  type="button"
                  onClick={() => setPwValue(generatePassword())}
                  className="px-3 py-2 rounded-xl bg-[hsl(var(--muted))] hover:bg-[hsl(var(--card))] border border-[hsl(var(--border)/0.5)] text-xs font-semibold"
                >
                  Regenerate
                </button>
              </div>
              <PasswordStrengthMeter password={pwValue} />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setPwTarget(null)}
                className="px-4 py-2 rounded-xl bg-[hsl(var(--muted))] hover:bg-[hsl(var(--card))] border border-[hsl(var(--border)/0.5)] text-xs font-semibold"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={savingPw || evaluatePasswordStrength(pwValue).score < 3}
                onClick={handleResetPassword}
                className="inline-flex items-center gap-2 gradient-primary text-white px-4 py-2 rounded-xl text-xs font-bold disabled:opacity-50"
              >
                {savingPw && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                Set Password
              </button>
            </div>
          </div>
        </Modal>
      )}

      {/* Password Done Confirmation Modal */}
      {pwDone && (
        <Modal isOpen={!!pwDone} onClose={() => { setPwDone(null); setPwCopied(false) }} title="Password Reset Complete">
          <div className="space-y-4">
            <div className="p-4 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-xs text-emerald-500 font-medium">
              Password has been successfully updated. Share these credentials with the administrator securely.
            </div>

            <div className="space-y-2">
              <div className="p-3 rounded-xl bg-[hsl(var(--muted))] font-mono text-xs space-y-1 border border-[hsl(var(--border)/0.5)]">
                <div><span className="text-[hsl(var(--muted-foreground))]">Account:</span> {pwDone.email}</div>
                <div><span className="text-[hsl(var(--muted-foreground))]">Password:</span> <span className="text-primary font-bold">{pwDone.password}</span></div>
              </div>

              <button
                type="button"
                onClick={() => {
                  navigator.clipboard.writeText(`CampusDex Administrator Credentials:\nAccount: ${pwDone.email}\nPassword: ${pwDone.password}`)
                  setPwCopied(true)
                  setTimeout(() => setPwCopied(false), 2000)
                }}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[hsl(var(--card))] border border-[hsl(var(--border)/0.5)] text-xs font-semibold hover:bg-[hsl(var(--muted))] transition-colors"
              >
                {pwCopied ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
                {pwCopied ? 'Copied to Clipboard' : 'Copy Credentials'}
              </button>
            </div>

            <div className="flex justify-end pt-2">
              <button
                type="button"
                onClick={() => { setPwDone(null); setPwCopied(false) }}
                className="px-4 py-2 rounded-xl gradient-primary text-white text-xs font-bold"
              >
                Done
              </button>
            </div>
          </div>
        </Modal>
      )}

      {/* Role Change Modal */}
      {roleTarget && (
        <Modal isOpen={!!roleTarget} onClose={() => setRoleTarget(null)} title="Modify Administrator Role">
          <div className="space-y-4">
            <p className="text-xs text-[hsl(var(--muted-foreground))]">
              Select the administrative authority tier for <strong className="text-[hsl(var(--foreground))]">{roleTarget.full_name}</strong>.
            </p>

            <div className="space-y-2">
              {[
                { role: 'superadmin', label: 'Super Admin', desc: 'Platform Supervisor with global root authority.' },
                { role: 'organization_admin', label: 'Organization Admin', desc: 'Enterprise group administrator over constituent campuses.' },
                { role: 'admin', label: 'Institution Admin', desc: 'Local campus administrator over clubs and events.' },
                { role: 'student', label: 'Demote to Regular User', desc: 'Revoke all administrative access and privileges.' },
              ].map(opt => (
                <label
                  key={opt.role}
                  className={cn(
                    "flex items-start gap-3 p-3 rounded-xl border cursor-pointer transition-all",
                    selectedRole === opt.role
                      ? "bg-primary/10 border-primary/40 text-[hsl(var(--foreground))]"
                      : "bg-[hsl(var(--muted)/0.4)] border-transparent hover:bg-[hsl(var(--muted))]"
                  )}
                >
                  <input
                    type="radio"
                    name="adminRoleOption"
                    value={opt.role}
                    checked={selectedRole === opt.role}
                    onChange={(e) => setSelectedRole(e.target.value)}
                    className="mt-0.5 accent-[hsl(var(--primary))]"
                  />
                  <div>
                    <div className="text-xs font-bold">{opt.label}</div>
                    <div className="text-[11px] text-[hsl(var(--muted-foreground))]">{opt.desc}</div>
                  </div>
                </label>
              ))}
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setRoleTarget(null)}
                className="px-4 py-2 rounded-xl bg-[hsl(var(--muted))] hover:bg-[hsl(var(--card))] border border-[hsl(var(--border)/0.5)] text-xs font-semibold"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={savingRole}
                onClick={handleUpdateRole}
                className="inline-flex items-center gap-2 gradient-primary text-white px-4 py-2 rounded-xl text-xs font-bold disabled:opacity-50"
              >
                {savingRole && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                Confirm Change
              </button>
            </div>
          </div>
        </Modal>
      )}

      {/* Promote New Admin Modal */}
      {showPromoteModal && (
        <Modal isOpen={showPromoteModal} onClose={() => setShowPromoteModal(false)} title="Promote User to Administrator">
          <div className="space-y-4">
            <p className="text-xs text-[hsl(var(--muted-foreground))]">
              Search for an existing verified student or faculty member and elevate their privileges.
            </p>

            <div className="space-y-2">
              <label className="text-xs font-medium text-[hsl(var(--muted-foreground))]">Target Role Tier</label>
              <select
                value={promotedRole}
                onChange={(e) => setPromotedRole(e.target.value)}
                className="w-full px-3 py-2.5 rounded-xl bg-[hsl(var(--muted))] border border-[hsl(var(--border)/0.5)] text-sm focus:outline-none focus:ring-2 focus:ring-[hsl(var(--ring)/0.5)]"
              >
                <option value="admin">Institution Admin (Campus level)</option>
                <option value="organization_admin">Organization Admin (Enterprise group)</option>
                <option value="superadmin">Super Admin (Global platform)</option>
              </select>
            </div>

            <div className="space-y-2">
              <label className="text-xs font-medium text-[hsl(var(--muted-foreground))]">Search User</label>
              <div className="relative">
                <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-[hsl(var(--muted-foreground))]" />
                <input
                  type="text"
                  placeholder="Type name, roll number, or email..."
                  value={promoteSearch}
                  onChange={(e) => handleSearchPromoteCandidates(e.target.value)}
                  className="w-full pl-9 pr-4 py-2.5 rounded-xl bg-[hsl(var(--muted))] border border-[hsl(var(--border)/0.5)] text-sm focus:outline-none focus:ring-2 focus:ring-[hsl(var(--ring)/0.5)]"
                />
              </div>
            </div>

            {/* Candidates Results */}
            <div className="max-h-60 overflow-y-auto space-y-2">
              {searchingUsers ? (
                <div className="p-4 text-center text-xs text-[hsl(var(--muted-foreground))] flex items-center justify-center gap-2">
                  <Loader2 className="w-3.5 h-3.5 animate-spin" /> Searching...
                </div>
              ) : userSearchResults.length === 0 ? (
                promoteSearch.length >= 2 && (
                  <div className="p-4 text-center text-xs text-[hsl(var(--muted-foreground))]">
                    No eligible candidates found.
                  </div>
                )
              ) : (
                userSearchResults.map(user => (
                  <div key={user.id} className="flex items-center justify-between p-3 rounded-xl bg-[hsl(var(--muted)/0.5)] hover:bg-[hsl(var(--muted))] transition-colors">
                    <div className="min-w-0">
                      <p className="text-xs font-bold truncate">{user.full_name}</p>
                      <p className="text-[11px] text-[hsl(var(--muted-foreground))] truncate">
                        {user.email || user.username || user.roll_no} · {user.role}
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={promotingUserId === user.id}
                      onClick={() => handlePromoteCandidate(user.id, user.full_name)}
                      className="px-3 py-1.5 rounded-lg gradient-primary text-white text-xs font-bold transition-all disabled:opacity-50 shrink-0"
                    >
                      {promotingUserId === user.id ? <Loader2 className="w-3 h-3 animate-spin" /> : 'Promote'}
                    </button>
                  </div>
                ))
              )}
            </div>

            <div className="flex justify-end pt-2">
              <button
                type="button"
                onClick={() => setShowPromoteModal(false)}
                className="px-4 py-2 rounded-xl bg-[hsl(var(--muted))] hover:bg-[hsl(var(--card))] border border-[hsl(var(--border)/0.5)] text-xs font-semibold"
              >
                Close
              </button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  )
}
