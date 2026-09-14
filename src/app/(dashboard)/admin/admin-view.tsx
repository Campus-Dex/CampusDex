'use client'

import { useState, useEffect } from 'react'
import { getDashboardStats, fetchAllUsers, updateUserRole, toggleUserVerified } from '@/actions/admin'
import { getUserRole } from '@/actions/auth'
import { fetchClubs } from '@/actions/clubs'
import { fetchEvents } from '@/actions/events'
import { deleteClubAdmin, updateClubNameAdmin, deleteEventAdmin, updateUserDesignation, adminChangeUserEmail, adminResetUserPassword, updateFacultyGrant, adminDeleteUser, adminUpdateStudentDetails } from '@/actions/admin'
import { fetchBatchNames } from '@/actions/batches'
import { getInitials, cn, formatISTDate } from '@/lib/utils'
import { Shield, Crown, Users, CalendarDays, Newspaper, Zap, Search, ChevronDown, Trash2, Loader2, Image as ImageIcon, BadgeCheck, Globe, Building2, Activity, ScrollText, UserPlus, Mail, GraduationCap, Settings, KeyRound, RefreshCw, Copy, Check, IdCard, Pencil, BookOpen, FileQuestion } from 'lucide-react'
import { toast } from 'sonner'
import Link from 'next/link'
import dynamic from 'next/dynamic'
import { AssignClubLeaderModal } from '@/components/admin/assign-club-leader-modal'
import { Modal } from '@/components/ui/modal'
// Code-split chart.js out of the admin route bundle — it only renders
// inside the Overview tab, so keep it off the initial JS payload.
const OverviewChart = dynamic(
  () => import('@/components/admin/overview-chart').then(m => m.OverviewChart),
  { ssr: false, loading: () => <div className="glass rounded-2xl h-[300px] animate-pulse" /> }
)
import { BannersTab } from '@/components/admin/banners-tab'
import { DashboardContainer } from '@/components/ui/dashboard-container'
import { StatCard } from '@/components/ui/stat-card'
import { UserRolesPanel } from '@/components/admin/user-roles-panel'
import { Pagination } from '@/components/ui/pagination'
import { EmptyState } from '@/components/ui/empty-state'
import { ListSkeleton, CardGridSkeleton } from '@/components/ui/skeleton'
import { isAdmin, isSuperAdmin, canManageAdmins, isStaff } from '@/lib/roles'
import { SuperAdminPanels } from '@/components/admin/superadmin-panels'
import { AdminInstitutionPanel } from '@/components/admin/institution-panel'
import { ActivityLogsTab } from '@/components/admin/activity-logs-tab'
import { CreateUserTab, generatePassword } from '@/components/admin/create-user-tab'
import { PasswordStrengthMeter } from '@/components/ui/password-strength'
import { evaluatePasswordStrength } from '@/lib/password-validator'
import { BatchesTab } from '@/components/admin/batches-tab'
import { TimetableTab } from '@/components/admin/timetable-tab'
import { AcademicsTab } from '@/components/admin/academics-tab'

const adminTabs = [
  { value: 'overview', label: 'Overview', icon: Shield },
  { value: 'institution', label: 'Institution', icon: Building2 },
  { value: 'users', label: 'Users', icon: Users },
  { value: 'create-user', label: 'Create User', icon: UserPlus },
  { value: 'clubs', label: 'Clubs', icon: Users },
  { value: 'events', label: 'Events', icon: CalendarDays },
  { value: 'banners', label: 'Banners', icon: ImageIcon },
  { value: 'batches', label: 'Batches', icon: GraduationCap },
  { value: 'timetable', label: 'Timetable', icon: CalendarDays },
  { value: 'syllabus', label: 'Syllabus', icon: BookOpen },
  { value: 'pyqs', label: "PYQ's", icon: FileQuestion },
  { value: 'logs', label: 'Logs', icon: ScrollText },
]

const USER_FILTERS = [
  { value: '', label: 'All' },
  { value: 'students', label: 'Students' },
  { value: 'faculty', label: 'Faculty' },
  { value: 'club_leaders', label: 'Club Leaders' },
  { value: 'admins', label: 'Admins' },
  { value: 'librarians', label: 'Librarians' },
  { value: 'unverified', label: 'Unverified' },
]

// Extra tabs shown ONLY to superadmins — platform-level (multi-tenant) controls.
// Regular admins never see these; the underlying RPCs are DB-guarded too.
const superAdminTabs = [
  { value: 'organizations', label: 'Organizations', icon: Globe },
  { value: 'institutions', label: 'Institutions', icon: Building2 },
  { value: 'platform', label: 'Platform', icon: Activity },
]
const SUPER_TABS = superAdminTabs.map(t => t.value)


// Opens the user's public profile. Unconfirmed accounts have no profile page
// (it 404s by design), so those rows stay unclickable rather than dead-linking.
function AdminUserIdentity({ user }: { user: any }) {
  const body = (
    <>
      <div className="w-10 h-10 rounded-full gradient-primary flex items-center justify-center text-white text-sm font-semibold shrink-0">
        {user.avatar_url ? <img src={user.avatar_url} alt="" className="w-full h-full rounded-full object-cover" /> : getInitials(user.full_name)}
      </div>
      <div className="flex-1 min-w-0">
        <p className="text-sm font-medium truncate">{user.full_name}</p>
        <p className="text-xs text-[hsl(var(--muted-foreground))] truncate">
          {user.username ? `@${user.username} · ` : ''}
          {user.roll_no ? `Roll No: ${user.roll_no} · ` : ''}
          {user.department || 'No dept'}
        </p>
      </div>
    </>
  )

  if (!user.email_confirmed) {
    return <div className="flex items-center gap-4 flex-1 min-w-0" title="Unverified — no profile page until the email is confirmed">{body}</div>
  }

  return (
    <Link
      href={`/profile/${user.username || user.roll_no || user.id}`}
      className="flex items-center gap-4 flex-1 min-w-0 rounded-xl hover:opacity-80 transition-opacity"
    >
      {body}
    </Link>
  )
}

