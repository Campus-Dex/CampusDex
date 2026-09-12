'use client'

import { useState, useEffect } from 'react'
import Link from 'next/link'
import { fetchUserStats, fetchUserBadges, updateProfile, uploadAvatar } from '@/actions/profile'
import { getGamificationProfile } from '@/actions/gamification'
import { getPortfolio, updatePortfolio, getPortfolioSlug } from '@/actions/portfolio'
import { getInitials, capitalizeFirstLetter, formatISTDateTime } from '@/lib/utils'
import { getLevelFromXP, getXPProgress, getXPForNextLevel, getStageTitle, DEPARTMENTS, COLLEGE_DEPARTMENTS_COURSES, resolveCollegeKey, getShortDepartment } from '@/lib/constants'
import { fetchUserActivity } from '@/actions/profile'
import { fetchBatchNames } from '@/actions/batches'
import { LevelIndicator } from '@/components/gamification/level-indicator'
import { StreakWidget } from '@/components/gamification/streak-widget'
import {
  Users, Calendar, Medal, Newspaper, Shield, BookOpen, Activity, User, Trophy,
  Edit3, Save, Copy, Loader2, UploadCloud, Star, Mail, Phone, Building, ArrowRight,
  Code, Award, Heart, GraduationCap, Link2, CheckCircle2, Briefcase, Share2,
  ScanLine, Settings, BadgeCheck, Coins
} from 'lucide-react'
import { cn } from '@/lib/utils'
import { toast } from 'sonner'
import type { Profile } from '@/types/database'
import { Modal } from '@/components/ui/modal'
import { createClient } from '@/lib/supabase/client'
import { CertificatesTab } from '@/components/profile/certificates-tab'
import { TimetableTab } from '@/components/profile/timetable-tab'
import { FacultyPostsTab } from '@/components/profile/faculty-posts-tab'
import { RankCard } from './rank-card'
import { DigitalIDCard } from '@/components/profile/digital-id-card'
import { VerifiedBadge } from '@/components/ui/verified-badge'
import { AvatarCropModal } from './avatar-crop-modal'
import { isStaff, isAdmin, isFaculty } from '@/lib/roles'
interface ProfileViewProps {
  profile: Profile
  isOwnProfile: boolean
}

