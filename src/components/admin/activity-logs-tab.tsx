'use client'

import { useState, useEffect, useCallback } from 'react'
import { fetchActivityLogs, exportActivityLogsJson } from '@/actions/activity-logs'
import { createClient } from '@/lib/supabase/client'
import { Search, Filter, RefreshCw, Loader2, ChevronDown, FileText, Calendar, Users, Zap, Coins, UserCog, Award, Shield, Plus, Trash2, Edit, Eye, CheckCircle, XCircle, ArrowUpDown, Clock, Download, UserPlus, LogIn, LogOut, KeyRound, Mail, Heart, Bookmark, MessageSquare, Globe, Monitor, Smartphone, Tablet } from 'lucide-react'
import { toast } from 'sonner'
import { cn, getInitials } from '@/lib/utils'
import { formatDistanceToNow, format } from 'date-fns'
import { Modal } from '@/components/ui/modal'

// Action → icon + color mapping
const ACTION_CONFIG: Record<string, { icon: any; color: string; bg: string }> = {
  'post.create':       { icon: Plus,        color: 'text-emerald-500', bg: 'bg-emerald-500/10' },
  'post.delete':       { icon: Trash2,      color: 'text-red-500',     bg: 'bg-red-500/10' },
  'event.create':      { icon: Calendar,    color: 'text-emerald-500', bg: 'bg-emerald-500/10' },
  'event.update':      { icon: Edit,        color: 'text-blue-500',    bg: 'bg-blue-500/10' },
  'event.delete':      { icon: Trash2,      color: 'text-red-500',     bg: 'bg-red-500/10' },
  'event.attendance':  { icon: CheckCircle, color: 'text-blue-500',    bg: 'bg-blue-500/10' },
  'club.create':       { icon: Plus,        color: 'text-emerald-500', bg: 'bg-emerald-500/10' },
  'club.approve':      { icon: CheckCircle, color: 'text-emerald-500', bg: 'bg-emerald-500/10' },
  'club.reject':       { icon: XCircle,     color: 'text-red-500',     bg: 'bg-red-500/10' },
  'club.delete':       { icon: Trash2,      color: 'text-red-500',     bg: 'bg-red-500/10' },
  'xp.grant':          { icon: Zap,         color: 'text-amber-500',   bg: 'bg-amber-500/10' },
  'cc.grant':          { icon: Coins,       color: 'text-amber-500',   bg: 'bg-amber-500/10' },
  'wallet.redeem':     { icon: Coins,       color: 'text-purple-500',  bg: 'bg-purple-500/10' },
  'profile.update':    { icon: UserCog,     color: 'text-blue-500',    bg: 'bg-blue-500/10' },
  'admin.role_change': { icon: Shield,      color: 'text-orange-500',  bg: 'bg-orange-500/10' },
  'admin.verify':      { icon: CheckCircle, color: 'text-emerald-500', bg: 'bg-emerald-500/10' },
  'admin.unverify':    { icon: XCircle,     color: 'text-red-500',     bg: 'bg-red-500/10' },
  'admin.designation': { icon: Shield,      color: 'text-orange-500',  bg: 'bg-orange-500/10' },
  'cert.upload':       { icon: Award,       color: 'text-emerald-500', bg: 'bg-emerald-500/10' },
  'cert.verify':       { icon: CheckCircle, color: 'text-emerald-500', bg: 'bg-emerald-500/10' },
  'cert.reject':       { icon: XCircle,     color: 'text-red-500',     bg: 'bg-red-500/10' },
  'cert.issue':        { icon: Award,       color: 'text-emerald-500', bg: 'bg-emerald-500/10' },
  'cert.delete':       { icon: Trash2,      color: 'text-red-500',     bg: 'bg-red-500/10' },
  'cert.reset':        { icon: Trash2,      color: 'text-red-500',     bg: 'bg-red-500/10' },

  // Account & auth
  'auth.signup':               { icon: UserPlus,  color: 'text-emerald-500', bg: 'bg-emerald-500/10' },
  'auth.login':                { icon: LogIn,     color: 'text-blue-500',    bg: 'bg-blue-500/10' },
  'auth.login_failed':         { icon: XCircle,   color: 'text-red-500',     bg: 'bg-red-500/10' },
  'auth.login_blocked':        { icon: Shield,    color: 'text-red-500',     bg: 'bg-red-500/10' },
  'auth.logout':               { icon: LogOut,    color: 'text-gray-500',    bg: 'bg-gray-500/10' },
  'auth.password_change':      { icon: KeyRound,  color: 'text-orange-500',  bg: 'bg-orange-500/10' },
  'auth.password_reset':       { icon: KeyRound,  color: 'text-orange-500',  bg: 'bg-orange-500/10' },
  'auth.password_reset_request': { icon: KeyRound, color: 'text-amber-500',  bg: 'bg-amber-500/10' },
  'auth.otp_verified':         { icon: CheckCircle, color: 'text-emerald-500', bg: 'bg-emerald-500/10' },
  'auth.otp_failed':           { icon: XCircle,   color: 'text-red-500',     bg: 'bg-red-500/10' },
  'auth.otp_resent':           { icon: Mail,      color: 'text-blue-500',    bg: 'bg-blue-500/10' },
  'account.activated':         { icon: CheckCircle, color: 'text-emerald-500', bg: 'bg-emerald-500/10' },
  'account.institution_change': { icon: Shield,   color: 'text-orange-500',  bg: 'bg-orange-500/10' },
  'admin.user_create':         { icon: UserPlus,  color: 'text-emerald-500', bg: 'bg-emerald-500/10' },
  'admin.club_leader_assign':  { icon: Shield,    color: 'text-orange-500',  bg: 'bg-orange-500/10' },

  // Social
  'post.like':         { icon: Heart,       color: 'text-pink-500',    bg: 'bg-pink-500/10' },
  'post.unlike':       { icon: Heart,       color: 'text-gray-500',    bg: 'bg-gray-500/10' },
  'post.save':         { icon: Bookmark,    color: 'text-purple-500',  bg: 'bg-purple-500/10' },
  'post.unsave':       { icon: Bookmark,    color: 'text-gray-500',    bg: 'bg-gray-500/10' },
  'comment.create':    { icon: MessageSquare, color: 'text-blue-500',  bg: 'bg-blue-500/10' },
  'comment.delete':    { icon: Trash2,      color: 'text-red-500',     bg: 'bg-red-500/10' },
  'poll.vote':         { icon: CheckCircle, color: 'text-blue-500',    bg: 'bg-blue-500/10' },
  'poll.retract':      { icon: XCircle,     color: 'text-gray-500',    bg: 'bg-gray-500/10' },
  'profile.avatar_change': { icon: UserCog, color: 'text-blue-500',    bg: 'bg-blue-500/10' },
  'portfolio.update':  { icon: UserCog,     color: 'text-blue-500',    bg: 'bg-blue-500/10' },

  // Events
  'event.register':        { icon: Plus,        color: 'text-emerald-500', bg: 'bg-emerald-500/10' },
  'event.unregister':      { icon: XCircle,     color: 'text-red-500',     bg: 'bg-red-500/10' },
  'event.submit':          { icon: Clock,       color: 'text-amber-500',   bg: 'bg-amber-500/10' },
  'event.approved':        { icon: CheckCircle, color: 'text-emerald-500', bg: 'bg-emerald-500/10' },
  'event.rejected':        { icon: XCircle,     color: 'text-red-500',     bg: 'bg-red-500/10' },
  'event.bookmark':        { icon: Bookmark,    color: 'text-purple-500',  bg: 'bg-purple-500/10' },
  'event.unbookmark':      { icon: Bookmark,    color: 'text-gray-500',    bg: 'bg-gray-500/10' },
  'event.reminder_on':     { icon: Clock,       color: 'text-blue-500',    bg: 'bg-blue-500/10' },
  'event.reminder_off':    { icon: Clock,       color: 'text-gray-500',    bg: 'bg-gray-500/10' },
  'event.winner_mark':     { icon: Award,       color: 'text-amber-500',   bg: 'bg-amber-500/10' },
  'event.winner_remove':   { icon: XCircle,     color: 'text-red-500',     bg: 'bg-red-500/10' },
  'event.feedback_publish': { icon: Edit,       color: 'text-blue-500',    bg: 'bg-blue-500/10' },
  'event.feedback_submit': { icon: MessageSquare, color: 'text-blue-500',  bg: 'bg-blue-500/10' },
  'event.schedule_upsert': { icon: Calendar,    color: 'text-blue-500',    bg: 'bg-blue-500/10' },
  'event.schedule_delete': { icon: Trash2,      color: 'text-red-500',     bg: 'bg-red-500/10' },
  'event.access_grant':    { icon: Shield,      color: 'text-orange-500',  bg: 'bg-orange-500/10' },

  // Volunteers
  'volunteer.apply':         { icon: Users,       color: 'text-blue-500',    bg: 'bg-blue-500/10' },
  'volunteer.withdraw':      { icon: XCircle,     color: 'text-gray-500',    bg: 'bg-gray-500/10' },
  'volunteer.approve':       { icon: CheckCircle, color: 'text-emerald-500', bg: 'bg-emerald-500/10' },
  'volunteer.reject':        { icon: XCircle,     color: 'text-red-500',     bg: 'bg-red-500/10' },
  'volunteer.access_change': { icon: Shield,      color: 'text-orange-500',  bg: 'bg-orange-500/10' },
  'volunteer.checkin':       { icon: CheckCircle, color: 'text-blue-500',    bg: 'bg-blue-500/10' },
  'volunteer.checkout':      { icon: CheckCircle, color: 'text-blue-500',    bg: 'bg-blue-500/10' },
  'volunteer.team_create':   { icon: Users,       color: 'text-emerald-500', bg: 'bg-emerald-500/10' },
  'volunteer.status_change': { icon: Edit,        color: 'text-blue-500',    bg: 'bg-blue-500/10' },
  'volunteer.hours_log':     { icon: Clock,       color: 'text-blue-500',    bg: 'bg-blue-500/10' },
  'volunteer.rate':          { icon: Award,       color: 'text-amber-500',   bg: 'bg-amber-500/10' },

  // Clubs
  'club.join':               { icon: Plus,        color: 'text-emerald-500', bg: 'bg-emerald-500/10' },
  'club.leave':              { icon: XCircle,     color: 'text-gray-500',    bg: 'bg-gray-500/10' },
  'club.apply':              { icon: Users,       color: 'text-blue-500',    bg: 'bg-blue-500/10' },
  'club.update':             { icon: Edit,        color: 'text-blue-500',    bg: 'bg-blue-500/10' },
  'club.announce':           { icon: MessageSquare, color: 'text-blue-500',  bg: 'bg-blue-500/10' },
  'club.announce_delete':    { icon: Trash2,      color: 'text-red-500',     bg: 'bg-red-500/10' },
  'club.position_create':    { icon: Plus,        color: 'text-emerald-500', bg: 'bg-emerald-500/10' },
  'club.position_delete':    { icon: Trash2,      color: 'text-red-500',     bg: 'bg-red-500/10' },
  'club.member_role_change': { icon: Shield,      color: 'text-orange-500',  bg: 'bg-orange-500/10' },
  'club.member_remove':      { icon: Trash2,      color: 'text-red-500',     bg: 'bg-red-500/10' },
  'club.reorder':            { icon: ArrowUpDown, color: 'text-blue-500',    bg: 'bg-blue-500/10' },

  // Comms
  'broadcast.create':         { icon: Mail,        color: 'text-amber-500',   bg: 'bg-amber-500/10' },
  'broadcast.send':           { icon: Mail,        color: 'text-emerald-500', bg: 'bg-emerald-500/10' },
  'broadcast.read':           { icon: Eye,         color: 'text-gray-500',    bg: 'bg-gray-500/10' },
  'notification.read':        { icon: Eye,         color: 'text-gray-500',    bg: 'bg-gray-500/10' },
  'notification.read_all':    { icon: Eye,         color: 'text-gray-500',    bg: 'bg-gray-500/10' },
  'notification.clear_all':   { icon: Trash2,      color: 'text-red-500',     bg: 'bg-red-500/10' },
  'push.subscribe':           { icon: Zap,         color: 'text-blue-500',    bg: 'bg-blue-500/10' },

  // Store & platform
  'reward.create':       { icon: Plus,     color: 'text-emerald-500', bg: 'bg-emerald-500/10' },
  'reward.update':       { icon: Edit,     color: 'text-blue-500',    bg: 'bg-blue-500/10' },
  'reward.delete':       { icon: Trash2,   color: 'text-red-500',     bg: 'bg-red-500/10' },
  'redemption.fulfill':  { icon: CheckCircle, color: 'text-emerald-500', bg: 'bg-emerald-500/10' },
  'redemption.reject':   { icon: XCircle,  color: 'text-red-500',     bg: 'bg-red-500/10' },
  'cc.admin_grant':      { icon: Coins,    color: 'text-amber-500',   bg: 'bg-amber-500/10' },
  'banner.create':       { icon: Plus,     color: 'text-emerald-500', bg: 'bg-emerald-500/10' },
  'banner.update':       { icon: Edit,     color: 'text-blue-500',    bg: 'bg-blue-500/10' },
  'banner.delete':       { icon: Trash2,   color: 'text-red-500',     bg: 'bg-red-500/10' },
  'platform.org_create':         { icon: Plus, color: 'text-emerald-500', bg: 'bg-emerald-500/10' },
  'platform.institution_create': { icon: Plus, color: 'text-emerald-500', bg: 'bg-emerald-500/10' },

  // AI
  'ai.session_create': { icon: Zap,    color: 'text-purple-500', bg: 'bg-purple-500/10' },
  'ai.session_delete': { icon: Trash2, color: 'text-red-500',    bg: 'bg-red-500/10' },
  'ai.skill_extract':  { icon: Zap,    color: 'text-purple-500', bg: 'bg-purple-500/10' },

  // Views (only present when ACTIVITY_LOG_VIEWS is on)
  'feed.view':     { icon: Eye, color: 'text-gray-500', bg: 'bg-gray-500/10' },
  'post.view':     { icon: Eye, color: 'text-gray-500', bg: 'bg-gray-500/10' },
  'event.view':    { icon: Eye, color: 'text-gray-500', bg: 'bg-gray-500/10' },
  'club.view':     { icon: Eye, color: 'text-gray-500', bg: 'bg-gray-500/10' },
  'profile.view':  { icon: Eye, color: 'text-gray-500', bg: 'bg-gray-500/10' },
  'search.query':  { icon: Search, color: 'text-gray-500', bg: 'bg-gray-500/10' },
}