interface AdminPageProps {
  onSwitchToSuperAdmin?: () => void
}

export default function AdminPage({ onSwitchToSuperAdmin }: AdminPageProps = {}) {
  const [activeTab, setActiveTab] = useState('overview')
  const [stats, setStats] = useState({ totalUsers: 0, totalClubs: 0, totalEvents: 0, totalPosts: 0, activeDay: 0, activeWeek: 0, activeMonth: 0 })
  const [users, setUsers] = useState<any[]>([])
  const [usersTotal, setUsersTotal] = useState(0)
  const [usersPage, setUsersPage] = useState(1)
  const USERS_PER_PAGE = 50
  const [clubs, setClubs] = useState<any[]>([])
  const [events, setEvents] = useState<any[]>([])
  const [search, setSearch] = useState('')
  // Only what the Search button (or Enter) has committed. Typing alone must not
  // hit the server, so every fetch reads `query`, never `search`.
  const [query, setQuery] = useState('')
  const [roleFilter, setRoleFilter] = useState('')
  const [loading, setLoading] = useState(true)
  const [isSearching, setIsSearching] = useState(false)
  const [assigningClubLeaderToUserId, setAssigningClubLeaderToUserId] = useState<string | null>(null)
  const [emailTarget, setEmailTarget] = useState<any | null>(null)
  const [emailValue, setEmailValue] = useState('')
  const [savingEmail, setSavingEmail] = useState(false)
  const [pwTarget, setPwTarget] = useState<any | null>(null)
  const [pwValue, setPwValue] = useState('')
  const [savingPw, setSavingPw] = useState(false)
  // Set once the reset lands, so the admin can copy the credentials out.
  const [pwDone, setPwDone] = useState<{ email: string; password: string } | null>(null)
  const [pwCopied, setPwCopied] = useState(false)
  const [detailsTarget, setDetailsTarget] = useState<any | null>(null)
  const [rollValue, setRollValue] = useState('')
  const [batchValue, setBatchValue] = useState('')
  const [batchOptions, setBatchOptions] = useState<string[]>([])
  const [savingDetails, setSavingDetails] = useState(false)
  const [deleteTarget, setDeleteTarget] = useState<any | null>(null)
  const [deleteConfirm, setDeleteConfirm] = useState('')
  const [deleting, setDeleting] = useState(false)
  const [editingClub, setEditingClub] = useState<any | null>(null)
  const [editingClubName, setEditingClubName] = useState('')
  const [savingClubName, setSavingClubName] = useState(false)
  const [callerRole, setCallerRole] = useState<string | null>(null)
  const [openRolesUserId, setOpenRolesUserId] = useState<string | null>(null)

  // Superadmin-only tabs (each manages its own data/loading).
  const isSuper = isSuperAdmin(callerRole)
  const tabs = isSuper ? [...adminTabs, ...superAdminTabs] : adminTabs
  const isSuperTab = SUPER_TABS.includes(activeTab)
  // Tabs whose components self-fetch (skip the page-level loading/skeleton).
  const isPanelTab = isSuperTab || activeTab === 'institution' || activeTab === 'logs' || activeTab === 'create-user' || activeTab === 'batches' || activeTab === 'timetable' || activeTab === 'syllabus' || activeTab === 'pyqs'

  useEffect(() => {
    if (SUPER_TABS.includes(activeTab) || activeTab === 'institution' || activeTab === 'logs' || activeTab === 'create-user' || activeTab === 'batches' || activeTab === 'timetable' || activeTab === 'syllabus' || activeTab === 'pyqs') { setLoading(false); return }
    async function load() {
      setLoading(true)
      if (activeTab === 'overview') {
        const s = await getDashboardStats()
        setStats(s)
      } else if (activeTab === 'users') {
        const r = await fetchAllUsers(query || undefined, usersPage, roleFilter || undefined)
        setUsers(r.users || [])
        setUsersTotal(r.total || 0)
      } else if (activeTab === 'clubs') {
        const r = await fetchClubs()
        setClubs(r.clubs || [])
      } else if (activeTab === 'events') {
        const r = await fetchEvents()
        setEvents(r.events || [])
      }
      setLoading(false)
    }
    load()
  }, [activeTab])

  // A new search or role filter always starts from the first page
  useEffect(() => { setUsersPage(1) }, [query, roleFilter])

  async function runUserSearch() {
    setIsSearching(true)
    const r = await fetchAllUsers(query || undefined, usersPage, roleFilter || undefined)
    setUsers(r.users || [])
    setUsersTotal(r.total || 0)
    setIsSearching(false)
  }

  // Refetch on a submitted search, a page change or a filter change - never on
  // typing, so no debounce is needed here any more.
  useEffect(() => {
    if (activeTab !== 'users') return
    runUserSearch()
  }, [query, usersPage, roleFilter])

  // Fetch the caller's role once on mount
  useEffect(() => {
    getUserRole().then(role => setCallerRole(role))
  }, [])

  async function handleRoleChange(userId: string, role: string) {
    const targetUser = users.find(u => u.id === userId)
    if (role === 'club_leader') {
      if (isSuperAdmin(targetUser?.role)) {
        toast.error('Cannot modify a Super Admin')
        return
      }
      if (isAdmin(targetUser?.role) && !canManageAdmins(callerRole)) {
        toast.error('Only a Super Admin can modify administrator roles')
        return
      }
      setAssigningClubLeaderToUserId(userId)
      return
    }

    const result = await updateUserRole(userId, role)
    if (result.error) toast.error(result.error)
    else {
      setUsers(prev => prev.map(u => u.id === userId ? { ...u, role } : u))
      toast.success('Role updated')
    }
  }

  async function handleDesignationChange(userId: string, designation: string) {
    const result = await updateUserDesignation(userId, designation)
    if (result.error) toast.error(result.error)
    else {
      setUsers(prev => prev.map(u => u.id === userId ? { ...u, designation } : u))
      toast.success('Designation updated')
    }
  }

  async function handleGrantToggle(
    userId: string,
    grant: 'can_create_events' | 'can_create_banners',
    enabled: boolean
  ) {
    // Optimistic: the checkbox flips immediately and rolls back if the DB says no.
    setUsers(prev => prev.map(u => u.id === userId ? { ...u, [grant]: enabled } : u))
    const result = await updateFacultyGrant(userId, grant, enabled)
    if (result.error) {
      setUsers(prev => prev.map(u => u.id === userId ? { ...u, [grant]: !enabled } : u))
      toast.error(result.error)
    } else {
      toast.success(
        `${grant === 'can_create_events' ? 'Event' : 'Banner'} creation ${enabled ? 'enabled' : 'disabled'}`
      )
    }
  }

  async function handleToggleVerified(userId: string, currentStatus: boolean) {
    const newStatus = !currentStatus
    const result = await toggleUserVerified(userId, newStatus)
    if (result.error) toast.error(result.error)
    else {
      setUsers(prev => prev.map(u => u.id === userId ? { ...u, is_verified: newStatus, verification_type: newStatus ? 'student' : null } : u))
      toast.success(newStatus ? 'User verified' : 'User unverified')
    }
  }

  async function handleVerificationTypeChange(userId: string, type: string) {
    const result = await toggleUserVerified(userId, true, type)
    if (result.error) toast.error(result.error)
    else {
      setUsers(prev => prev.map(u => u.id === userId ? { ...u, verification_type: type } : u))
      toast.success('Verification type updated')
    }
  }

  async function handleEmailSave(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (!emailTarget) return
    setSavingEmail(true)
    const result = await adminChangeUserEmail(emailTarget.id, emailValue)
    setSavingEmail(false)
    if (result.error) toast.error(result.error)
    else {
      setUsers(prev => prev.map(u => u.id === emailTarget.id ? { ...u, email: result.email } : u))
      toast.success('Email changed. The user can sign in with it immediately.')
      setEmailTarget(null)
    }
  }

  function openDetails(user: any) {
    setDetailsTarget(user)
    setRollValue(user.roll_no || '')
    setBatchValue(user.batch || '')
    // Fetched on open rather than on mount: most admin visits never touch this.
    if (batchOptions.length === 0) fetchBatchNames().then(setBatchOptions)
  }

  async function handleDetailsSave(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (!detailsTarget) return
    setSavingDetails(true)
    const result = await adminUpdateStudentDetails(detailsTarget.id, { roll_no: rollValue, batch: batchValue })
    setSavingDetails(false)
    if (result.error) toast.error(result.error)
    else {
      setUsers(prev => prev.map(u => u.id === detailsTarget.id
        ? { ...u, roll_no: result.roll_no ?? u.roll_no, batch: result.batch ?? u.batch }
        : u))
      toast.success('Student details updated')
      setDetailsTarget(null)
    }
  }

  function openPasswordReset(user: any) {
    setPwTarget(user)
    setPwValue(generatePassword())
    setPwDone(null)
    setPwCopied(false)
  }

  async function handlePasswordSave(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (!pwTarget) return
    setSavingPw(true)
    const result = await adminResetUserPassword(pwTarget.id, pwValue)
    setSavingPw(false)
    if (result.error) toast.error(result.error)
    else {
      setPwDone({ email: result.email || pwTarget.email || '', password: pwValue })
      toast.success('Password reset. Share the credentials below.')
    }
  }

  async function handleDeleteUser(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (!deleteTarget) return
    setDeleting(true)
    const result = await adminDeleteUser(deleteTarget.id)
    setDeleting(false)
    if (result.error) toast.error(result.error)
    else {
      setUsers(prev => prev.filter(u => u.id !== deleteTarget.id))
      setUsersTotal(t => Math.max(0, t - 1))
      toast.success('Account deleted permanently')
      setDeleteTarget(null)
    }
  }

  async function handleDeleteClub(clubId: string) {
    const result = await deleteClubAdmin(clubId)
    if (result.error) toast.error(result.error)
    else {
      setClubs(prev => prev.filter(c => c.id !== clubId))
      toast.success('Club deleted')
    }
  }

  function openEditClub(club: any) {
    setEditingClub(club)
    setEditingClubName(club.name || '')
  }

  async function handleEditClubSave(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (!editingClub) return
    const trimmed = editingClubName.trim()
    if (!trimmed) {
      toast.error('Club name cannot be empty')
      return
    }
    setSavingClubName(true)
    const result = await updateClubNameAdmin(editingClub.id, trimmed)
    setSavingClubName(false)
    if (result.error) {
      toast.error(result.error)
    } else {
      setClubs(prev => prev.map(c => c.id === editingClub.id ? { ...c, name: trimmed } : c))
      toast.success('Club name updated')
      setEditingClub(null)
    }
  }

  async function handleDeleteEvent(eventId: string) {
    const result = await deleteEventAdmin(eventId)
    if (result.error) toast.error(result.error)
    else {
      setEvents(prev => prev.filter(e => e.id !== eventId))
      toast.success('Event deleted')
    }
  }

  return (
    <DashboardContainer
      title={isSuper ? 'Super Admin Dashboard' : 'Admin Dashboard'}
      subtitle={isSuper ? 'Manage the platform, organizations and institutions' : 'Manage your campus platform'}
      className="pb-28 md:pb-8"
    >
      {onSwitchToSuperAdmin && (
        <div className="mb-4 p-3 rounded-2xl bg-amber-500/10 border border-amber-500/30 flex items-center justify-between text-xs text-amber-300 animate-fade-in">
          <div className="flex items-center gap-2">
            <Crown className="w-4 h-4 text-amber-400 shrink-0" />
            <span>You are currently viewing the local <strong>Campus Administrator View</strong>.</span>
          </div>
          <button
            onClick={onSwitchToSuperAdmin}
            className="px-3 py-1.5 rounded-xl bg-amber-400 text-black font-bold hover:bg-amber-300 transition-colors flex items-center gap-1.5 shadow-sm"
          >
            Return to Super Admin Control Center &rarr;
          </button>
        </div>
      )}

      {/* Tabs */}
      <div className="flex gap-2 overflow-x-auto animate-fade-in">
        {tabs.map(tab => (
          <button
            key={tab.value}
            onClick={() => setActiveTab(tab.value)}
            className={cn(
              'px-4 py-2 rounded-xl text-xs font-medium transition-all flex items-center gap-2 whitespace-nowrap',
              activeTab === tab.value
                ? 'gradient-primary text-white shadow-md shadow-[hsl(221_83%_53%/0.2)]'
                : 'bg-[hsl(var(--muted))] text-[hsl(var(--muted-foreground))] hover:text-[hsl(var(--foreground))]'
            )}
          >
            <tab.icon className="w-4 h-4" />
            {tab.label}
          </button>
        ))}
      </div>

      {/* Institution overview (all admins) — dept/year/batch user breakdown */}
      {activeTab === 'institution' && <AdminInstitutionPanel />}

      {/* Activity logs (self-managing panel) */}
      {activeTab === 'logs' && <ActivityLogsTab />}

      {/* Manual account creation — bypasses the emailed signup OTP */}
      {activeTab === 'create-user' && <CreateUserTab />}

      {/* Batch list, promotion, and per-student batch overrides */}
      {activeTab === 'batches' && <BatchesTab />}

      {/* Classes, their timetable image, and who is in each one */}
      {activeTab === 'timetable' && <TimetableTab />}

      {/* Syllabus / PYQ uploads for students */}
      {activeTab === 'syllabus' && <AcademicsTab kind="syllabus" />}
      {activeTab === 'pyqs' && <AcademicsTab kind="pyq" />}

      {/* Superadmin-only platform panels (organizations / institutions / analytics) */}
      {isSuper && isSuperTab && <SuperAdminPanels tab={activeTab} />}

      {isPanelTab ? null : loading ? (
        activeTab === 'overview' ? <CardGridSkeleton /> : <ListSkeleton />
      ) : (
        <>
          {/* Overview */}
          {activeTab === 'overview' && (
            <>
              <div className="grid grid-cols-2 md:grid-cols-5 gap-4 animate-fade-in">
                {[
                  { label: 'Total Users', value: stats.totalUsers, icon: Users, color: 'text-blue-400', onClick: () => setActiveTab('users') },
                  { label: 'Active Users', value: stats.activeWeek, icon: Activity, color: 'text-emerald-400', subtitle: `${stats.activeDay} today · ${stats.activeMonth} this month`, href: '/admin/active-users' },
                  { label: 'Active Clubs', value: stats.totalClubs, icon: Users, color: 'text-sky-400', onClick: () => setActiveTab('clubs') },
                  { label: 'Total Events', value: stats.totalEvents, icon: CalendarDays, color: 'text-cyan-400', onClick: () => setActiveTab('events') },
                  { label: 'Total Posts', value: stats.totalPosts, icon: Newspaper, color: 'text-amber-400', href: '/feed' },
                ].map((stat, i) => (
                  <StatCard
                    key={stat.label}
                    title={stat.label}
                    value={stat.value}
                    icon={stat.icon}
                    colorClass={stat.color}
                    subtitle={stat.subtitle}
                    href={stat.href}
                    onClick={stat.onClick}
                    delay={(i + 1) * 0.05}
                  />
                ))}
              </div>
              
              <div className="glass rounded-2xl p-6 mt-6 animate-fade-in stagger-5" style={{ opacity: 0 }}>
                <h3 className="text-lg font-semibold mb-6">Platform Engagement Growth</h3>
                <OverviewChart />
              </div>
            </>
          )}

          {/* Users Management */}
          {activeTab === 'users' && (
            <div className="space-y-4 animate-fade-in">
              <form
                onSubmit={e => {
                  e.preventDefault()
                  if (search === query) runUserSearch()
                  else setQuery(search)
                }}
                className="flex items-center gap-2"
              >
                <div className="relative flex-1 min-w-0">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[hsl(var(--muted-foreground))]" />
                  <input
                    value={search}
                    onChange={e => setSearch(e.target.value)}
                    placeholder="Search users by name, roll no, department, email..."
                    className="w-full pl-10 pr-10 py-2.5 rounded-xl bg-[hsl(var(--muted))] border border-transparent text-sm focus:outline-none focus:ring-2 focus:ring-[hsl(var(--ring)/0.5)] transition-all"
                  />
                  {isSearching && (
                    <Loader2 className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-blue-500 animate-spin" />
                  )}
                </div>
                <button
                  type="submit"
                  disabled={isSearching}
                  className="shrink-0 px-4 sm:px-5 py-2.5 rounded-xl gradient-primary text-white text-sm font-semibold shadow-sm disabled:opacity-50 disabled:cursor-not-allowed transition-all flex items-center gap-2"
                >
                  <Search className="w-4 h-4" />
                  <span className="hidden sm:inline">Search</span>
                </button>
              </form>

              <div className="flex items-center gap-2 overflow-x-auto scrollbar-thin pb-0.5">
                {USER_FILTERS.map(f => (
                  <button
                    key={f.value}
                    onClick={() => setRoleFilter(f.value)}
                    className={cn(
                      'px-3.5 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap border transition-all',
                      roleFilter === f.value
                        ? 'gradient-primary text-white border-transparent shadow-sm'
                        : 'bg-[hsl(var(--card))] text-[hsl(var(--muted-foreground))] border-[hsl(var(--border))] hover:bg-[hsl(var(--muted))]'
                    )}
                  >
                    {f.label}
                  </button>
                ))}
              </div>

              <div className="glass rounded-2xl overflow-hidden">
                {users.map(user => (
                  <div key={user.id} className="px-5 py-3 border-b border-[hsl(var(--border)/0.3)] last:border-0 hover:bg-[hsl(var(--muted)/0.3)] transition-colors">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                      <AdminUserIdentity user={user} />
                      <div className="flex flex-wrap sm:flex-nowrap items-center justify-start sm:justify-end gap-2 shrink-0">
                        {user.role !== 'admin' && user.role !== 'faculty' ? (
                          <span className="text-xs text-blue-400 font-medium whitespace-nowrap min-w-[48px] text-right">{user.xp_points} XP</span>
                        ) : (
                          <span className="text-xs text-[hsl(var(--muted-foreground))] font-medium whitespace-nowrap min-w-[48px] text-right hidden sm:inline">Staff</span>
                        )}
                        <button
                          onClick={() => { setEmailTarget(user); setEmailValue(user.email || '') }}
                          className="p-1.5 rounded-lg text-[hsl(var(--muted-foreground))] hover:bg-[hsl(var(--muted))] transition-colors shrink-0"
                          title={`Change email (${user.email || 'none'})`}
                        >
                          <Mail className="w-5 h-5" />
                        </button>
                        <button
                          onClick={() => openPasswordReset(user)}
                          className="p-1.5 rounded-lg text-[hsl(var(--muted-foreground))] hover:bg-[hsl(var(--muted))] transition-colors shrink-0"
                          title="Reset password"
                        >
                          <KeyRound className="w-5 h-5" />
                        </button>
                        {!isStaff(user.role) && (
                          <button
                            onClick={() => openDetails(user)}
                            className="p-1.5 rounded-lg text-[hsl(var(--muted-foreground))] hover:bg-[hsl(var(--muted))] transition-colors shrink-0"
                            title={`Change details (Roll ${user.roll_no || 'none'} · Batch ${user.batch || 'none'})`}
                          >
                            <IdCard className="w-5 h-5" />
                          </button>
                        )}
                        <button
                          onClick={() => handleToggleVerified(user.id, !!user.is_verified)}
                          className={cn("p-1.5 rounded-lg transition-colors shrink-0", user.is_verified ? "text-blue-500 hover:bg-blue-500/10" : "text-[hsl(var(--muted-foreground))] hover:bg-[hsl(var(--muted))]")}
                          title={user.is_verified ? "Remove verification" : "Verify user"}
                        >
                          <BadgeCheck className="w-5 h-5" />
                        </button>
                        {user.is_verified && (
                          <select
                            value={user.verification_type || 'student'}
                            onChange={e => handleVerificationTypeChange(user.id, e.target.value)}
                            className="px-2 py-1.5 rounded-lg bg-[hsl(var(--muted))] text-xs border border-[hsl(var(--border))] focus:outline-none cursor-pointer text-blue-500 font-medium shrink-0"
                          >
                            <option value="student">Student</option>
                            <option value="faculty">Faculty</option>
                            <option value="institution">Institution</option>
                            <option value="organization">Club / Organization</option>
                          </select>
                        )}
                        {user.role === 'faculty' && (
                          <>
                          <div className="flex items-center gap-3 px-2.5 py-1.5 rounded-lg bg-[hsl(var(--muted))] border border-[hsl(var(--border))] shrink-0">
                            <label className="flex items-center gap-1.5 text-xs font-medium cursor-pointer select-none" title="Allow this faculty member to create events">
                              <input
                                type="checkbox"
                                checked={!!user.can_create_events}
                                onChange={e => handleGrantToggle(user.id, 'can_create_events', e.target.checked)}
                                className="w-3.5 h-3.5 rounded cursor-pointer accent-blue-500"
                              />
                              <CalendarDays className="w-3.5 h-3.5 text-blue-500" />
                              <span className="hidden sm:inline">Events</span>
                            </label>
                            <label className="flex items-center gap-1.5 text-xs font-medium cursor-pointer select-none" title="Allow this faculty member to create feed banners">
                              <input
                                type="checkbox"
                                checked={!!user.can_create_banners}
                                onChange={e => handleGrantToggle(user.id, 'can_create_banners', e.target.checked)}
                                className="w-3.5 h-3.5 rounded cursor-pointer accent-purple-500"
                              />
                              <ImageIcon className="w-3.5 h-3.5 text-purple-500" />
                              <span className="hidden sm:inline">Banners</span>
                            </label>
                          </div>
                          <select
                            value={user.designation || 'faculty_coordinator'}
                            onChange={e => handleDesignationChange(user.id, e.target.value)}
                            className="px-2 py-1.5 rounded-lg bg-[hsl(var(--muted))] text-xs border border-[hsl(var(--border))] focus:outline-none cursor-pointer text-emerald-500 font-medium shrink-0"
                          >
                            <option value="faculty_coordinator">Faculty Coordinator</option>
                            <option value="club_mentor">Club Mentor</option>
                            <option value="hod">HOD</option>
                            <option value="principal">Principal</option>
                            <option value="director">Director</option>
                          </select>
                          </>
                        )}
                        <select
                          value={user.role}
                          onChange={e => handleRoleChange(user.id, e.target.value)}
                          className="px-2 py-1.5 rounded-lg bg-[hsl(var(--muted))] text-xs border border-[hsl(var(--border))] focus:outline-none cursor-pointer min-w-[92px] shrink-0 font-medium"
                        >
                          <option value="user">User</option>
                          <option value="student">Student</option>
                          {/* <option value="alumni">Alumni</option> */}
                          <option value="faculty">Faculty</option>
                          <option value="librarian">Librarian</option>
                          {!isAdmin(user.role) && <option value="club_leader">Club Leader</option>}
                          {canManageAdmins(callerRole) && <option value="admin">Admin</option>}
                        </select>
                        {!isSuperAdmin(user.role) && (!isAdmin(user.role) || canManageAdmins(callerRole)) && (
                          <button
                            onClick={() => { setDeleteTarget(user); setDeleteConfirm('') }}
                            className="p-1.5 rounded-lg text-[hsl(var(--muted-foreground))] hover:bg-red-500/10 hover:text-red-400 transition-colors shrink-0"
                            title="Delete this account permanently"
                          >
                            <Trash2 className="w-5 h-5" />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => setOpenRolesUserId(openRolesUserId === user.id ? null : user.id)}
                          className={cn(
                            "px-2.5 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors shrink-0",
                            openRolesUserId === user.id
                              ? "bg-blue-500/15 text-blue-500 font-bold"
                              : "text-[hsl(var(--muted-foreground))] hover:text-[hsl(var(--foreground))] hover:bg-[hsl(var(--muted))]"
                          )}
                        >
                          Roles &amp; scope
                        </button>
                      </div>
                    </div>
                    {/* Scoped personas (HOD of a department, TPO, warden...).
                        The dropdown above still drives profiles.role, which is
                        what the rest of the app reads; this grants the extras. */}
                    {openRolesUserId === user.id && (
                      <UserRolesPanel userId={user.id} onClose={() => setOpenRolesUserId(null)} />
                    )}
                  </div>
                ))}
              </div>

              <Pagination
                page={usersPage}
                total={usersTotal}
                perPage={USERS_PER_PAGE}
                onChange={setUsersPage}
              />
            </div>
          )}

          {/* Clubs Management */}
          {activeTab === 'clubs' && (
            <div className="glass rounded-2xl overflow-hidden animate-fade-in">
              {clubs.map((club: any) => (
                <div key={club.id} className="flex items-center justify-between gap-4 px-5 py-3 border-b border-[hsl(var(--border)/0.3)] last:border-0 hover:bg-[hsl(var(--muted)/0.3)] transition-colors">
                  <div className="flex items-center gap-4 flex-1 min-w-0">
                    <div className="w-10 h-10 rounded-xl gradient-primary flex items-center justify-center text-white font-bold shrink-0">
                      {club.name.charAt(0)}
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-medium truncate">{club.name}</p>
                      <p className="text-xs text-[hsl(var(--muted-foreground))] truncate">{club.member_count} members · {club.category}</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      onClick={() => openEditClub(club)}
                      className="p-2 shrink-0 rounded-lg hover:bg-blue-500/10 text-[hsl(var(--muted-foreground))] hover:text-blue-500 transition-colors"
                      title="Edit club name"
                    >
                      <Pencil className="w-4 h-4" />
                    </button>
                    <button
                      onClick={() => handleDeleteClub(club.id)}
                      className="p-2 shrink-0 rounded-lg hover:bg-red-500/10 text-[hsl(var(--muted-foreground))] hover:text-red-400 transition-colors"
                      title="Delete club"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
              {clubs.length === 0 && (
                <EmptyState 
                  icon={Users} 
                  title="No clubs found" 
                  description="There are currently no clubs registered on the platform." 
                />
              )}
            </div>
          )}

          {/* Events Management */}
          {activeTab === 'events' && (
            <div className="glass rounded-2xl overflow-hidden animate-fade-in">
              {events.map((event: any) => (
                <div key={event.id} className="flex items-center justify-between gap-4 px-5 py-3 border-b border-[hsl(var(--border)/0.3)] last:border-0 hover:bg-[hsl(var(--muted)/0.3)] transition-colors">
                  <Link href={`/events/${event.id}`} className="flex items-center gap-4 flex-1 min-w-0 hover:opacity-80 transition-opacity">
                    <div className="w-10 h-10 rounded-xl gradient-accent flex items-center justify-center text-white shrink-0">
                      <CalendarDays className="w-5 h-5" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-medium truncate">{event.title}</p>
                      <p className="text-xs text-[hsl(var(--muted-foreground))] truncate">{formatISTDate(event.start_date, { month: 'short', day: 'numeric', year: 'numeric' })} · {event.registered_count} registered</p>
                    </div>
                  </Link>
                  <div className="flex items-center gap-2 shrink-0">
                    <Link
                      href={`/events/${event.id}/manage`}
                      className="px-3 py-1.5 rounded-lg bg-blue-500/10 hover:bg-blue-500/20 text-blue-500 text-xs font-semibold transition-colors flex items-center gap-1.5"
                    >
                      <Settings className="w-3.5 h-3.5" />
                      Manage
                    </Link>
                    <button
                      onClick={() => handleDeleteEvent(event.id)}
                      className="p-2 shrink-0 rounded-lg hover:bg-red-500/10 text-[hsl(var(--muted-foreground))] hover:text-red-400 transition-colors"
                      title="Delete event"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
              {events.length === 0 && (
                <EmptyState 
                  icon={CalendarDays} 
                  title="No events found" 
                  description="There are currently no events scheduled on the platform." 
                />
              )}
            </div>
          )}

          {/* Banners Management */}
          {activeTab === 'banners' && (
            <div className="animate-fade-in">
              <BannersTab />
            </div>
          )}
        </>
      )}

      <Modal
        isOpen={!!deleteTarget}
        onClose={() => setDeleteTarget(null)}
        title={`Delete Account — ${deleteTarget?.full_name || ''}`}
      >
        <form onSubmit={handleDeleteUser} className="space-y-4">
          <p className="text-sm text-[hsl(var(--muted-foreground))]">
            This permanently removes <span className="font-semibold text-[hsl(var(--foreground))]">{deleteTarget?.email || deleteTarget?.full_name}</span> and
            everything attached to the account — posts, certificates, registrations, XP. It cannot be undone.
          </p>
          <label className="block text-xs font-semibold">
            Type <span className="font-mono text-red-400">{deleteTarget?.email || deleteTarget?.username}</span> to confirm
            <input
              value={deleteConfirm}
              onChange={e => setDeleteConfirm(e.target.value)}
              autoComplete="off"
              className="mt-1.5 w-full px-3 py-2 rounded-xl bg-[hsl(var(--muted))] border border-transparent focus:border-[hsl(var(--ring)/0.5)] focus:ring-2 focus:ring-[hsl(var(--ring)/0.5)] outline-none transition-all text-sm font-medium"
            />
          </label>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setDeleteTarget(null)}
              className="px-4 py-2 rounded-xl bg-[hsl(var(--muted))] text-sm font-semibold hover:bg-[hsl(var(--muted)/0.7)] transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={deleting || deleteConfirm !== (deleteTarget?.email || deleteTarget?.username || '')}
              className="px-4 py-2 rounded-xl bg-red-600 hover:bg-red-500 disabled:opacity-50 disabled:cursor-not-allowed text-white text-sm font-semibold transition-colors flex items-center gap-2"
            >
              {deleting && <Loader2 className="w-4 h-4 animate-spin" />}
              Delete Permanently
            </button>
          </div>
        </form>
      </Modal>

      <Modal
        isOpen={!!detailsTarget}
        onClose={() => setDetailsTarget(null)}
        title={`Change Details — ${detailsTarget?.full_name || ''}`}
      >
        <form onSubmit={handleDetailsSave} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold mb-1.5">
              Roll Number
              <span className="ml-2 font-normal text-[hsl(var(--muted-foreground))]">
                current: {detailsTarget?.roll_no || 'none'}
              </span>
            </label>
            <input
              value={rollValue}
              onChange={e => setRollValue(e.target.value)}
              autoComplete="off"
              placeholder="e.g. GE/2026/1234"
              className="w-full px-3 py-2 rounded-xl bg-[hsl(var(--muted))] border border-transparent focus:border-[hsl(var(--ring)/0.5)] focus:ring-2 focus:ring-[hsl(var(--ring)/0.5)] outline-none transition-all text-sm font-medium"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold mb-1.5">
              Batch / Graduation Year
              <span className="ml-2 font-normal text-[hsl(var(--muted-foreground))]">
                current: {detailsTarget?.batch || 'none'}
              </span>
            </label>
            <select
              value={batchValue}
              onChange={e => setBatchValue(e.target.value)}
              className="w-full px-3 py-2 rounded-xl bg-[hsl(var(--muted))] border border-transparent focus:border-[hsl(var(--ring)/0.5)] focus:ring-2 focus:ring-[hsl(var(--ring)/0.5)] outline-none transition-all text-sm font-medium cursor-pointer"
            >
              <option value="">Select a batch</option>
              {batchValue && !batchOptions.includes(batchValue) && (
                <option value={batchValue}>{batchValue}</option>
              )}
              {batchOptions.map(b => <option key={b} value={b}>{b}</option>)}
            </select>
          </div>

          <p className="text-xs text-amber-500">
            Students can set each of these only once, then they lock. Changing them here
            overrides that lock and does not give the student another self-serve edit.
          </p>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setDetailsTarget(null)}
              className="px-4 py-2 rounded-xl bg-[hsl(var(--muted))] text-sm font-semibold hover:bg-[hsl(var(--muted)/0.7)] transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={savingDetails}
              className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 disabled:opacity-50 disabled:cursor-not-allowed text-white text-sm font-semibold transition-colors flex items-center gap-2"
            >
              {savingDetails && <Loader2 className="w-4 h-4 animate-spin" />}
              Save Changes
            </button>
          </div>
        </form>
      </Modal>

      <Modal
        isOpen={!!emailTarget}
        onClose={() => setEmailTarget(null)}
        title={`Change Email — ${emailTarget?.full_name || ''}`}
      >
        <form onSubmit={handleEmailSave} className="space-y-4">
          <p className="text-xs text-[hsl(var(--muted-foreground))]">
            Current: <span className="font-semibold">{emailTarget?.email || 'none'}</span>
          </p>
          <input
            type="email"
            required
            value={emailValue}
            onChange={e => setEmailValue(e.target.value)}
            placeholder="new@example.com"
            className="w-full px-3 py-2 rounded-xl bg-[hsl(var(--muted))] border border-transparent focus:border-[hsl(var(--ring)/0.5)] focus:ring-2 focus:ring-[hsl(var(--ring)/0.5)] outline-none transition-all text-sm font-medium"
          />
          <p className="text-xs text-amber-500">
            No confirmation email is sent. The new address is marked verified and the user must use it to sign in from now on.
          </p>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setEmailTarget(null)}
              className="px-4 py-2 rounded-xl bg-[hsl(var(--muted))] text-sm font-semibold hover:bg-[hsl(var(--muted)/0.7)] transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={savingEmail}
              className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 disabled:opacity-50 disabled:cursor-not-allowed text-white text-sm font-semibold transition-colors flex items-center gap-2"
            >
              {savingEmail && <Loader2 className="w-4 h-4 animate-spin" />}
              Change Email
            </button>
          </div>
        </form>
      </Modal>

      <Modal
        isOpen={!!pwTarget}
        onClose={() => setPwTarget(null)}
        title={`Reset Password — ${pwTarget?.full_name || ''}`}
      >
        {pwDone ? (
          <div className="space-y-4">
            <div className="rounded-xl bg-[hsl(var(--muted))] p-3 space-y-1">
              <p className="text-sm break-all font-mono">
                <span className="text-[hsl(var(--muted-foreground))] font-sans">Email:</span> {pwDone.email}
              </p>
              <p className="text-sm break-all font-mono">
                <span className="text-[hsl(var(--muted-foreground))] font-sans">Password:</span> {pwDone.password}
              </p>
            </div>
            <p className="text-xs text-amber-500">
              This is the only time the password is shown. Hand it over now.
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={async () => {
                  await navigator.clipboard.writeText(`Email: ${pwDone.email}
Password: ${pwDone.password}`)
                  setPwCopied(true)
                  toast.success('Credentials copied')
                }}
                className="px-4 py-2 rounded-xl bg-[hsl(var(--muted))] text-sm font-semibold hover:bg-[hsl(var(--muted)/0.7)] transition-colors flex items-center gap-2"
              >
                {pwCopied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                Copy
              </button>
              <button
                type="button"
                onClick={() => setPwTarget(null)}
                className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-sm font-semibold transition-colors"
              >
                Done
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={handlePasswordSave} className="space-y-4">
            <p className="text-xs text-[hsl(var(--muted-foreground))]">
              Signs in as <span className="font-semibold">{pwTarget?.email || 'no email'}</span>
            </p>
            <div className="flex gap-2">
              <input
                type="text"
                required
                value={pwValue}
                onChange={e => setPwValue(e.target.value)}
                placeholder="Type one or generate"
                className="flex-1 min-w-0 px-3 py-2 rounded-xl bg-[hsl(var(--muted))] border border-transparent focus:border-[hsl(var(--ring)/0.5)] focus:ring-2 focus:ring-[hsl(var(--ring)/0.5)] outline-none transition-all text-sm font-mono"
              />
              <button
                type="button"
                onClick={() => setPwValue(generatePassword())}
                className="px-3 py-2 rounded-xl bg-[hsl(var(--muted))] text-sm font-semibold hover:bg-[hsl(var(--muted)/0.7)] transition-colors flex items-center gap-2 shrink-0"
              >
                <RefreshCw className="w-4 h-4" />
                New
              </button>
            </div>
            <PasswordStrengthMeter password={pwValue} />
            <p className="text-xs text-amber-500">
              No email is sent — note the password down and pass it to the user yourself.
              Any device they are already signed in on stays signed in.
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setPwTarget(null)}
                className="px-4 py-2 rounded-xl bg-[hsl(var(--muted))] text-sm font-semibold hover:bg-[hsl(var(--muted)/0.7)] transition-colors"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingPw || !evaluatePasswordStrength(pwValue).isStrong}
                className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 disabled:opacity-50 disabled:cursor-not-allowed text-white text-sm font-semibold transition-colors flex items-center gap-2"
              >
                {savingPw && <Loader2 className="w-4 h-4 animate-spin" />}
                Reset Password
              </button>
            </div>
          </form>
        )}
      </Modal>

      <Modal
        isOpen={!!editingClub}
        onClose={() => setEditingClub(null)}
        title={`Edit Club Name — ${editingClub?.name || ''}`}
      >
        <form onSubmit={handleEditClubSave} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold mb-1.5">
              Club Name
            </label>
            <input
              value={editingClubName}
              onChange={e => setEditingClubName(e.target.value)}
              required
              autoComplete="off"
              placeholder="e.g. Robotics Club"
              className="w-full px-3 py-2 rounded-xl bg-[hsl(var(--muted))] border border-transparent focus:border-[hsl(var(--ring)/0.5)] focus:ring-2 focus:ring-[hsl(var(--ring)/0.5)] outline-none transition-all text-sm font-medium"
            />
          </div>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setEditingClub(null)}
              className="px-4 py-2 rounded-xl bg-[hsl(var(--muted))] text-sm font-semibold hover:bg-[hsl(var(--muted)/0.7)] transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={savingClubName || !editingClubName.trim() || editingClubName.trim() === editingClub?.name}
              className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 disabled:opacity-50 disabled:cursor-not-allowed text-white text-sm font-semibold transition-colors flex items-center gap-2"
            >
              {savingClubName && <Loader2 className="w-4 h-4 animate-spin" />}
              Save Changes
            </button>
          </div>
        </form>
      </Modal>

      <AssignClubLeaderModal
        userId={assigningClubLeaderToUserId}
        onClose={() => setAssigningClubLeaderToUserId(null)}
        onSuccess={(userId) => {
          setUsers(prev => prev.map(u => u.id === userId ? { ...u, role: 'club_leader' } : u))
        }}
      />
    </DashboardContainer>
  )
}