export function ProfileView({ profile: initialProfile, isOwnProfile }: ProfileViewProps) {
  const [profile, setProfile] = useState(initialProfile)
  const [editing, setEditing] = useState(false)
  const [isIdModalOpen, setIsIdModalOpen] = useState(false)
  const [uploadingAvatar, setUploadingAvatar] = useState(false)

  const [selectedCollege, setSelectedCollege] = useState<string>('')
  const [selectedDepartment, setSelectedDepartment] = useState<string>('')
  const [selectedCourse, setSelectedCourse] = useState<string>('')

  const collegeKey = resolveCollegeKey(selectedCollege)
  const availableDepts = collegeKey ? Object.keys(COLLEGE_DEPARTMENTS_COURSES[collegeKey] || {}) : []
  const availableCourses = collegeKey && selectedDepartment ? (COLLEGE_DEPARTMENTS_COURSES[collegeKey] as any)[selectedDepartment] || [] : []

  const [batchOptions, setBatchOptions] = useState<string[]>([])
  const [selectedBatch, setSelectedBatch] = useState<string>('')

  useEffect(() => {
    if (profile) {
      setSelectedCollege(profile.college || '')
      setSelectedDepartment(profile.department || '')
      setSelectedCourse(profile.course || '')
      setSelectedBatch(profile.batch || '')
    }
  }, [profile])

  // Batch names an admin has published, so students pick instead of typing.
  useEffect(() => {
    fetchBatchNames().then(setBatchOptions)
  }, [])

  const isFacultyUser = isFaculty(profile.role)
  const isStaffUser = isStaff(profile.role)
  const isAdminOrFaculty = false
  const [activeTab, setActiveTab] = useState<'activity' | 'overview' | 'certificates' | 'posts' | 'timetable'>(isFacultyUser ? 'posts' : 'overview')
  const [stats, setStats] = useState({ postsCount: 0, clubsCount: 0, eventsCount: 0 })
  const [badges, setBadges] = useState<any[]>([])
  const [streaks, setStreaks] = useState<any[]>([])
  const [activities, setActivities] = useState<any[]>([])
  const [activitiesLoading, setActivitiesLoading] = useState(false)

  // Portfolio state
  const [portfolio, setPortfolio] = useState<any>(null)
  const [portfolioLoading, setPortfolioLoading] = useState(false)

  // Rank state
  const [actualRank, setActualRank] = useState<number | null>(null)
  const [totalUsers, setTotalUsers] = useState<number | null>(null)

  useEffect(() => {
    fetchUserStats(profile.id).then(setStats)
    fetchUserBadges(profile.id).then(r => setBadges(r.badges || []))
    getGamificationProfile(profile.roll_no || '').then(r => {
      if (!r.error) {
        setStreaks(r.streaks || [])
      }
    })

    // Setup Realtime Subscription
    const supabase = createClient()
    const channel = supabase
      .channel(`profile_changes_${profile.id}`)
      .on(
        'postgres_changes',
        { event: 'UPDATE', schema: 'public', table: 'profiles', filter: `id=eq.${profile.id}` },
        (payload) => {
          setProfile((prev) => ({ ...prev, ...payload.new }))
        }
      )
      .subscribe()

    return () => {
      supabase.removeChannel(channel)
    }
  }, [profile.id, profile.roll_no])

  // Fetch actual rank based on XP
  useEffect(() => {
    async function fetchRank() {
      if (isStaff(profile.role)) {
        setActualRank(null)
        setTotalUsers(null)
        return
      }

      const supabase = createClient()
      
      const { count: higherXPCount } = await supabase
        .from('profiles')
        .select('*', { count: 'exact', head: true })
        .not('role', 'in', '("admin","superadmin","super_admin","organization_admin","institution_admin","faculty")')
        .gt('xp_points', profile.xp_points || 0)
        
      setActualRank((higherXPCount || 0) + 1)
      
      const { count: totalCount } = await supabase
        .from('profiles')
        .select('*', { count: 'exact', head: true })
        .not('role', 'in', '("admin","superadmin","super_admin","organization_admin","institution_admin","faculty")')
        
      setTotalUsers(totalCount || 1)
    }
    fetchRank()
  }, [profile.xp_points, profile.role])

  // Load portfolio data when tab is selected
  useEffect(() => {
    if (activeTab === 'overview' && !portfolio) {
      loadPortfolio()
    }
  }, [activeTab])

  // Load activities when tab is selected. The isOwnProfile guard keeps a
  // visitor from requesting someone else's log even if the tab state is
  // reached some other way.
  useEffect(() => {
    if (activeTab === 'activity' && isOwnProfile) {
      loadActivities()
    }
  }, [activeTab, profile.id, isOwnProfile])

  async function loadActivities() {
    setActivitiesLoading(true)
    try {
      const res = await fetchUserActivity(profile.id)
      setActivities(res.activities || [])
    } catch (e) {
      console.error('Failed to load activity log:', e)
    } finally {
      setActivitiesLoading(false)
    }
  }

  async function loadPortfolio() {
    setPortfolioLoading(true)
    try {
      const [data] = await Promise.all([
        getPortfolio(isOwnProfile ? undefined : profile.id),
      ])
      setPortfolio(data)
    } catch (e) {
      console.error('Failed to load portfolio:', e)
    } finally {
      setPortfolioLoading(false)
    }
  }

  async function handleSave(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const formData = new FormData(e.currentTarget)
    const result = await updateProfile(formData) as any
    if (result.error) {
      toast.error(result.error)
    } else if (result.data) {
      setProfile(result.data as Profile)
      setEditing(false)
      toast.success('Profile updated!')
    }
  }

  // Avatar crop modal state
  const [selectedFileSrc, setSelectedFileSrc] = useState<string | null>(null)
  const [isCropModalOpen, setIsCropModalOpen] = useState(false)

  function handleAvatarFileSelect(e: React.ChangeEvent<HTMLInputElement>) {
    if (!e.target.files || e.target.files.length === 0) return
    const file = e.target.files[0]
    
    if (file.size > 10 * 1024 * 1024) {
      toast.error('Image must be under 10MB')
      return
    }

    const previewUrl = URL.createObjectURL(file)
    setSelectedFileSrc(previewUrl)
    setIsCropModalOpen(true)
    e.target.value = ''
  }

  async function handleCroppedAvatarUpload(croppedBlob: Blob) {
    setUploadingAvatar(true)
    
    try {
      const file = new File([croppedBlob], `${profile.id}-avatar.jpg`, { type: 'image/jpeg' })

      // Get auth params for ImageKit upload
      const authRes = await fetch('/api/imagekit-auth')
      if (!authRes.ok) throw new Error('Failed to authenticate upload')
      const authParams = await authRes.json()

      const formData = new FormData()
      formData.append('file', file)
      formData.append('fileName', `${profile.id}-avatar`)
      formData.append('folder', '/CampusDex/profiles')
      formData.append('publicKey', authParams.publicKey)
      formData.append('signature', authParams.signature)
      formData.append('expire', String(authParams.expire))
      formData.append('token', authParams.token)
      formData.append('useUniqueFileName', 'true')

      const uploadRes = await fetch('https://upload.imagekit.io/api/v1/files/upload', {
        method: 'POST',
        body: formData,
      })

      if (!uploadRes.ok) throw new Error('Upload failed')
      const uploadData = await uploadRes.json()

      const supabase = createClient()
      const { error: updateError } = await supabase
        .from('profiles')
        .update({ avatar_url: uploadData.url, avatar_file_id: uploadData.fileId })
        .eq('id', profile.id)

      if (updateError?.code === 'PGRST204') {
        const { error: fallbackError } = await supabase
          .from('profiles')
          .update({ avatar_url: uploadData.url })
          .eq('id', profile.id)
        if (fallbackError) throw fallbackError
      } else if (updateError) {
        throw updateError
      }

      toast.success('Avatar updated successfully!')
      setProfile(prev => ({ ...prev, avatar_url: uploadData.url }))
      setIsCropModalOpen(false)
      setSelectedFileSrc(null)
    } catch (error: unknown) {
      console.error('Upload error:', error)
      toast.error(error instanceof Error ? error.message : 'Failed to upload avatar')
    } finally {
      setUploadingAvatar(false)
    }
  }


  const xpPoints = profile.xp_points || 0
  const reputation = profile.reputation || 0
  const level = getLevelFromXP(xpPoints)
  
  const xpProgress = getXPProgress(xpPoints, level)
  const nextLevelXP = getXPForNextLevel(level)

  // Tabs configuration. Faculty profiles display Posts (no Certificates or Overview).
  // Timetable is own-profile only: it belongs to the class the viewer was put in,
  // so it has no meaning on someone else's profile.
  const tabs = isFacultyUser ? [
    { id: 'posts', label: 'Posts' },
    ...(isOwnProfile ? [{ id: 'activity', label: 'Activity' }] : []),
  ] : [
    { id: 'overview', label: 'Overview' },
    { id: 'certificates', label: 'Certificates' },
    ...(isOwnProfile ? [{ id: 'timetable', label: 'Timetable' }] : []),
    ...(isOwnProfile ? [{ id: 'activity', label: 'Activity' }] : []),
  ]

  return (
    <div className="max-w-6xl mx-auto space-y-6">
      {/* Top Header Row */}
      <div className="flex flex-col lg:flex-row gap-6 animate-fade-in lg:items-start lg:justify-center">
        {/* Left Card: Identity */}
        {/* Left Card: Identity */}
        {isAdminOrFaculty ? (
          <div className="bg-card/50 backdrop-blur-sm rounded-3xl border border-[hsl(var(--border)/0.5)] shadow-sm relative flex-1 p-8">
            <div className="flex flex-col md:flex-row gap-8 items-start md:items-center">
              <div className="relative shrink-0 group">
                <div className="w-28 h-28 rounded-full bg-[hsl(var(--background))] flex items-center justify-center text-[hsl(var(--muted-foreground))] text-3xl font-bold border-[4px] border-[hsl(var(--background))] shadow-md overflow-hidden relative">
                  <div className="absolute inset-0 ring-1 ring-inset ring-black/10 dark:ring-white/10 rounded-full z-10" style={{ pointerEvents: 'none' }}></div>
                  {profile.avatar_url ? (
                    <img src={profile.avatar_url} alt="" className="w-full h-full object-cover" />
                  ) : (
                    getInitials(profile.full_name)
                  )}
                </div>
                
                {isOwnProfile && (
                  <label className="absolute inset-0 rounded-full bg-black/50 opacity-0 group-hover:opacity-100 transition-opacity flex flex-col items-center justify-center cursor-pointer z-20">
                    {uploadingAvatar ? (
                      <Loader2 className="w-6 h-6 text-white animate-spin" />
                    ) : (
                      <>
                        <UploadCloud className="w-6 h-6 text-white mb-1" />
                        <span className="text-white text-[10px] font-bold tracking-wider uppercase">Edit</span>
                      </>
                    )}
                    <input type="file" accept="image/*" className="hidden" onChange={handleAvatarFileSelect} disabled={uploadingAvatar} />
                  </label>
                )}
              </div>
              
              <div className="flex-1 w-full flex flex-col items-start text-left">
                <div className="flex flex-col sm:flex-row items-baseline justify-between w-full gap-4">
                  <div>
                    <h1 className="text-3xl font-bold tracking-tight mb-2">{profile.full_name}</h1>
                    <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm text-[hsl(var(--muted-foreground))] font-medium">
                      <span className="flex items-center gap-1.5"><Shield className="w-4 h-4 text-primary" /> {(profile.role === 'admin' || profile.role === 'superadmin') ? (profile.role === 'superadmin' ? 'Super Administrator' : 'System Administrator') : 'Faculty'}</span>
                      <span className="text-[hsl(var(--border))]">•</span>
                      <span className="flex items-center gap-1.5"><Mail className="w-4 h-4 opacity-70" /> {profile.email || `${profile.roll_no}@university.edu`}</span>
                    </div>
                  </div>
                  {isOwnProfile && (
                    <div className="flex items-center gap-2">
                      {profile.role !== 'superadmin' && profile.role !== 'admin' && (
                        <button onClick={() => setIsIdModalOpen(true)} className="px-5 py-2.5 rounded-xl bg-blue-500/10 border border-blue-500/20 hover:bg-blue-500/20 text-blue-600 dark:text-blue-400 text-sm font-semibold transition-colors flex items-center gap-2 shadow-sm">
                          <ScanLine className="w-4 h-4" /> ID Card
                        </button>
                      )}
                      <Link href="/settings" className="px-5 py-2.5 rounded-xl bg-[hsl(var(--card))] border border-[hsl(var(--border))] hover:bg-[hsl(var(--muted))] text-sm font-semibold transition-colors flex items-center gap-2 shadow-sm">
                        <Edit3 className="w-4 h-4" /> Edit Profile
                      </Link>
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        ) : (
          <div className="relative w-full max-w-xl sm:max-w-2xl h-fit py-2 px-1 sm:px-4 bg-transparent border-none shadow-none flex justify-start sm:justify-center">
            <div className="flex flex-row gap-3.5 sm:gap-7 items-start justify-start w-full sm:w-auto">
              
              {/* Avatar Column */}
              <div className="flex flex-col items-center gap-2.5 shrink-0">
                <div className="relative shrink-0 group">
                  <div className="w-25 h-25 sm:w-30 sm:h-30 rounded-full gradient-primary flex items-center justify-center text-white text-2xl sm:text-3xl font-bold border-4 border-[hsl(var(--background))] shadow-md overflow-hidden">
                    {profile.avatar_url ? (
                      <img src={profile.avatar_url} alt="" className="w-full h-full object-cover" />
                    ) : (
                      getInitials(profile.full_name)
                    )}
                  </div>
                  
                  {isOwnProfile && (
                    <label className="absolute inset-0 rounded-full bg-black/50 opacity-0 group-hover:opacity-100 transition-opacity flex flex-col items-center justify-center cursor-pointer">
                      {uploadingAvatar ? (
                        <Loader2 className="w-5.5 h-5.5 text-white animate-spin" />
                      ) : (
                        <>
                          <UploadCloud className="w-5.5 h-5.5 text-white mb-0.5" />
                          <span className="text-white text-[11px] font-bold">Change</span>
                        </>
                      )}
                      <input type="file" accept="image/*" className="hidden" onChange={handleAvatarFileSelect} disabled={uploadingAvatar} />
                    </label>
                  )}
                </div>
                {!isStaff(profile.role) && (
                  <span className="px-2.5 py-0.5 rounded-full bg-blue-500/10 text-blue-500 text-xs font-extrabold flex items-center gap-1 uppercase tracking-wider shadow-sm mt-2.5 sm:mt-1">
                    <Star className="w-3 h-3 fill-current" /> {getStageTitle(level)}
                  </span>
                )}
              </div>

              {/* Bio & Details Row */}
              <div className="flex flex-col text-xs sm:text-sm text-[hsl(var(--foreground))] flex-1 min-w-0 pt-1 sm:pt-0.5">
                
                {/* Full Name Row (Top Level) */}
                <div className="flex items-center flex-wrap gap-2 mb-1">
                  <span className="font-extrabold text-xl sm:text-xl lg:text-2xl tracking-tight truncate flex items-center gap-1.5">
                    {profile.full_name}
                    {profile.is_verified && <VerifiedBadge type={profile.verification_type} iconClassName="w-7 h-7" />}
                  </span>
                  {isOwnProfile && (
                    <button
                      onClick={() => setIsIdModalOpen(true)}
                      className="p-1 hover:bg-[hsl(var(--muted))] rounded-full transition-colors text-[hsl(var(--muted-foreground))] hover:text-[hsl(var(--foreground))]"
                      title="Digital ID Card"
                    >
                      <ScanLine className="w-5 h-5 sm:w-5 sm:h-5 stroke-[2.5]" />
                    </button>
                  )}
                </div>
                
                {/* Username Row */}
                <div className="text-[hsl(var(--foreground))] font-semibold text-sm sm:text-sm lg:text-base mb-2 flex items-center gap-1.5 flex-wrap">
                  {profile.username ? `@${profile.username.toLowerCase()}` : profile.roll_no}
                </div>

                {/* Bio Details */}
                <div className="space-y-0.5 font-medium mb-2.5 last:mb-0 text-[13px] sm:text-sm">
                  {profile.role === 'superadmin' ? (
                    <p className="text-[hsl(var(--foreground))] font-semibold">System Super Administrator</p>
                  ) : profile.role === 'admin' ? (
                    <p className="text-[hsl(var(--foreground))] font-semibold">System Administrator</p>
                  ) : profile.role === 'faculty' ? (
                    <>
                      <p className="text-[hsl(var(--foreground))] font-semibold">
                        {profile.designation ? (
                          <>
                            {capitalizeFirstLetter(profile.designation)}
                            {!(profile.designation || '').toLowerCase().includes('director') && profile.department ? ` · ${getShortDepartment(profile.department)}` : ''}
                          </>
                        ) : (
                          getShortDepartment(profile.department) || 'Faculty'
                        )}
                      </p>
                      {profile.college && (
                        <p className="text-[hsl(var(--foreground))] font-semibold text-xs sm:text-sm">
                          {profile.college}
                        </p>
                      )}
                    </>
                  ) : (
                    <>
                      <p className="text-[hsl(var(--foreground))] font-semibold">
                        {profile.course || 'Course'} · {getShortDepartment(profile.department) || 'Department'}
                      </p>
                      <p className="text-[hsl(var(--muted-foreground))]">
                        {profile.semester ? `Semester ${profile.semester}` : `Year ${profile.year || '1'}`}
                      </p>
                    </>
                  )}
                </div>

                {/* Bio Text */}
                {profile.bio && (
                  <div className="whitespace-pre-wrap text-xs sm:text-sm text-[hsl(var(--foreground))] mb-3 leading-relaxed last:mb-0">
                    {profile.bio}
                  </div>
                )}

                {/* Social Links inside Bio */}
                {(profile.instagram_url || profile.linkedin_url || profile.github_url) && (
                  <div className="flex items-center gap-2 sm:gap-2.5 mb-1 last:mb-0">
                    {profile.instagram_url && (
                      <a href={profile.instagram_url} target="_blank" rel="noreferrer" className="w-7.5 h-7.5 sm:w-8 sm:h-8 rounded-full bg-pink-500/10 flex items-center justify-center text-pink-500 hover:bg-pink-500/20 hover:scale-110 transition-all shadow-sm">
                        <Instagram className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                      </a>
                    )}
                    {profile.linkedin_url && (
                      <a href={profile.linkedin_url} target="_blank" rel="noreferrer" className="w-7.5 h-7.5 sm:w-8 sm:h-8 rounded-full bg-blue-500/10 flex items-center justify-center text-blue-500 hover:bg-blue-500/20 hover:scale-110 transition-all shadow-sm">
                        <Linkedin className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                      </a>
                    )}
                    {profile.github_url && (
                      <a href={profile.github_url} target="_blank" rel="noreferrer" className="w-7.5 h-7.5 sm:w-8 sm:h-8 rounded-full bg-[hsl(var(--foreground))]/10 flex items-center justify-center text-[hsl(var(--foreground))] hover:bg-[hsl(var(--foreground))]/20 hover:scale-110 transition-all shadow-sm">
                        <Github className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                      </a>
                    )}
                  </div>
                )}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Quick Stats Row */}
      {isAdminOrFaculty && (
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-5 animate-fade-in stagger-1" style={{ opacity: 0 }}>
          <AdminStatBox icon={Shield} title="System Role" value={<span className="capitalize">{profile.role}</span>} />
          <AdminStatBox 
            icon={(profile.role === 'admin' || profile.role === 'superadmin') ? Building : BookOpen} 
            title={(profile.role === 'admin' || profile.role === 'superadmin') ? 'Organization' : 'Department'} 
            value={(profile.role === 'admin' || profile.role === 'superadmin') ? 'Gateway Education' : (getShortDepartment(profile.department) || 'Administration')} 
          />
          <AdminStatBox icon={Newspaper} title="Announcements" value={stats.postsCount} />
          <AdminStatBox icon={Activity} title="Status" value={<span className="text-emerald-500">Active</span>} />
        </div>
      )}

      {/* Tabs */}
      <div className="flex justify-center overflow-x-auto gap-8 pb-0 scrollbar-none animate-fade-in border-b border-[hsl(var(--border)/0.4)]">
        {tabs.map(tab => {
          const tabId = tab.id as any
          return (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tabId)}
              className={cn(
                "pb-3 text-sm font-extrabold transition-all relative whitespace-nowrap cursor-pointer",
                activeTab === tabId
                  ? "text-blue-600 dark:text-blue-400"
                  : "text-[hsl(var(--muted-foreground))] hover:text-[hsl(var(--foreground))]"
              )}
            >
              {tab.label}
              {activeTab === tabId && (
                <div className="absolute bottom-0 left-0 right-0 h-0.5 bg-blue-600 dark:bg-blue-400 rounded-t-full" />
              )}
            </button>
          )
        })}
      </div>

      {/* Tab Content */}
      <div className="animate-fade-in">
        {activeTab === 'posts' ? (
          <FacultyPostsTab
            facultyId={profile.id}
            isOwnProfile={isOwnProfile}
            facultyName={profile.full_name || 'Faculty'}
          />
        ) : activeTab === 'certificates' ? (
          <CertificatesTab userId={profile.id} isOwnProfile={isOwnProfile} />
        ) : activeTab === 'timetable' && isOwnProfile ? (
          <TimetableTab />
        ) : activeTab === 'activity' && isOwnProfile ? (
          <div className="max-w-2xl mx-auto space-y-4">
            <h3 className="text-sm font-bold ml-2 text-[hsl(var(--muted-foreground))] uppercase tracking-wider">Activity Log</h3>
            
            {activitiesLoading ? (
              <div className="space-y-3">
                {Array.from({ length: 4 }).map((_, i) => (
                  <div key={i} className="h-16 rounded-2xl bg-[hsl(var(--muted))] animate-pulse" />
                ))}
              </div>
            ) : activities.length === 0 ? (
              <div className="p-8 rounded-2xl border border-dashed border-[hsl(var(--border))] text-center bg-card">
                <Activity className="w-8 h-8 text-[hsl(var(--muted-foreground))] mx-auto mb-3" />
                <p className="text-sm font-semibold text-[hsl(var(--foreground))]">No recent activity</p>
                <p className="text-xs text-[hsl(var(--muted-foreground))] mt-1">Activities will appear here as you participate in events, earn XP, and gain Campus Coins.</p>
              </div>
            ) : (
              <div className="space-y-3">
                {activities.map((item: any) => {
                  const isXP = item.type === 'xp'
                  const isCC = item.type === 'cc'
                  const isEvent = item.type === 'event'
                  
                  let icon = Calendar
                  let iconClass = 'bg-blue-500/10 text-blue-500'
                  let badgeText = ''
                  let badgeClass = ''

                  if (isXP) {
                    icon = Trophy
                    iconClass = 'bg-amber-500/10 text-amber-500'
                    const isPositive = item.amount >= 0
                    badgeText = `${isPositive ? '+' : ''}${item.amount} XP`
                    badgeClass = isPositive ? 'text-emerald-600 dark:text-emerald-400 font-extrabold' : 'text-red-600 dark:text-red-400 font-extrabold'
                  } else if (isCC) {
                    icon = Coins
                    iconClass = 'bg-purple-500/10 text-purple-500'
                    const isPositive = item.amount >= 0
                    badgeText = `${isPositive ? '+' : ''}${item.amount} CC`
                    badgeClass = isPositive ? 'text-emerald-600 dark:text-emerald-400 font-extrabold' : 'text-red-600 dark:text-red-400 font-extrabold'
                  } else {
                    icon = Calendar
                    iconClass = 'bg-blue-500/10 text-blue-500'
                    badgeText = 'Event'
                    badgeClass = 'bg-blue-500/10 text-blue-600 dark:text-blue-400'
                  }

                  const IconComponent = icon

                  return (
                    <div key={item.id} className="flex items-center justify-between p-3.5 rounded-2xl bg-card border border-[hsl(var(--border)/0.5)] shadow-sm hover:translate-x-0.5 transition-transform">
                      <div className="flex items-center gap-3 min-w-0">
                        <div className={cn("w-9 h-9 rounded-xl flex items-center justify-center shrink-0", iconClass)}>
                          <IconComponent className="w-4.5 h-4.5" />
                        </div>
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-[hsl(var(--foreground))] truncate leading-snug">
                            {item.title}
                          </p>
                          <p className="text-[10px] text-[hsl(var(--muted-foreground))] mt-0.5 font-medium">
                            {formatISTDateTime(item.date, {
                              month: 'short',
                              day: 'numeric',
                              hour: '2-digit',
                              minute: '2-digit'
                            })}
                          </p>
                        </div>
                      </div>
                      {badgeText && (
                        <span className={cn("text-xs font-black px-2.5 py-1 rounded-full shrink-0", badgeClass)}>
                          {badgeText}
                        </span>
                      )}
                    </div>
                  )
                })}
              </div>
            )}
          </div>
        ) : isAdminOrFaculty ? (
          <div className="grid grid-cols-1 gap-6">
            <div className="space-y-6">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                <div className="md:col-span-2 bg-card rounded-3xl p-8 border border-[hsl(var(--border)/0.5)] shadow-sm">
                  <h3 className="text-lg font-bold tracking-tight text-[hsl(var(--foreground))] mb-4 flex items-center gap-2">
                    <User className="w-5 h-5 text-primary" /> About
                  </h3>
                  <p className="text-[15px] text-[hsl(var(--muted-foreground))] leading-relaxed">
                    {profile.bio || "Experienced professional focused on fostering academic excellence and driving institutional growth through effective leadership."}
                  </p>
                </div>

                <div className="bg-card rounded-3xl p-8 border border-[hsl(var(--border)/0.5)] shadow-sm">
                  <h3 className="text-lg font-bold tracking-tight text-[hsl(var(--foreground))] mb-4 flex items-center gap-2">
                    <Star className="w-5 h-5 text-primary" /> Core Competencies
                  </h3>
                  <div className="flex flex-wrap gap-2">
                    {(profile.skills && profile.skills.length > 0 ? profile.skills : ['Administration', 'Strategic Planning', 'Leadership', 'Team Management', 'Academic Advising']).map((skill: string) => (
                      <span key={skill} className="px-3.5 py-1.5 rounded-lg bg-[hsl(var(--muted))] text-[hsl(var(--foreground))] text-sm font-medium border border-[hsl(var(--border)/0.5)] hover:bg-primary/5 hover:border-primary/20 hover:text-primary transition-all cursor-default">
                        {skill}
                      </span>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          </div>
        ) : (
          <PortfolioTab
            portfolio={portfolio}
            loading={portfolioLoading}
            isOwnProfile={isOwnProfile}
            profile={profile}
            badges={badges}
            actualRank={actualRank}
            totalUsers={totalUsers}
            level={level}
            xpPoints={xpPoints}
            nextLevelXP={nextLevelXP}
            xpProgress={xpProgress}
            stats={stats}
          />
        )}
      </div>

      {/* Edit Dialog */}
      <Modal isOpen={editing} onClose={() => setEditing(false)} title="Edit Profile" maxWidth="max-w-md">
        <form onSubmit={handleSave} className="space-y-4">
          {!isStaff(profile.role) ? (
            <>
              <div>
                <label className="block text-sm font-medium mb-1.5 text-[hsl(var(--muted-foreground))] flex items-center justify-between">
                  Roll No
                  {profile.roll_no_updated && <span className="text-xs text-amber-500 font-semibold bg-amber-500/10 px-2 py-0.5 rounded-full">Locked</span>}
                </label>
                <input 
                  name="roll_no"
                  defaultValue={profile.roll_no}
                  disabled={profile.roll_no_updated || false}
                  required
                  placeholder="e.g. 24010001903 or GE/2026/417"
                  title={profile.roll_no_updated ? "You have already changed your Roll No once." : "You can only change this once!"}
                  className={cn(
                    "w-full px-3 py-2 rounded-xl border border-transparent outline-none transition-all text-sm",
                    profile.roll_no_updated 
                      ? "bg-[hsl(var(--muted)/0.5)] text-[hsl(var(--muted-foreground))] cursor-not-allowed" 
                      : "bg-[hsl(var(--muted))] focus:border-[hsl(var(--ring)/0.5)] focus:ring-2 focus:ring-[hsl(var(--ring)/0.5)]"
                  )} 
                />
                {!profile.roll_no_updated && (
                  <p className="text-xs text-[hsl(var(--muted-foreground))] mt-1.5 flex items-center gap-1">
                    <Shield className="w-3 h-3 text-amber-500" /> You can only change your Roll No once.
                  </p>
                )}
              </div>
              <div>
                <label className="block text-sm font-medium mb-1.5 text-[hsl(var(--muted-foreground))] flex items-center justify-between">
                  Batch
                  {profile.batch_updated && <span className="text-xs text-amber-500 font-semibold bg-amber-500/10 px-2 py-0.5 rounded-full">Locked</span>}
                </label>
                <select
                  name="batch"
                  value={selectedBatch}
                  onChange={(e) => setSelectedBatch(e.target.value)}
                  disabled={profile.batch_updated || false}
                  required
                  title={profile.batch_updated ? "You have already changed your Batch once." : "You can only change this once!"}
                  className={cn(
                    "w-full px-3 py-2 rounded-xl border border-transparent outline-none transition-all text-sm font-medium",
                    profile.batch_updated
                      ? "bg-[hsl(var(--muted)/0.5)] text-[hsl(var(--muted-foreground))] cursor-not-allowed"
                      : "bg-[hsl(var(--muted))] focus:border-[hsl(var(--ring)/0.5)] focus:ring-2 focus:ring-[hsl(var(--ring)/0.5)]"
                  )}
                >
                  <option value="">Select Batch...</option>
                  {/* Their own value stays selectable even if an admin dropped it from the list. */}
                  {profile.batch && !batchOptions.includes(profile.batch) && (
                    <option value={profile.batch}>{profile.batch}</option>
                  )}
                  {batchOptions.map(b => <option key={b} value={b}>{b}</option>)}
                </select>
                {!profile.batch_updated && (
                  <p className="text-xs text-[hsl(var(--muted-foreground))] mt-1.5 flex items-center gap-1">
                    <Shield className="w-3 h-3 text-amber-500" /> You can only change your Batch once.
                  </p>
                )}
              </div>
            </>
          ) : (
            <>
              <input type="hidden" name="roll_no" value={profile.roll_no || ''} />
              <input type="hidden" name="batch" value={profile.batch || ''} />
            </>
          )}
          <div>
            <label className="block text-sm font-medium mb-1.5 text-[hsl(var(--muted-foreground))]">Full Name</label>
            <input name="full_name" defaultValue={profile.full_name} required placeholder="Your full name, as on college records" className="w-full px-3 py-2 rounded-xl bg-[hsl(var(--muted))] border border-transparent focus:border-[hsl(var(--ring)/0.5)] focus:ring-2 focus:ring-[hsl(var(--ring)/0.5)] outline-none transition-all text-sm" />
          </div>
          <div>
            <label className="block text-sm font-medium mb-1.5 text-[hsl(var(--muted-foreground))]">Username</label>
            <div className="relative">
              <span className="absolute left-3 top-2 text-[hsl(var(--muted-foreground))] font-medium">@</span>
              <input 
                name="username" 
                defaultValue={(profile.username || '').toLowerCase()} 
                required 
                pattern="^[a-z0-9_.]{3,20}$" 
                title="Username must be 3-20 characters long and contain only lowercase letters, numbers, underscores, and dots." 
                onInput={(e) => { e.currentTarget.value = e.currentTarget.value.toLowerCase() }}
                onChange={(e) => { e.currentTarget.value = e.currentTarget.value.toLowerCase() }}
                className="w-full pl-8 pr-3 py-2 rounded-xl bg-[hsl(var(--muted))] border border-transparent focus:border-[hsl(var(--ring)/0.5)] focus:ring-2 focus:ring-[hsl(var(--ring)/0.5)] outline-none transition-all text-sm" 
                placeholder="your_username" 
              />
            </div>
            <p className="text-xs text-[hsl(var(--muted-foreground))] mt-1">Must be unique, 3-20 characters (lowercase letters, numbers, _, .).</p>
          </div>
          <div>
            <label className="block text-sm font-medium mb-1.5 text-[hsl(var(--muted-foreground))]">Bio</label>
            <textarea name="bio" defaultValue={profile.bio || ''} rows={3} placeholder="A line or two about yourself — what you study, what you're into." className="w-full px-3 py-2 rounded-xl bg-[hsl(var(--muted))] border border-transparent focus:border-[hsl(var(--ring)/0.5)] focus:ring-2 focus:ring-[hsl(var(--ring)/0.5)] outline-none transition-all text-sm resize-none" />
          </div>
          {profile.role === 'faculty' && (
            <div>
              <label className="block text-sm font-medium mb-1.5 text-[hsl(var(--muted-foreground))]">Designation</label>
              <input name="designation" placeholder="e.g. Assistant Professor" defaultValue={profile.designation || ''} required className="w-full px-3 py-2 rounded-xl bg-[hsl(var(--muted))] border border-transparent focus:border-[hsl(var(--ring)/0.5)] focus:ring-2 focus:ring-[hsl(var(--ring)/0.5)] outline-none transition-all text-sm font-medium" />
            </div>
          )}

          <div>
            <label className="block text-sm font-medium mb-1.5 text-[hsl(var(--muted-foreground))] flex items-center justify-between">
              College
              {profile.college_updated && <span className="text-xs text-amber-500 font-semibold bg-amber-500/10 px-2 py-0.5 rounded-full">Locked</span>}
            </label>
            {profile.college_updated ? (
              <div className="w-full px-3 py-2 rounded-xl bg-[hsl(var(--muted)/0.5)] text-[hsl(var(--muted-foreground))] text-sm cursor-not-allowed border border-transparent font-medium">
                {profile.college || 'N/A'}
                <input type="hidden" name="college" value={profile.college || ''} />
              </div>
            ) : (
              <div className="relative">
                <select 
                  name="college" 
                  value={selectedCollege} 
                  onChange={(e) => {
                    setSelectedCollege(e.target.value)
                    setSelectedDepartment('')
                    setSelectedCourse('')
                  }}
                  required 
                  className="w-full px-3 py-2 rounded-xl bg-[hsl(var(--muted))] border border-transparent focus:border-[hsl(var(--ring)/0.5)] focus:ring-2 focus:ring-[hsl(var(--ring)/0.5)] outline-none transition-all text-sm appearance-none font-medium text-[hsl(var(--foreground))]"
                >
                  <option value="" className="bg-[hsl(var(--card))]">Select College...</option>
                  <option value="Gateway Institute of Engineering & Technology (GIET)" className="bg-[hsl(var(--card))]">Gateway Institute of Engineering & Technology (GIET)</option>
                  <option value="Gateway College of Architecture (GCAD)" className="bg-[hsl(var(--card))]">Gateway College of Architecture (GCAD)</option>
                  <option value="Gateway College of Pharmacy (GCP)" className="bg-[hsl(var(--card))]">Gateway College of Pharmacy (GCP)</option>
                  <option value="Bhagwan Mahavir Institute of Engineering & Technology (BMIET)" className="bg-[hsl(var(--card))]">Bhagwan Mahavir Institute of Engineering & Technology (BMIET)</option>
                </select>
                <span className="absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none text-[hsl(var(--muted-foreground))] text-[10px]">▼</span>
              </div>
            )}
            {!profile.college_updated && (
              <p className="text-xs text-[hsl(var(--muted-foreground))] mt-1.5 flex items-center gap-1">
                <Shield className="w-3 h-3 text-amber-500" /> You can only choose your college once.
              </p>
            )}
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {/* Hidden Domain Input (legacy compatibility) */}
            <input type="hidden" name="domain" value={profile.domain || ''} />

            <div className={(profile.role === 'admin' || profile.role === 'superadmin') ? "col-span-2" : "col-span-2 sm:col-span-1"}>
              <label className="block text-sm font-medium mb-1.5 text-[hsl(var(--muted-foreground))]">{(profile.role === 'admin' || profile.role === 'superadmin') ? 'Organization' : 'Department'}</label>
              {(profile.role === 'admin' || profile.role === 'superadmin') ? (
                <input name="department" placeholder="e.g. Gateway Education" defaultValue={profile.department || ''} className="w-full px-3 py-2 rounded-xl bg-[hsl(var(--muted))] border border-transparent focus:border-[hsl(var(--ring)/0.5)] focus:ring-2 focus:ring-[hsl(var(--ring)/0.5)] outline-none transition-all text-sm" />
              ) : (
                <div className="relative">
                  <select 
                    name="department" 
                    value={selectedDepartment}
                    onChange={(e) => {
                      setSelectedDepartment(e.target.value)
                      setSelectedCourse('')
                    }}
                    required
                    className="w-full px-3 py-2 rounded-xl bg-[hsl(var(--muted))] border border-transparent focus:border-[hsl(var(--ring)/0.5)] focus:ring-2 focus:ring-[hsl(var(--ring)/0.5)] outline-none transition-all text-sm appearance-none font-medium text-[hsl(var(--foreground))]"
                  >
                    <option value="" className="bg-[hsl(var(--card))]">Select Department...</option>
                    {availableDepts.map(d => (
                      <option key={d} value={d} className="bg-[hsl(var(--card))]">{d}</option>
                    ))}
                  </select>
                  <span className="absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none text-[hsl(var(--muted-foreground))] text-[10px]">▼</span>
                </div>
              )}
            </div>

            {!isStaff(profile.role) && (
              <div className="col-span-2 sm:col-span-1">
                <label className="block text-sm font-medium mb-1.5 text-[hsl(var(--muted-foreground))]">Course</label>
                <div className="relative">
                  <select 
                    name="course" 
                    value={selectedCourse}
                    onChange={(e) => setSelectedCourse(e.target.value)}
                    required
                    className="w-full px-3 py-2 rounded-xl bg-[hsl(var(--muted))] border border-transparent focus:border-[hsl(var(--ring)/0.5)] focus:ring-2 focus:ring-[hsl(var(--ring)/0.5)] outline-none transition-all text-sm appearance-none font-medium text-[hsl(var(--foreground))]"
                  >
                    <option value="" className="bg-[hsl(var(--card))]">Select Course...</option>
                    {availableCourses.map((c: string) => (
                      <option key={c} value={c} className="bg-[hsl(var(--card))]">{c}</option>
                    ))}
                  </select>
                  <span className="absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none text-[hsl(var(--muted-foreground))] text-[10px]">▼</span>
                </div>
              </div>
            )}
          </div>
          {!isStaff(profile.role) && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium mb-1.5 text-[hsl(var(--muted-foreground))]">Year</label>
                <select name="year" defaultValue={profile.year || ''} className="w-full px-3 py-2 rounded-xl bg-[hsl(var(--muted))] border border-transparent focus:border-[hsl(var(--ring)/0.5)] focus:ring-2 focus:ring-[hsl(var(--ring)/0.5)] outline-none transition-all text-sm">
                  <option value="">Select...</option>
                  <option value="1">1</option>
                  <option value="2">2</option>
                  <option value="3">3</option>
                  <option value="4">4</option>
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium mb-1.5 text-[hsl(var(--muted-foreground))]">Semester</label>
                <input name="semester" type="number" min={1} max={8} defaultValue={profile.semester || ''} placeholder="1-8" className="w-full px-3 py-2 rounded-xl bg-[hsl(var(--muted))] border border-transparent focus:border-[hsl(var(--ring)/0.5)] focus:ring-2 focus:ring-[hsl(var(--ring)/0.5)] outline-none transition-all text-sm" />
              </div>
            </div>
          )}
          <div>
            <label className="block text-sm font-medium mb-1.5 text-[hsl(var(--muted-foreground))] flex items-center justify-between">
              Email Address
              <span className="text-xs text-amber-500 font-semibold bg-amber-500/10 px-2 py-0.5 rounded-full">Locked</span>
            </label>
            <input name="email" type="email" defaultValue={profile.email || ''} disabled title="You cannot change your email address after registration." className="w-full px-3 py-2 rounded-xl border border-transparent outline-none transition-all text-sm bg-[hsl(var(--muted)/0.5)] text-[hsl(var(--muted-foreground))] cursor-not-allowed" />
          </div>
          <div>
            <label className="block text-sm font-medium mb-1.5 text-[hsl(var(--muted-foreground))] flex items-center justify-between">
              Mobile Number
              <span className="text-xs text-amber-500 font-semibold bg-amber-500/10 px-2 py-0.5 rounded-full">Locked</span>
            </label>
            <input name="phone" defaultValue={profile.phone || ''} disabled title="You cannot change your mobile number after registration." className="w-full px-3 py-2 rounded-xl border border-transparent outline-none transition-all text-sm bg-[hsl(var(--muted)/0.5)] text-[hsl(var(--muted-foreground))] cursor-not-allowed" />
          </div>
          <div>
            <label className="block text-sm font-medium mb-1.5 text-[hsl(var(--muted-foreground))]">Skills (comma separated)</label>
            <input name="skills" defaultValue={profile.skills?.join(', ') || ''} placeholder="e.g. Python, Figma, Public Speaking" className="w-full px-3 py-2 rounded-xl bg-[hsl(var(--muted))] border border-transparent focus:border-[hsl(var(--ring)/0.5)] focus:ring-2 focus:ring-[hsl(var(--ring)/0.5)] outline-none transition-all text-sm" />
          </div>

          <div className="pt-4 border-t border-[hsl(var(--border))] mt-4">
            <p className="text-sm font-bold text-[hsl(var(--foreground))] mb-3">Social Links (Optional)</p>
            <div className="space-y-3">
              <div>
                <label className="block text-xs font-medium mb-1.5 text-[hsl(var(--muted-foreground))]">Instagram URL</label>
                <input name="instagram_url" type="url" placeholder="https://instagram.com/..." defaultValue={profile.instagram_url || ''} className="w-full px-3 py-2 rounded-xl bg-[hsl(var(--muted))] border border-transparent focus:border-[hsl(var(--ring)/0.5)] focus:ring-2 focus:ring-[hsl(var(--ring)/0.5)] outline-none transition-all text-sm" />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1.5 text-[hsl(var(--muted-foreground))]">LinkedIn URL</label>
                <input name="linkedin_url" type="url" placeholder="https://linkedin.com/in/..." defaultValue={profile.linkedin_url || ''} className="w-full px-3 py-2 rounded-xl bg-[hsl(var(--muted))] border border-transparent focus:border-[hsl(var(--ring)/0.5)] focus:ring-2 focus:ring-[hsl(var(--ring)/0.5)] outline-none transition-all text-sm" />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1.5 text-[hsl(var(--muted-foreground))]">GitHub URL</label>
                <input name="github_url" type="url" placeholder="https://github.com/..." defaultValue={profile.github_url || ''} className="w-full px-3 py-2 rounded-xl bg-[hsl(var(--muted))] border border-transparent focus:border-[hsl(var(--ring)/0.5)] focus:ring-2 focus:ring-[hsl(var(--ring)/0.5)] outline-none transition-all text-sm" />
              </div>
            </div>
          </div>

          <div className="pt-4 border-t border-[hsl(var(--border))] mt-4">
            <button type="submit" className="w-full py-2.5 rounded-xl gradient-primary text-white font-medium text-sm flex items-center justify-center gap-2 shadow-md hover:shadow-lg transition-all card-hover">
              <Save className="w-4 h-4" />
              Save Changes
            </button>
          </div>
        </form>
      </Modal>

      {/* Digital ID Modal */}
      <Modal isOpen={isIdModalOpen} onClose={() => setIsIdModalOpen(false)} maxWidth="max-w-sm" transparent>
        <DigitalIDCard profile={profile} />
      </Modal>

      {/* Avatar Crop & Edit Modal (Instagram Style) */}
      <AvatarCropModal
        isOpen={isCropModalOpen}
        imageSrc={selectedFileSrc}
        onClose={() => {
          setIsCropModalOpen(false)
          setSelectedFileSrc(null)
        }}
        onCropComplete={handleCroppedAvatarUpload}
        isUploading={uploadingAvatar}
      />

    </div>
  )
}

// ─── Portfolio Tab Component ────────────────────────────────────────

function PortfolioTab({
  portfolio, loading, isOwnProfile, profile, badges, onAddCertificate, actualRank, totalUsers, level, xpPoints, nextLevelXP, xpProgress, stats
}: any) {
  if (loading) {
    return (
      <div className="space-y-3.5 max-w-xl sm:max-w-2xl mx-auto">
        {Array.from({ length: 3 }).map((_, i) => (
          <div key={i} className="h-28 rounded-2xl bg-[hsl(var(--muted))] animate-pulse" />
        ))}
      </div>
    )
  }

  return (
    <div className="space-y-3.5 animate-fade-in flex flex-col items-center w-full max-w-xl sm:max-w-2xl mx-auto">
      {/* Rank Card in Overview Section */}
      {!isStaff(profile.role) && (
        <div className="w-full flex justify-center">
          <RankCard
            isOwnProfile={isOwnProfile}
            actualRank={actualRank}
            totalUsers={totalUsers}
            level={level}
            xpPoints={xpPoints}
            nextLevelXP={nextLevelXP}
            xpProgress={xpProgress}
          />
        </div>
      )}

      {/* Portfolio Stats - Reduced by 1.5x */}
      <div className="grid grid-cols-3 gap-3 sm:gap-4 w-full mx-auto">
        {isStaff(profile.role) ? (
          <StatBox icon={Newspaper} title="Posts Published" value={stats.postsCount || 0} iconColor="text-emerald-500" bg="bg-emerald-500/10" />
        ) : (
          <StatBox icon={Award} title="XP Points" value={profile?.xp_points || 0} iconColor="text-amber-500" bg="bg-amber-500/10" />
        )}
        <StatBox icon={Users} title="Clubs Joined" value={portfolio?.clubs?.length || 0} iconColor="text-purple-500" bg="bg-purple-500/10" />
        <StatBox icon={Calendar} title="Events Attended" value={portfolio?.events?.length || 0} iconColor="text-blue-500" bg="bg-blue-500/10" />
      </div>

      {/* Badges - Reduced Card */}
      <div className="glass rounded-2xl p-3.5 sm:p-5 relative overflow-hidden group flex flex-col w-full mx-auto shadow-sm border border-[hsl(var(--border)/0.5)]">
        <div className="absolute -right-10 -top-10 w-36 h-36 bg-amber-500/10 rounded-full blur-2xl group-hover:bg-amber-500/20 transition-colors pointer-events-none"></div>
        <h3 className="font-extrabold text-[hsl(var(--foreground))] text-xs sm:text-sm mb-3 flex items-center gap-2 relative z-10">
          <div className="w-7 h-7 rounded-lg bg-amber-500/10 flex items-center justify-center text-amber-500 shrink-0 shadow-sm">
            <Trophy className="w-3.5 h-3.5" />
          </div>
          Achievements
        </h3>
        <div className="flex flex-wrap gap-2 relative z-10">
          {badges?.length > 0 ? badges.map((badge: any, i: number) => (
            <div key={i} className="flex items-center gap-2 pr-2.5 pl-1.5 py-1 rounded-lg bg-[hsl(var(--card))] border border-[hsl(var(--border))] shadow-sm hover:-translate-y-0.5 transition-all cursor-default">
              <div className="w-6 h-6 rounded-md bg-[hsl(var(--muted))] flex items-center justify-center text-xs">
                {badge.badges?.icon_url || '🏅'}
              </div>
              <span className="text-[11px] font-bold text-[hsl(var(--foreground))]">{badge.badges?.name}</span>
            </div>
          )) : (
            <div className="w-full p-4 sm:p-5 rounded-xl border border-dashed border-[hsl(var(--border)/0.7)] text-center">
              <p className="text-xs font-medium text-[hsl(var(--muted-foreground))]">Earn badges through campus engagement</p>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

// ─── Helper Components ──────────────────────────────────────────────

function StatBox({ icon: Icon, title, value, iconColor, bg }: { icon: any, title: string, value: string | number, iconColor: string, bg: string }) {
  return (
    <div className="glass rounded-2xl p-2 sm:p-3.5 flex flex-col sm:flex-row items-center justify-center sm:justify-start text-center sm:text-left gap-1 sm:gap-3.5 aspect-square sm:aspect-auto hover:-translate-y-0.5 transition-all duration-300 border border-[hsl(var(--border)/0.5)] w-full shadow-sm">
      <div className={cn("w-9 h-9 sm:w-11 sm:h-11 rounded-xl sm:rounded-2xl flex items-center justify-center shrink-0 shadow-sm mb-0.5 sm:mb-0", bg, iconColor)}>
        <Icon className="w-4.5 h-4.5 sm:w-5.5 sm:h-5.5" />
      </div>
      <div className="flex flex-col items-center sm:items-start min-w-0">
        <p className="text-base sm:text-xl font-black leading-none text-[hsl(var(--foreground))] tabular-nums mb-0.5 sm:mb-1">{value}</p>
        <p className="text-[8px] sm:text-[10.5px] text-[hsl(var(--muted-foreground))] uppercase tracking-wider font-extrabold leading-[1.15] sm:leading-tight line-clamp-2 sm:truncate">
          {title}
        </p>
      </div>
    </div>
  )
}

function AdminStatBox({ icon: Icon, title, value }: { icon: any, title: string, value: React.ReactNode }) {
  return (
    <div className="bg-card rounded-2xl p-6 flex flex-col justify-center border border-[hsl(var(--border)/0.6)] shadow-sm hover:shadow-md hover:-translate-y-1 transition-all">
      <div className="flex items-center gap-3 mb-3">
        <div className="p-2 rounded-xl bg-primary/10 text-primary">
          <Icon className="w-4 h-4" />
        </div>
        <p className="text-xs text-[hsl(var(--muted-foreground))] font-semibold">{title}</p>
      </div>
      <p className="text-2xl font-bold tracking-tight text-[hsl(var(--foreground))]">{value}</p>
    </div>
  )
}

// ─── Custom Icons ───────────────────────────────────────────────────

function Instagram(props: React.SVGProps<SVGSVGElement>) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width="24"
      height="24"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      {...props}
    >
      <rect width="20" height="20" x="2" y="2" rx="5" ry="5" />
      <path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z" />
      <line x1="17.5" x2="17.51" y1="6.5" y2="6.5" />
    </svg>
  );
}

function Linkedin(props: React.SVGProps<SVGSVGElement>) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width="24"
      height="24"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      {...props}
    >
      <path d="M16 8a6 6 0 0 1 6 6v7h-4v-7a2 2 0 0 0-2-2 2 2 0 0 0-2 2v7h-4v-7a6 6 0 0 1 6-6z" />
      <rect width="4" height="12" x="2" y="9" />
      <circle cx="4" cy="4" r="2" />
    </svg>
  );
}

function Github(props: React.SVGProps<SVGSVGElement>) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width="24"
      height="24"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      {...props}
    >
      <path d="M15 22v-4a4.8 4.8 0 0 0-1-3.5c3 0 6-2 6-5.5.08-1.25-.27-2.48-1-3.5.28-1.15.28-2.35 0-3.5 0 0-1 0-3 1.5-2.64-.5-5.36-.5-8 0C6 2 5 2 5 2c-.3 1.15-.3 2.35 0 3.5A5.403 5.403 0 0 0 4 9c0 3.5 3 5.5 6 5.5-.39.49-.68 1.05-.85 1.65-.17.6-.22 1.23-.15 1.85v4" />
      <path d="M9 18c-4.51 2-5-2-7-2" />
    </svg>
  );
}