const DEFAULT_CONFIG = { icon: Eye, color: 'text-gray-500', bg: 'bg-gray-500/10' }

import { parseUserAgent } from '@/lib/user-agent'

const DEVICE_ICONS = { mobile: Smartphone, tablet: Tablet, desktop: Monitor } as const

const ENTITY_FILTERS = [
  { value: '', label: 'All Types' },
  { value: 'account', label: 'Account & Auth' },
  { value: 'post', label: 'Posts' },
  { value: 'event', label: 'Events' },
  { value: 'club', label: 'Clubs' },
  { value: 'broadcast', label: 'Broadcasts' },
  { value: 'notification', label: 'Notifications' },
  { value: 'xp', label: 'XP' },
  { value: 'cc', label: 'Campus Coins' },
  { value: 'wallet', label: 'Wallet' },
  { value: 'profile', label: 'Profile' },
  { value: 'admin', label: 'Admin' },
  { value: 'certificate', label: 'Certificates' },
  { value: 'banner', label: 'Banners' },
  { value: 'ai', label: 'AI' },
  { value: 'view', label: 'Views & Searches' },
]

export function ActivityLogsTab() {
  const [logs, setLogs] = useState<any[]>([])
  const [total, setTotal] = useState(0)
  const [loading, setLoading] = useState(true)
  const [loadingMore, setLoadingMore] = useState(false)
  const [search, setSearch] = useState('')
  const [entityFilter, setEntityFilter] = useState('')
  const [startDate, setStartDate] = useState('')
  const [endDate, setEndDate] = useState('')
  const [showFilters, setShowFilters] = useState(false)
  const PAGE_SIZE = 50

  const loadLogs = useCallback(async (append = false) => {
    if (append) setLoadingMore(true)
    else setLoading(true)

    const offset = append ? logs.length : 0
    const result = await fetchActivityLogs({
      entityType: entityFilter || undefined,
      search: search || undefined,
      startDate: startDate || undefined,
      endDate: endDate || undefined,
      limit: PAGE_SIZE,
      offset,
    })

    if (!result.error) {
      if (append) {
        setLogs(prev => [...prev, ...result.logs])
      } else {
        setLogs(result.logs)
      }
      setTotal(result.total)
    }

    setLoading(false)
    setLoadingMore(false)
  }, [entityFilter, search, startDate, endDate, logs.length])

  useEffect(() => {
    const timer = setTimeout(() => loadLogs(false), 300)
    return () => clearTimeout(timer)
  }, [entityFilter, search, startDate, endDate])

  // Realtime subscription for live updates
  useEffect(() => {
    const supabase = createClient()
    const channel = supabase
      .channel('activity_logs_realtime')
      .on('postgres_changes', {
        event: 'INSERT',
        schema: 'public',
        table: 'activity_logs',
      }, async (payload: any) => {
        // Fetch the full log entry with profile data
        const { data } = await supabase
          .from('activity_logs')
          .select('*, profiles:user_id(full_name, username, avatar_url, role, roll_no)')
          .eq('id', payload.new.id)
          .single()
        if (data) {
          setLogs(prev => [data, ...prev])
          setTotal(prev => prev + 1)
        }
      })
      .subscribe()

    return () => { supabase.removeChannel(channel) }
  }, [])

  const [exporting, setExporting] = useState(false)
  const [isDownloadModalOpen, setIsDownloadModalOpen] = useState(false)
  const [exportFromDate, setExportFromDate] = useState('')
  const [exportToDate, setExportToDate] = useState('')
  const hasMore = logs.length < total

  function openDownloadModal() {
    setExportFromDate(startDate || '')
    setExportToDate(endDate || '')
    setIsDownloadModalOpen(true)
  }

  function setPresetDate(type: 'today' | '7days' | '30days' | 'all') {
    const now = new Date()
    const toStr = now.toISOString().split('T')[0]
    if (type === 'today') {
      setExportFromDate(toStr)
      setExportToDate(toStr)
    } else if (type === '7days') {
      const past = new Date()
      past.setDate(past.getDate() - 7)
      setExportFromDate(past.toISOString().split('T')[0])
      setExportToDate(toStr)
    } else if (type === '30days') {
      const past = new Date()
      past.setDate(past.getDate() - 30)
      setExportFromDate(past.toISOString().split('T')[0])
      setExportToDate(toStr)
    } else if (type === 'all') {
      setExportFromDate('')
      setExportToDate('')
    }
  }

  async function handleDownloadJsonSubmit(e: React.FormEvent) {
    e.preventDefault()
    setExporting(true)
    try {
      const res = await exportActivityLogsJson({
        entityType: entityFilter || undefined,
        search: search || undefined,
        startDate: exportFromDate || undefined,
        endDate: exportToDate || undefined,
      })

      if (res.error || !res.data) {
        toast.error(res.error || 'Failed to export logs')
        return
      }

      const jsonString = JSON.stringify(res.data, null, 2)
      const blob = new Blob([jsonString], { type: 'application/json' })
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')

      const filenameDate = exportFromDate && exportToDate
        ? `${exportFromDate}_to_${exportToDate}`
        : exportFromDate
        ? `from_${exportFromDate}`
        : exportToDate
        ? `until_${exportToDate}`
        : 'all_time'

      a.href = url
      a.download = `activity_logs_${filenameDate}.json`
      document.body.appendChild(a)
      a.click()
      document.body.removeChild(a)
      URL.revokeObjectURL(url)

      toast.success('Day-wise activity logs downloaded as JSON!')
      setIsDownloadModalOpen(false)
    } catch (err: any) {
      toast.error(err.message || 'Export failed')
    } finally {
      setExporting(false)
    }
  }

  return (
    <div className="space-y-4 animate-fade-in">
      {/* Header bar */}
      <div className="flex flex-col sm:flex-row gap-3">
        {/* Search */}
        <div className="relative flex-1">
          <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-[hsl(var(--muted-foreground))]" />
          <input
            type="text"
            placeholder="Search activity logs..."
            value={search}
            onChange={e => setSearch(e.target.value)}
            className="w-full pl-9 pr-4 py-2.5 rounded-xl bg-[hsl(var(--muted))] text-sm text-[hsl(var(--foreground))] placeholder-[hsl(var(--muted-foreground))] focus:outline-none focus:ring-2 focus:ring-blue-500/30 border border-[hsl(var(--border))]"
          />
        </div>

        {/* Filter toggle + Refresh + Download JSON */}
        <div className="flex flex-wrap gap-2">
          <button
            onClick={() => setShowFilters(f => !f)}
            className={cn(
              'flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-medium border transition-all',
              showFilters
                ? 'bg-blue-500/10 text-blue-500 border-blue-500/30'
                : 'bg-[hsl(var(--muted))] text-[hsl(var(--muted-foreground))] border-[hsl(var(--border))] hover:text-[hsl(var(--foreground))]'
            )}
          >
            <Filter size={14} /> Filters
            <ChevronDown size={12} className={cn('transition-transform', showFilters && 'rotate-180')} />
          </button>

          <button
            onClick={() => loadLogs(false)}
            disabled={loading}
            className="flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-medium bg-[hsl(var(--muted))] text-[hsl(var(--muted-foreground))] hover:text-[hsl(var(--foreground))] border border-[hsl(var(--border))] transition-all"
          >
            <RefreshCw size={14} className={cn(loading && 'animate-spin')} /> Refresh
          </button>

          <button
            onClick={openDownloadModal}
            disabled={loading}
            className="flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold gradient-primary text-white hover:opacity-90 shadow-sm transition-all border border-transparent disabled:opacity-50"
            title="Download day-wise JSON logs by date"
          >
            <Download size={14} />
            Download JSON
          </button>
        </div>
      </div>

      {/* Filter bar */}
      {showFilters && (
        <div className="space-y-3 p-3.5 glass rounded-2xl border border-[hsl(var(--border)/0.5)] animate-fade-in">
          {/* Entity type options */}
          <div className="flex flex-wrap gap-1.5">
            {ENTITY_FILTERS.map(f => (
              <button
                key={f.value}
                onClick={() => setEntityFilter(f.value)}
                className={cn(
                  'px-3 py-1.5 rounded-lg text-xs font-medium transition-all border',
                  entityFilter === f.value
                    ? 'gradient-primary text-white border-transparent shadow-sm'
                    : 'bg-[hsl(var(--muted))] text-[hsl(var(--muted-foreground))] border-[hsl(var(--border))] hover:text-[hsl(var(--foreground))]'
                )}
              >
                {f.label}
              </button>
            ))}
          </div>

          {/* Date Range Search */}
          <div className="flex flex-wrap items-center gap-3 pt-2.5 border-t border-[hsl(var(--border)/0.5)]">
            <div className="flex items-center gap-2">
              <span className="text-xs font-semibold text-[hsl(var(--muted-foreground))]">From:</span>
              <input
                type="date"
                value={startDate}
                onChange={e => setStartDate(e.target.value)}
                className="px-3 py-1.5 rounded-xl bg-[hsl(var(--muted))] text-xs font-medium border border-[hsl(var(--border))] text-[hsl(var(--foreground))] outline-none focus:ring-2 focus:ring-blue-500/30"
              />
            </div>
            <div className="flex items-center gap-2">
              <span className="text-xs font-semibold text-[hsl(var(--muted-foreground))]">To:</span>
              <input
                type="date"
                value={endDate}
                onChange={e => setEndDate(e.target.value)}
                className="px-3 py-1.5 rounded-xl bg-[hsl(var(--muted))] text-xs font-medium border border-[hsl(var(--border))] text-[hsl(var(--foreground))] outline-none focus:ring-2 focus:ring-blue-500/30"
              />
            </div>
            {(startDate || endDate || entityFilter) && (
              <button
                onClick={() => { setStartDate(''); setEndDate(''); setEntityFilter(''); }}
                className="text-xs font-bold text-red-500 hover:text-red-600 transition-colors px-2 py-1"
              >
                Clear filters
              </button>
            )}
          </div>
        </div>
      )}

      {/* Stats bar */}
      <div className="flex items-center gap-4 text-xs text-[hsl(var(--muted-foreground))]">
        <span className="flex items-center gap-1.5">
          <ArrowUpDown size={12} />
          {total.toLocaleString()} total log{total !== 1 ? 's' : ''}
        </span>
        <span className="flex items-center gap-1.5">
          <Clock size={12} />
          Showing {logs.length} of {total}
        </span>
      </div>

      {/* Logs list */}
      {loading ? (
        <div className="space-y-3">
          {Array.from({ length: 8 }).map((_, i) => (
            <div key={i} className="glass rounded-xl p-4 animate-pulse">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-full bg-[hsl(var(--muted))]" />
                <div className="flex-1 space-y-2">
                  <div className="h-3.5 w-3/4 bg-[hsl(var(--muted))] rounded" />
                  <div className="h-3 w-1/3 bg-[hsl(var(--muted))] rounded" />
                </div>
              </div>
            </div>
          ))}
        </div>
      ) : logs.length === 0 ? (
        <div className="glass rounded-2xl p-12 text-center">
          <FileText className="w-12 h-12 mx-auto text-[hsl(var(--muted-foreground))] opacity-40 mb-3" />
          <p className="text-sm font-medium text-[hsl(var(--foreground))]">No activity logs found</p>
          <p className="text-xs text-[hsl(var(--muted-foreground))] mt-1">
            Try adjusting your search query, type filters, or date range.
          </p>
        </div>
      ) : (
        <div className="space-y-2">
          {logs.map(log => {
            const config = ACTION_CONFIG[log.action] || DEFAULT_CONFIG
            const Icon = config.icon
            const profile = log.profiles
            const displayName = profile?.full_name || profile?.username || 'Unknown User'
            const avatarUrl = profile?.avatar_url

            return (
              <div
                key={log.id}
                className="glass rounded-xl p-3.5 flex items-start gap-3 hover:bg-[hsl(var(--muted))]/50 transition-colors group"
              >
                {/* Action icon */}
                <div className={cn('flex-shrink-0 w-9 h-9 rounded-full flex items-center justify-center', config.bg)}>
                  <Icon size={16} className={config.color} />
                </div>

                {/* Content */}
                <div className="flex-1 min-w-0">
                  <p className="text-sm text-[hsl(var(--foreground))] leading-snug">
                    <span className="font-semibold">{displayName}</span>
                    {profile?.roll_no && (
                      <span className="text-[hsl(var(--muted-foreground))] text-xs ml-1">({profile.roll_no})</span>
                    )}
                    <span className="text-[hsl(var(--muted-foreground))]"> — </span>
                    <span>{log.description}</span>
                  </p>

                  {/* Where the action came from */}
                  {(log.ip_address || log.user_agent) && (() => {
                    const ua = parseUserAgent(log.user_agent)
                    const DeviceIcon = DEVICE_ICONS[ua.device]
                    return (
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 mt-1.5 text-[10px] text-[hsl(var(--muted-foreground))]">
                        {log.ip_address && (
                          <span className="inline-flex items-center gap-1 font-mono" title={`IP address: ${log.ip_address}`}>
                            <Globe size={11} />
                            {log.ip_address}
                          </span>
                        )}
                        {log.user_agent && (
                          <span className="inline-flex items-center gap-1 font-medium" title={log.user_agent}>
                            <DeviceIcon size={11} />
                            {ua.label}
                          </span>
                        )}
                      </div>
                    )
                  })()}

                  {/* Metadata pills */}
                  {log.metadata && Object.keys(log.metadata).length > 0 && (
                    <div className="flex flex-wrap gap-1.5 mt-1.5">
                      {Object.entries(log.metadata).slice(0, 4).map(([key, value]) => (
                        <span
                          key={key}
                          className="inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-medium bg-[hsl(var(--muted))] text-[hsl(var(--muted-foreground))]"
                        >
                          {key}: {String(value).slice(0, 40)}
                        </span>
                      ))}
                    </div>
                  )}
                </div>

                {/* Date & Time + Relative timestamp + entity badge */}
                <div className="flex-shrink-0 text-right">
                  <p className="text-xs font-semibold text-[hsl(var(--foreground))] whitespace-nowrap">
                    {format(new Date(log.created_at), 'dd MMM yyyy, hh:mm a')}
                  </p>
                  <p className="text-[10px] text-[hsl(var(--muted-foreground))] whitespace-nowrap">
                    {formatDistanceToNow(new Date(log.created_at), { addSuffix: true })}
                  </p>
                  <span className={cn(
                    'inline-block mt-1 px-2 py-0.5 rounded-md text-[10px] font-semibold uppercase tracking-wider',
                    config.bg, config.color
                  )}>
                    {log.entity_type}
                  </span>
                </div>
              </div>
            )
          })}

          {/* Load more */}
          {hasMore && (
            <button
              onClick={() => loadLogs(true)}
              disabled={loadingMore}
              className="w-full py-3 rounded-xl text-xs font-medium bg-[hsl(var(--muted))] text-[hsl(var(--muted-foreground))] hover:text-[hsl(var(--foreground))] transition-all flex items-center justify-center gap-2 border border-[hsl(var(--border))]"
            >
              {loadingMore ? (
                <><Loader2 size={14} className="animate-spin" /> Loading...</>
              ) : (
                <>Load more ({total - logs.length} remaining)</>
              )}
            </button>
          )}
        </div>
      )}

      {/* Download JSON Modal with Date Range Filters */}
      <Modal
        isOpen={isDownloadModalOpen}
        onClose={() => setIsDownloadModalOpen(false)}
        title="Download Day-Wise JSON Logs"
      >
        <form onSubmit={handleDownloadJsonSubmit} className="space-y-4">
          <p className="text-xs text-[hsl(var(--muted-foreground))]">
            Select the date range to export day-grouped activity logs into a structured JSON file.
          </p>

          {/* Quick Presets */}
          <div>
            <label className="block text-xs font-bold mb-1.5 text-[hsl(var(--muted-foreground))] uppercase tracking-wider">
              Quick Presets
            </label>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => setPresetDate('today')}
                className="px-3 py-1.5 rounded-lg text-xs font-medium bg-[hsl(var(--muted))] hover:bg-blue-500/10 hover:text-blue-500 transition-colors border border-[hsl(var(--border))]"
              >
                Today
              </button>
              <button
                type="button"
                onClick={() => setPresetDate('7days')}
                className="px-3 py-1.5 rounded-lg text-xs font-medium bg-[hsl(var(--muted))] hover:bg-blue-500/10 hover:text-blue-500 transition-colors border border-[hsl(var(--border))]"
              >
                Last 7 Days
              </button>
              <button
                type="button"
                onClick={() => setPresetDate('30days')}
                className="px-3 py-1.5 rounded-lg text-xs font-medium bg-[hsl(var(--muted))] hover:bg-blue-500/10 hover:text-blue-500 transition-colors border border-[hsl(var(--border))]"
              >
                Last 30 Days
              </button>
              <button
                type="button"
                onClick={() => setPresetDate('all')}
                className="px-3 py-1.5 rounded-lg text-xs font-medium bg-[hsl(var(--muted))] hover:bg-blue-500/10 hover:text-blue-500 transition-colors border border-[hsl(var(--border))]"
              >
                All Time
              </button>
            </div>
          </div>

          {/* Date Pickers */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
            <div>
              <label className="block text-xs font-semibold mb-1 text-[hsl(var(--muted-foreground))]">From Date</label>
              <input
                type="date"
                value={exportFromDate}
                onChange={e => setExportFromDate(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-[hsl(var(--muted))] text-xs font-medium border border-[hsl(var(--border))] text-[hsl(var(--foreground))] outline-none focus:ring-2 focus:ring-blue-500/30"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold mb-1 text-[hsl(var(--muted-foreground))]">To Date</label>
              <input
                type="date"
                value={exportToDate}
                onChange={e => setExportToDate(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-[hsl(var(--muted))] text-xs font-medium border border-[hsl(var(--border))] text-[hsl(var(--foreground))] outline-none focus:ring-2 focus:ring-blue-500/30"
              />
            </div>
          </div>

          {/* Active filter notice */}
          {entityFilter && (
            <div className="p-2.5 rounded-xl bg-blue-500/10 border border-blue-500/20 text-xs text-blue-500 font-medium">
              Active Filter: <span className="font-bold uppercase">{entityFilter}</span> logs only
            </div>
          )}

          {/* Action Buttons */}
          <div className="flex items-center justify-end gap-2 pt-4 border-t border-[hsl(var(--border)/0.5)]">
            <button
              type="button"
              onClick={() => setIsDownloadModalOpen(false)}
              className="px-4 py-2 rounded-xl text-xs font-medium bg-[hsl(var(--muted))] text-[hsl(var(--muted-foreground))] hover:text-[hsl(var(--foreground))]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={exporting}
              className="px-5 py-2.5 rounded-xl text-xs font-bold gradient-primary text-white hover:opacity-90 transition-all flex items-center gap-2 shadow-sm disabled:opacity-50"
            >
              {exporting ? <Loader2 size={14} className="animate-spin" /> : <Download size={14} />}
              Download JSON File
            </button>
          </div>
        </form>
      </Modal>
    </div>
  )
}
