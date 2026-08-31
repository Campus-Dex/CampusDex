'use client'

import { useState, useEffect } from 'react'
import { useTheme } from 'next-themes'
import { signOut, changePassword } from '@/actions/auth'
import { updateProfile, uploadAvatar, updatePhone } from '@/actions/profile'
import { fetchBatchNames } from '@/actions/batches'
import { createClient } from '@/lib/supabase/client'
import { useSessionProfile } from '@/providers/session-provider'
import { DashboardContainer } from '@/components/ui/dashboard-container'
import { Settings, Moon, Sun, Monitor, Bell, Shield, LogOut, Check, ChevronRight, User, ChevronDown, Loader2, UploadCloud, ArrowLeft, KeyRound, Eye, EyeOff, Lock, LifeBuoy, Phone } from 'lucide-react'
import Link from 'next/link'
import { cn, getInitials } from '@/lib/utils'
import { toast } from 'sonner'
import { DEPARTMENTS, COLLEGE_DEPARTMENTS_COURSES, resolveCollegeKey } from '@/lib/constants'
import { PasswordStrengthMeter } from '@/components/ui/password-strength'
import { evaluatePasswordStrength } from '@/lib/password-validator'

type TabId = 'account' | 'appearance' | 'notifications' | 'security' | 'privacy'

export function SettingsView({ userRole }: { userRole: string | null }) {
  const sessionProfile = useSessionProfile()
  const { theme, setTheme } = useTheme()
  const [mounted, setMounted] = useState(false)
  const [notifications, setNotifications] = useState(true)
  const [emailAlerts, setEmailAlerts] = useState(true)
  const [publicProfile, setPublicProfile] = useState(true)

  // Tab navigation state
  const [activeTab, setActiveTab] = useState<TabId>('account')
  const [viewingTabMobile, setViewingTabMobile] = useState(false)

  // Account settings states
  const [profile, setProfile] = useState<any | null>(null)
  const [profileLoading, setProfileLoading] = useState(true)
  const [uploadingAvatar, setUploadingAvatar] = useState(false)
  const [savingProfile, setSavingProfile] = useState(false)

  const [selectedCollege, setSelectedCollege] = useState<string>('')
  const [selectedDepartment, setSelectedDepartment] = useState<string>('')
  const [selectedCourse, setSelectedCourse] = useState<string>('')
  const [selectedBatch, setSelectedBatch] = useState<string>('')
  const [batchOptions, setBatchOptions] = useState<string[]>([])

  const [showPhoneForm, setShowPhoneForm] = useState(false)
  const [phoneValue, setPhoneValue] = useState('')
  const [savingPhone, setSavingPhone] = useState(false)

  const [changingPassword, setChangingPassword] = useState(false)
  const [showPasswordForm, setShowPasswordForm] = useState(false)
  const [showCurrentPw, setShowCurrentPw] = useState(false)
  const [showNewPw, setShowNewPw] = useState(false)
  const [showConfirmPw, setShowConfirmPw] = useState(false)
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')

  const collegeKey = resolveCollegeKey(selectedCollege)
  const availableDepts = collegeKey ? Object.keys(COLLEGE_DEPARTMENTS_COURSES[collegeKey] || {}) : []
  const availableCourses = collegeKey && selectedDepartment ? (COLLEGE_DEPARTMENTS_COURSES[collegeKey] as any)[selectedDepartment] || [] : []

  const isFaculty = profile?.role === 'faculty' || userRole === 'faculty'
  const deptOptions = [...availableDepts]
  if (isFaculty) {
    const ashc = 'Applied Science & Humanities Cell (ASHC)'
    if (!deptOptions.includes(ashc)) {
      deptOptions.push(ashc)
    }
  }
  if (selectedDepartment && !deptOptions.includes(selectedDepartment)) {
    deptOptions.push(selectedDepartment)
  }

  // The shell already resolved this profile server-side, so the page paints
  // populated instead of spending two round trips (auth + profile) on mount.
  useEffect(() => {
    setMounted(true)
    if (sessionProfile) {
      setProfile(sessionProfile)
      setSelectedCollege(sessionProfile.college || '')
      setSelectedDepartment(sessionProfile.department || '')
      setSelectedCourse(sessionProfile.course || '')
      setSelectedBatch(sessionProfile.batch || '')
    }
    setProfileLoading(false)
  }, [sessionProfile])

  // Batch names an admin has published, so students pick instead of typing.
  useEffect(() => {
    fetchBatchNames().then(setBatchOptions)
  }, [])

  async function handleProfileSave(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    setSavingProfile(true)
    const formData = new FormData(e.currentTarget)
    const result = await updateProfile(formData) as any
    setSavingProfile(false)
    if (result.error) {
      toast.error(result.error)
    } else if (result.data) {
      setProfile(result.data)
      toast.success('Profile updated!')
      window.dispatchEvent(new Event('visibilitychange'))
    }
  }

  async function handlePhoneSave(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    setSavingPhone(true)
    const res = await updatePhone(phoneValue)
    setSavingPhone(false)
    if (res.error) {
      toast.error(res.error)
    } else {
      setProfile((p: any) => p ? { ...p, phone: res.phone } : p)
      toast.success('Mobile number updated!')
      setShowPhoneForm(false)
    }
  }

  async function handlePasswordReset(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    setChangingPassword(true)
    const formData = new FormData(e.currentTarget)
    const res = await changePassword(formData)
    setChangingPassword(false)
    if (res.error) {
      toast.error(res.error)
    } else {
      toast.success('Password updated successfully!')
      e.currentTarget.reset()
    }
  }

  async function handleAvatarUpload(e: React.ChangeEvent<HTMLInputElement>) {
    if (!e.target.files || e.target.files.length === 0) return
    const file = e.target.files[0]
    
    if (file.size > 5 * 1024 * 1024) {
      toast.error('Image must be under 5MB')
      return
    }

    setUploadingAvatar(true)
    try {
      const formData = new FormData()
      formData.append('avatar', file)
      const res = await uploadAvatar(formData)
      if (res.error) {
        toast.error(res.error)
      } else {
        const supabase = createClient()
        const { data } = await supabase.from('profiles').select('*').eq('id', profile.id).single()
        setProfile(data)
        toast.success('Profile picture updated!')
        window.dispatchEvent(new Event('visibilitychange'))
      }
    } catch (err: any) {
      toast.error(err.message || 'Upload failed')
    } finally {
      setUploadingAvatar(false)
    }
  }

  if (!mounted) {
    return (
      <DashboardContainer title="Settings" subtitle="Manage your preferences and account" className="max-w-3xl">
        <div className="animate-pulse space-y-6">
          <div className="glass rounded-2xl h-40"></div>
          <div className="glass rounded-2xl h-40"></div>
        </div>
      </DashboardContainer>
    )
  }

  const tabs = [
    { id: 'account', label: 'Account Settings', icon: User, desc: 'Manage your profile details and social links.' },
    { id: 'appearance', label: 'Appearance', icon: Sun, desc: 'Customize dark mode and theme preferences.' },
    { id: 'notifications', label: 'Notifications', icon: Bell, desc: 'Control push alerts and email notifications.' },
    { id: 'privacy', label: 'Privacy & Session', icon: Shield, desc: 'Manage profile visibility and sign out.' },
  ] as const

  const currentTab = tabs.find(t => t.id === activeTab)!

  function renderTabContent() {
    switch (activeTab) {
      case 'account':
        return (
          <div className="space-y-6">
            {profileLoading ? (
              <div className="animate-pulse space-y-4">
                <div className="h-10 bg-[hsl(var(--muted))] rounded-xl"></div>
                <div className="h-10 bg-[hsl(var(--muted))] rounded-xl"></div>
                <div className="h-10 bg-[hsl(var(--muted))] rounded-xl"></div>
              </div>
            ) : !profile ? (
              <p className="text-sm text-[hsl(var(--muted-foreground))]">Failed to load profile details.</p>
            ) : (
              <form onSubmit={handleProfileSave} className="space-y-4">
                {/* Profile Pic Upload */}
                <div className="flex items-center gap-4 pb-4 border-b border-[hsl(var(--border)/0.5)]">
                  <div className="relative shrink-0 group">
                    <div className="w-16 h-16 rounded-full gradient-primary flex items-center justify-center text-white text-xl font-bold border-2 border-[hsl(var(--background))] shadow-md overflow-hidden">
                      {profile.avatar_url ? (
                        <img src={profile.avatar_url} alt="" className="w-full h-full object-cover" />
                      ) : (
                        getInitials(profile.full_name)
                      )}
                    </div>
                    <label className="absolute inset-0 rounded-full bg-black/50 opacity-0 group-hover:opacity-100 transition-opacity flex flex-col items-center justify-center cursor-pointer">
                      {uploadingAvatar ? (
                        <Loader2 className="w-4 h-4 text-white animate-spin" />
                      ) : (
                        <>
                          <UploadCloud className="w-4 h-4 text-white mb-0.5" />
                          <span className="text-white text-[8px] font-bold">Change</span>
                        </>
                      )}
                      <input type="file" accept="image/*" className="hidden" onChange={handleAvatarUpload} disabled={uploadingAvatar} />
                    </label>
                  </div>
                  <div>
                    <p className="font-semibold text-sm">{profile.full_name}</p>
                    <p className="text-xs text-[hsl(var(--muted-foreground))]">@{profile.username || 'no_username'}</p>
                  </div>
                </div>

                {profile.role !== 'admin' && profile.role !== 'superadmin' && profile.role !== 'faculty' ? (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-semibold mb-1.5 text-[hsl(var(--muted-foreground))] flex items-center justify-between">
                        Roll No
                        {profile.roll_no_updated && <span className="text-[10px] text-amber-500 font-bold bg-amber-500/10 px-2 py-0.5 rounded-full">Locked</span>}
                      </label>
                      <input 
                        name="roll_no" 
                        defaultValue={profile.roll_no || ''} 
                        placeholder={profile.year === 1 || ['2026-2030', '2026-2029', '2026-2028'].includes(profile.batch || '') ? 'e.g. GE/2026/101' : 'e.g. 24010001000'}
                        disabled={profile.roll_no_updated || false}
                        required 
                        title={profile.roll_no_updated ? "You have already changed your Roll No once." : "You can only change this once!"}
                        className={cn(
                          "w-full px-3 py-2 rounded-xl border border-transparent outline-none transition-all text-sm font-medium",
                          profile.roll_no_updated 
                            ? "bg-[hsl(var(--muted)/0.5)] text-[hsl(var(--muted-foreground))] cursor-not-allowed" 
                            : "bg-[hsl(var(--muted))] focus:border-[hsl(var(--ring)/0.5)] focus:ring-2 focus:ring-[hsl(var(--ring)/0.5)]"
                        )} 
                      />
                      {!profile.roll_no_updated && (
                        <p className="text-[10px] text-[hsl(var(--muted-foreground))] mt-1 flex items-center gap-1">
                          <Shield className="w-3 h-3 text-amber-500" /> {profile.year === 1 || ['2026-2030', '2026-2029', '2026-2028'].includes(profile.batch || '') ? '1st Year format: GE/2026/000 (Can only be set once).' : 'You can only change your Roll No once.'}
                        </p>
                      )}
                    </div>
                    <div>
                      <label className="block text-xs font-semibold mb-1.5 text-[hsl(var(--muted-foreground))] flex items-center justify-between">
                        Batch
                        {profile.batch_updated && <span className="text-[10px] text-amber-500 font-bold bg-amber-500/10 px-2 py-0.5 rounded-full">Locked</span>}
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
                        <p className="text-[10px] text-[hsl(var(--muted-foreground))] mt-1 flex items-center gap-1">
                          <Shield className="w-3 h-3 text-amber-500" /> You can only change this once.
                        </p>
                      )}
                    </div>
                  </div>
                ) : (
                  <>
                    <input type="hidden" name="roll_no" value={profile.roll_no || ''} />
                    <input type="hidden" name="batch" value={profile.batch || ''} />
                  </>
                )}

                <div>
                  <label className="block text-xs font-semibold mb-1.5 text-[hsl(var(--muted-foreground))]">Full Name</label>
                  <input name="full_name" defaultValue={profile.full_name} required className="w-full px-3 py-2 rounded-xl bg-[hsl(var(--muted))] border border-transparent focus:border-[hsl(var(--ring)/0.5)] focus:ring-2 focus:ring-[hsl(var(--ring)/0.5)] outline-none transition-all text-sm" />
                </div>

                <div>
                  <label className="block text-xs font-semibold mb-1.5 text-[hsl(var(--muted-foreground))]">Username</label>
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
                      className="w-full pl-8 pr-3 py-2 rounded-xl bg-[hsl(var(--muted))] border border-transparent focus:border-[hsl(var(--ring)/0.5)] focus:ring-2 focus:ring-[hsl(var(--ring)/0.5)] outline-none transition-all text-sm font-medium" 
                      placeholder="your_username" 
                    />
                  </div>
                  <p className="text-[10px] text-[hsl(var(--muted-foreground))] mt-1">Must be unique, 3-20 characters (lowercase letters, numbers, _, .).</p>
                </div>

                <div>
                  <label className="block text-xs font-semibold mb-1.5 text-[hsl(var(--muted-foreground))]">Bio</label>
                  <textarea name="bio" defaultValue={profile.bio || ''} rows={3} className="w-full px-3 py-2 rounded-xl bg-[hsl(var(--muted))] border border-transparent focus:border-[hsl(var(--ring)/0.5)] focus:ring-2 focus:ring-[hsl(var(--ring)/0.5)] outline-none transition-all text-sm resize-none" />
                </div>

                {profile.role === 'faculty' && (
                  <div>
                    <label className="block text-xs font-semibold mb-1.5 text-[hsl(var(--muted-foreground))]">Designation</label>
                    <input name="designation" placeholder="e.g. Assistant Professor" defaultValue={profile.designation || ''} required className="w-full px-3 py-2 rounded-xl bg-[hsl(var(--muted))] border border-transparent focus:border-[hsl(var(--ring)/0.5)] focus:ring-2 focus:ring-[hsl(var(--ring)/0.5)] outline-none transition-all text-sm font-medium" />
                  </div>
                )}

                <div>
                  <label className="block text-xs font-semibold mb-1.5 text-[hsl(var(--muted-foreground))] flex items-center justify-between">
                    College
                    {profile.college_updated && <span className="text-[10px] text-amber-500 font-bold bg-amber-500/10 px-2 py-0.5 rounded-full">Locked</span>}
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
                    <p className="text-[10px] text-[hsl(var(--muted-foreground))] mt-1 flex items-center gap-1">
                      <Shield className="w-3 h-3 text-amber-500" /> You can only choose your college once.
                    </p>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {/* Hidden Domain Input (legacy compatibility) */}
                  <input type="hidden" name="domain" value={profile.domain || ''} />

                  <div className={(profile.role === 'admin' || profile.role === 'superadmin') ? "col-span-2" : "col-span-2 sm:col-span-1"}>
                    <label className="block text-xs font-semibold mb-1.5 text-[hsl(var(--muted-foreground))]">{(profile.role === 'admin' || profile.role === 'superadmin') ? 'Organization' : 'Department'}</label>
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
                          {deptOptions.map(d => (
                            <option key={d} value={d} className="bg-[hsl(var(--card))]">{d}</option>
                          ))}
                        </select>
                        <span className="absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none text-[hsl(var(--muted-foreground))] text-[10px]">▼</span>
                      </div>
                    )}
                  </div>

                  {profile.role !== 'admin' && profile.role !== 'superadmin' && profile.role !== 'faculty' && (
                    <div className="col-span-2 sm:col-span-1">
                      <label className="block text-xs font-semibold mb-1.5 text-[hsl(var(--muted-foreground))]">Course</label>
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

                {profile.role !== 'admin' && profile.role !== 'superadmin' && profile.role !== 'faculty' && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-semibold mb-1.5 text-[hsl(var(--muted-foreground))]">Year</label>
                      <select name="year" defaultValue={profile.year || ''} className="w-full px-3 py-2 rounded-xl bg-[hsl(var(--muted))] border border-transparent focus:border-[hsl(var(--ring)/0.5)] focus:ring-2 focus:ring-[hsl(var(--ring)/0.5)] outline-none transition-all text-sm">
                        <option value="">Select...</option>
                        <option value="1">1</option>
                        <option value="2">2</option>
                        <option value="3">3</option>
                        <option value="4">4</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-semibold mb-1.5 text-[hsl(var(--muted-foreground))]">Semester</label>
                      <select name="semester" defaultValue={profile.semester || ''} className="w-full px-3 py-2 rounded-xl bg-[hsl(var(--muted))] border border-transparent focus:border-[hsl(var(--ring)/0.5)] focus:ring-2 focus:ring-[hsl(var(--ring)/0.5)] outline-none transition-all text-sm">
                        <option value="">Select...</option>
                        <option value="1">1</option>
                        <option value="2">2</option>
                        <option value="3">3</option>
                        <option value="4">4</option>
                        <option value="5">5</option>
                        <option value="6">6</option>
                        <option value="7">7</option>
                        <option value="8">8</option>
                      </select>
                    </div>
                  </div>
                )}

                <div>
                  <label className="block text-xs font-semibold mb-1.5 text-[hsl(var(--muted-foreground))]">Skills (comma separated)</label>
                  <input name="skills" defaultValue={profile.skills?.join(', ') || ''} className="w-full px-3 py-2 rounded-xl bg-[hsl(var(--muted))] border border-transparent focus:border-[hsl(var(--ring)/0.5)] focus:ring-2 focus:ring-[hsl(var(--ring)/0.5)] outline-none transition-all text-sm" />
                </div>

                <div className="pt-4 border-t border-[hsl(var(--border)/0.5)] mt-4">
                  <p className="text-sm font-bold text-[hsl(var(--foreground))] mb-3">Social Links (Optional)</p>
                  <div className="space-y-3">
                    <div>
                      <label className="block text-[10px] font-semibold mb-1.5 text-[hsl(var(--muted-foreground))]">Instagram URL</label>
                      <input name="instagram_url" placeholder="e.g. https://instagram.com/yourusername" defaultValue={profile.instagram_url || ''} className="w-full px-3 py-2 rounded-xl bg-[hsl(var(--muted))] border border-transparent focus:border-[hsl(var(--ring)/0.5)] focus:ring-2 focus:ring-[hsl(var(--ring)/0.5)] outline-none transition-all text-sm" />
                    </div>
                    <div>
                      <label className="block text-[10px] font-semibold mb-1.5 text-[hsl(var(--muted-foreground))]">LinkedIn URL</label>
                      <input name="linkedin_url" placeholder="e.g. https://linkedin.com/in/yourusername" defaultValue={profile.linkedin_url || ''} className="w-full px-3 py-2 rounded-xl bg-[hsl(var(--muted))] border border-transparent focus:border-[hsl(var(--ring)/0.5)] focus:ring-2 focus:ring-[hsl(var(--ring)/0.5)] outline-none transition-all text-sm" />
                    </div>
                    <div>
                      <label className="block text-[10px] font-semibold mb-1.5 text-[hsl(var(--muted-foreground))]">GitHub URL</label>
                      <input name="github_url" placeholder="e.g. https://github.com/yourusername" defaultValue={profile.github_url || ''} className="w-full px-3 py-2 rounded-xl bg-[hsl(var(--muted))] border border-transparent focus:border-[hsl(var(--ring)/0.5)] focus:ring-2 focus:ring-[hsl(var(--ring)/0.5)] outline-none transition-all text-sm" />
                    </div>
                  </div>
                </div>

                <div className="pt-4 border-t border-[hsl(var(--border)/0.5)] flex justify-end">
                  <button 
                    type="submit" 
                    disabled={savingProfile}
                    className="px-6 py-2.5 rounded-xl bg-blue-500 hover:bg-blue-600 text-white font-semibold transition-colors flex items-center justify-center gap-2 shadow-sm text-sm"
                  >
                    {savingProfile && <Loader2 className="w-4 h-4 animate-spin" />}
                    Save Changes
                  </button>
                </div>
              </form>
            )}
          </div>
        )
      case 'appearance':
        return (
          <div className="flex flex-wrap gap-4">
            <button
              onClick={() => setTheme('light')}
              className={cn(
                "flex-1 min-w-[120px] p-4 rounded-2xl border-2 transition-all flex flex-col items-center gap-3 relative",
                theme === 'light' ? "border-blue-500 bg-blue-500/5" : "border-[hsl(var(--border))] hover:border-[hsl(var(--muted-foreground)/0.3)] bg-transparent"
              )}
            >
              <div className="w-12 h-12 rounded-full bg-slate-100 flex items-center justify-center text-slate-900 shadow-sm">
                <Sun className="w-6 h-6" />
              </div>
              <span className="font-semibold text-sm">Light</span>
              {theme === 'light' && <div className="absolute top-3 right-3 text-blue-500"><Check className="w-4 h-4" /></div>}
            </button>
            <button
              onClick={() => setTheme('dark')}
              className={cn(
                "flex-1 min-w-[120px] p-4 rounded-2xl border-2 transition-all flex flex-col items-center gap-3 relative",
                theme === 'dark' ? "border-blue-500 bg-blue-500/5" : "border-[hsl(var(--border))] hover:border-[hsl(var(--muted-foreground)/0.3)] bg-transparent"
              )}
            >
              <div className="w-12 h-12 rounded-full bg-slate-900 flex items-center justify-center text-slate-100 shadow-sm border border-slate-800">
                <Moon className="w-6 h-6" />
              </div>
              <span className="font-semibold text-sm">Dark</span>
              {theme === 'dark' && <div className="absolute top-3 right-3 text-blue-500"><Check className="w-4 h-4" /></div>}
            </button>
            <button
              onClick={() => setTheme('system')}
              className={cn(
                "flex-1 min-w-[120px] p-4 rounded-2xl border-2 transition-all flex flex-col items-center gap-3 relative",
                theme === 'system' ? "border-blue-500 bg-blue-500/5" : "border-[hsl(var(--border))] hover:border-[hsl(var(--muted-foreground)/0.3)] bg-transparent"
              )}
            >
              <div className="w-12 h-12 rounded-full gradient-primary flex items-center justify-center text-white shadow-sm">
                <Monitor className="w-6 h-6" />
              </div>
              <span className="font-semibold text-sm">System</span>
              {theme === 'system' && <div className="absolute top-3 right-3 text-blue-500"><Check className="w-4 h-4" /></div>}
            </button>
          </div>
        )
      case 'notifications':
        return (
          <div className="space-y-6">
            <div className="flex items-center justify-between">
              <div>
                <p className="font-semibold text-sm">Push Notifications</p>
                <p className="text-xs text-[hsl(var(--muted-foreground))] mt-0.5">Receive alerts for important campus events.</p>
              </div>
              <label className="relative inline-flex items-center cursor-pointer">
                <input type="checkbox" className="sr-only peer" checked={notifications} onChange={() => setNotifications(!notifications)} />
                <div className="w-11 h-6 bg-[hsl(var(--muted))] peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-blue-500"></div>
              </label>
            </div>
            <div className="flex items-center justify-between">
              <div>
                <p className="font-semibold text-sm">Email Alerts</p>
                <p className="text-xs text-[hsl(var(--muted-foreground))] mt-0.5">Get weekly digests and crucial updates via email.</p>
              </div>
              <label className="relative inline-flex items-center cursor-pointer">
                <input type="checkbox" className="sr-only peer" checked={emailAlerts} onChange={() => setEmailAlerts(!emailAlerts)} />
                <div className="w-11 h-6 bg-[hsl(var(--muted))] peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-blue-500"></div>
              </label>
            </div>
          </div>
        )
      case 'security':
        return (
          <div className="space-y-6">
            <div className="mb-4">
              <h4 className="text-sm font-bold text-[hsl(var(--foreground))] flex items-center gap-2">
                <KeyRound className="w-4 h-4 text-blue-500" />
                Reset Password
              </h4>
              <p className="text-xs text-[hsl(var(--muted-foreground))] mt-0.5">
                Enter your current password to set a new password for your account.
              </p>
            </div>

            <form onSubmit={handlePasswordReset} className="space-y-4 max-w-md">
              <div>
                <label className="block text-xs font-semibold mb-1.5 text-[hsl(var(--muted-foreground))]">Current Password</label>
                <div className="relative">
                  <input
                    type={showCurrentPw ? 'text' : 'password'}
                    name="currentPassword"
                    required
                    placeholder="Enter current password"
                    className="w-full px-3 py-2 pr-10 rounded-xl bg-[hsl(var(--muted))] border border-transparent focus:border-[hsl(var(--ring)/0.5)] focus:ring-2 focus:ring-[hsl(var(--ring)/0.5)] outline-none transition-all text-sm font-medium"
                  />
                  <button
                    type="button"
                    onClick={() => setShowCurrentPw(!showCurrentPw)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-[hsl(var(--muted-foreground))] hover:text-[hsl(var(--foreground))]"
                  >
                    {showCurrentPw ? <EyeOff size={15} /> : <Eye size={15} />}
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold mb-1.5 text-[hsl(var(--muted-foreground))]">New Password</label>
                  <div className="relative">
                    <input
                      type={showNewPw ? 'text' : 'password'}
                      name="newPassword"
                      required
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      placeholder="Create strong password"
                      className="w-full px-3 py-2 pr-10 rounded-xl bg-[hsl(var(--muted))] border border-transparent focus:border-[hsl(var(--ring)/0.5)] focus:ring-2 focus:ring-[hsl(var(--ring)/0.5)] outline-none transition-all text-sm font-medium"
                    />
                    <button
                      type="button"
                      onClick={() => setShowNewPw(!showNewPw)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-[hsl(var(--muted-foreground))] hover:text-[hsl(var(--foreground))]"
                    >
                      {showNewPw ? <EyeOff size={15} /> : <Eye size={15} />}
                    </button>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold mb-1.5 text-[hsl(var(--muted-foreground))]">Confirm Password</label>
                  <div className="relative">
                    <input
                      type={showConfirmPw ? 'text' : 'password'}
                      name="confirmPassword"
                      required
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="Repeat new password"
                      className="w-full px-3 py-2 pr-10 rounded-xl bg-[hsl(var(--muted))] border border-transparent focus:border-[hsl(var(--ring)/0.5)] focus:ring-2 focus:ring-[hsl(var(--ring)/0.5)] outline-none transition-all text-sm font-medium"
                    />
                    <button
                      type="button"
                      onClick={() => setShowConfirmPw(!showConfirmPw)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-[hsl(var(--muted-foreground))] hover:text-[hsl(var(--foreground))]"
                    >
                      {showConfirmPw ? <EyeOff size={15} /> : <Eye size={15} />}
                    </button>
                  </div>
                </div>
              </div>

              <PasswordStrengthMeter password={newPassword} />

              {confirmPassword && newPassword !== confirmPassword && (
                <p className="text-xs font-semibold text-red-500">
                  ❌ Passwords do not match.
                </p>
              )}

              <button
                type="submit"
                disabled={changingPassword || !evaluatePasswordStrength(newPassword).isStrong || newPassword !== confirmPassword}
                className="px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 disabled:opacity-50 disabled:cursor-not-allowed text-white font-semibold text-xs transition-colors flex items-center justify-center gap-2 shadow-sm"
              >
                {changingPassword ? <Loader2 className="w-4 h-4 animate-spin" /> : <Lock className="w-4 h-4" />}
                Update Password
              </button>
            </form>
          </div>
        )
      case 'privacy':
        return (
          <div className="space-y-6">
            <div className="flex items-center justify-between">
              <div>
                <p className="font-semibold text-sm">Public Profile</p>
                <p className="text-xs text-[hsl(var(--muted-foreground))] mt-0.5">Allow other students to find you in the directory.</p>
              </div>
              <label className="relative inline-flex items-center cursor-pointer">
                <input type="checkbox" className="sr-only peer" checked={publicProfile} onChange={() => setPublicProfile(!publicProfile)} />
                <div className="w-11 h-6 bg-[hsl(var(--muted))] peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-emerald-500"></div>
              </label>
            </div>

            <div className="pt-4 border-t border-[hsl(var(--border)/0.5)]">
              <div className="flex items-center justify-between gap-4">
                <div className="min-w-0">
                  <p className="font-semibold text-sm">Mobile Number</p>
                  <p className="text-xs text-[hsl(var(--muted-foreground))] mt-0.5">
                    {profileLoading ? 'Loading…' : profile?.phone ? `Currently ${profile.phone}` : 'No mobile number on file.'}
                  </p>
                </div>
                {!showPhoneForm ? (
                  <button
                    type="button"
                    onClick={() => { setPhoneValue(profile?.phone || ''); setShowPhoneForm(true) }}
                    className="px-4 py-2 rounded-xl bg-blue-500/10 text-blue-500 font-semibold hover:bg-blue-500/20 transition-all flex items-center gap-2 text-xs cursor-pointer shrink-0"
                  >
                    <Phone className="w-4 h-4" />
                    Change Number
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => setShowPhoneForm(false)}
                    className="px-3 py-1.5 rounded-lg bg-[hsl(var(--muted))] hover:bg-[hsl(var(--muted)/0.8)] text-[hsl(var(--muted-foreground))] font-semibold transition-all text-xs cursor-pointer"
                  >
                    Cancel
                  </button>
                )}
              </div>

              {showPhoneForm && (
                <form onSubmit={handlePhoneSave} className="mt-4 p-4 rounded-2xl bg-[hsl(var(--muted)/0.3)] border border-[hsl(var(--border)/0.5)] space-y-3 max-w-md">
                  <label className="block text-xs font-semibold text-[hsl(var(--muted-foreground))]">
                    New Mobile Number
                    <input
                      value={phoneValue}
                      onChange={e => setPhoneValue(e.target.value.replace(/\D/g, '').slice(0, 10))}
                      inputMode="numeric"
                      autoComplete="tel-national"
                      placeholder="10-digit number"
                      className="mt-1.5 w-full px-3 py-2 rounded-xl bg-[hsl(var(--card))] border border-[hsl(var(--border)/0.6)] focus:border-[hsl(var(--ring)/0.5)] focus:ring-2 focus:ring-[hsl(var(--ring)/0.5)] outline-none transition-all text-sm font-medium tracking-wide"
                    />
                  </label>
                  <button
                    type="submit"
                    disabled={savingPhone || phoneValue.length !== 10}
                    className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 disabled:opacity-50 disabled:cursor-not-allowed text-white text-xs font-semibold transition-colors flex items-center gap-2"
                  >
                    {savingPhone && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                    Save Number
                  </button>
                </form>
              )}

              <p className="text-xs text-[hsl(var(--muted-foreground))] mt-2.5 flex items-start gap-1.5">
                <Lock className="w-3.5 h-3.5 shrink-0 mt-0.5 opacity-70" />
                <span>
                  Your mobile number is used by administrators and the organisers of events
                  you register for. It is never shown on your public profile.
                </span>
              </p>
            </div>

            {/* Separate Reset Password Button */}
            <div className="pt-4 border-t border-[hsl(var(--border)/0.5)]">
              <div className="flex items-center justify-between">
                <div>
                  <p className="font-semibold text-sm">Account Security</p>
                  <p className="text-xs text-[hsl(var(--muted-foreground))] mt-0.5">Change your account password securely.</p>
                </div>
                {!showPasswordForm ? (
                  <button
                    type="button"
                    onClick={() => setShowPasswordForm(true)}
                    className="px-4 py-2 rounded-xl bg-blue-500/10 text-blue-500 font-semibold hover:bg-blue-500/20 transition-all flex items-center gap-2 text-xs cursor-pointer shrink-0"
                  >
                    <KeyRound className="w-4 h-4" />
                    Reset Password
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => setShowPasswordForm(false)}
                    className="px-3 py-1.5 rounded-lg bg-[hsl(var(--muted))] hover:bg-[hsl(var(--muted)/0.8)] text-[hsl(var(--muted-foreground))] font-semibold transition-all text-xs cursor-pointer"
                  >
                    Cancel
                  </button>
                )}
              </div>

              {showPasswordForm && (
                <div className="mt-4 p-4 rounded-2xl bg-[hsl(var(--muted)/0.3)] border border-[hsl(var(--border)/0.5)] space-y-4">
                  <h4 className="text-sm font-bold text-[hsl(var(--foreground))] flex items-center gap-2">
                    <KeyRound className="w-4 h-4 text-blue-500" />
                    Reset Password
                  </h4>

                  <form onSubmit={handlePasswordReset} className="space-y-4 max-w-md">
                    <div>
                      <label className="block text-xs font-semibold mb-1.5 text-[hsl(var(--muted-foreground))]">Current Password</label>
                      <div className="relative">
                        <input
                          type={showCurrentPw ? 'text' : 'password'}
                          name="currentPassword"
                          required
                          placeholder="Enter current password"
                          className="w-full px-3 py-2 pr-10 rounded-xl bg-[hsl(var(--card))] border border-[hsl(var(--border)/0.6)] focus:border-[hsl(var(--ring)/0.5)] focus:ring-2 focus:ring-[hsl(var(--ring)/0.5)] outline-none transition-all text-sm font-medium"
                        />
                        <button
                          type="button"
                          onClick={() => setShowCurrentPw(!showCurrentPw)}
                          className="absolute right-3 top-1/2 -translate-y-1/2 text-[hsl(var(--muted-foreground))] hover:text-[hsl(var(--foreground))]"
                        >
                          {showCurrentPw ? <EyeOff size={15} /> : <Eye size={15} />}
                        </button>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs font-semibold mb-1.5 text-[hsl(var(--muted-foreground))]">New Password</label>
                        <div className="relative">
                          <input
                            type={showNewPw ? 'text' : 'password'}
                            name="newPassword"
                            required
                            value={newPassword}
                            onChange={(e) => setNewPassword(e.target.value)}
                            placeholder="Create strong password"
                            className="w-full px-3 py-2 pr-10 rounded-xl bg-[hsl(var(--card))] border border-[hsl(var(--border)/0.6)] focus:border-[hsl(var(--ring)/0.5)] focus:ring-2 focus:ring-[hsl(var(--ring)/0.5)] outline-none transition-all text-sm font-medium"
                          />
                          <button
                            type="button"
                            onClick={() => setShowNewPw(!showNewPw)}
                            className="absolute right-3 top-1/2 -translate-y-1/2 text-[hsl(var(--muted-foreground))] hover:text-[hsl(var(--foreground))]"
                          >
                            {showNewPw ? <EyeOff size={15} /> : <Eye size={15} />}
                          </button>
                        </div>
                      </div>

                      <div>
                        <label className="block text-xs font-semibold mb-1.5 text-[hsl(var(--muted-foreground))]">Confirm Password</label>
                        <div className="relative">
                          <input
                            type={showConfirmPw ? 'text' : 'password'}
                            name="confirmPassword"
                            required
                            value={confirmPassword}
                            onChange={(e) => setConfirmPassword(e.target.value)}
                            placeholder="Repeat new password"
                            className="w-full px-3 py-2 pr-10 rounded-xl bg-[hsl(var(--card))] border border-[hsl(var(--border)/0.6)] focus:border-[hsl(var(--ring)/0.5)] focus:ring-2 focus:ring-[hsl(var(--ring)/0.5)] outline-none transition-all text-sm font-medium"
                          />
                          <button
                            type="button"
                            onClick={() => setShowConfirmPw(!showConfirmPw)}
                            className="absolute right-3 top-1/2 -translate-y-1/2 text-[hsl(var(--muted-foreground))] hover:text-[hsl(var(--foreground))]"
                          >
                            {showConfirmPw ? <EyeOff size={15} /> : <Eye size={15} />}
                          </button>
                        </div>
                      </div>
                    </div>

                    <PasswordStrengthMeter password={newPassword} />

                    {confirmPassword && newPassword !== confirmPassword && (
                      <p className="text-xs font-semibold text-red-500">
                        ❌ Passwords do not match.
                      </p>
                    )}

                    <button
                      type="submit"
                      disabled={changingPassword || !evaluatePasswordStrength(newPassword).isStrong || newPassword !== confirmPassword}
                      className="px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 disabled:opacity-50 disabled:cursor-not-allowed text-white font-semibold text-xs transition-colors flex items-center justify-center gap-2 shadow-sm"
                    >
                      {changingPassword ? <Loader2 className="w-4 h-4 animate-spin" /> : <Lock className="w-4 h-4" />}
                      Update Password
                    </button>
                  </form>
                </div>
              )}
            </div>
            
            <div className="pt-4 border-t border-[hsl(var(--border)/0.5)]">
              <Link
                href="/settings/logins"
                className="flex items-center justify-between gap-4 group cursor-pointer"
              >
                <div>
                  <p className="font-semibold text-sm">See where you&apos;ve logged in</p>
                  <p className="text-xs text-[hsl(var(--muted-foreground))] mt-0.5">
                    Review the devices and locations that have signed in to your account.
                  </p>
                </div>
                <span className="w-9 h-9 rounded-xl bg-[hsl(var(--muted))] text-[hsl(var(--muted-foreground))] flex items-center justify-center shrink-0 group-hover:bg-blue-500/10 group-hover:text-blue-500 transition-colors">
                  <ChevronRight className="w-4 h-4" />
                </span>
              </Link>
            </div>

            <div className="pt-4 border-t border-[hsl(var(--border)/0.5)]">
              <Link
                href="/settings/signin-activity"
                className="flex items-center justify-between gap-4 group cursor-pointer"
              >
                <div>
                  <p className="font-semibold text-sm">Sign-in activity</p>
                  <p className="text-xs text-[hsl(var(--muted-foreground))] mt-0.5">
                    See every successful and failed attempt to sign in to your account.
                  </p>
                </div>
                <span className="w-9 h-9 rounded-xl bg-[hsl(var(--muted))] text-[hsl(var(--muted-foreground))] flex items-center justify-center shrink-0 group-hover:bg-blue-500/10 group-hover:text-blue-500 transition-colors">
                  <ChevronRight className="w-4 h-4" />
                </span>
              </Link>
            </div>

            <div className="pt-4 border-t border-[hsl(var(--border)/0.5)]">
              <button
                onClick={() => signOut()}
                className="w-full sm:w-auto px-6 py-3 rounded-xl bg-red-500/10 text-red-500 font-bold hover:bg-red-500/20 transition-colors flex items-center justify-center gap-2"
              >
                <LogOut className="w-5 h-5" />
                Sign Out
              </button>
            </div>
          </div>
        )
    }
  }

  return (
    <DashboardContainer 
      title="Settings" 
      subtitle="Manage your preferences and account" 
      className="max-w-3xl"
      backButton={viewingTabMobile ? (
        <button
          onClick={() => setViewingTabMobile(false)}
          className="w-10 h-10 rounded-2xl bg-[hsl(var(--card))] border border-[hsl(var(--border)/0.6)] shadow-sm hover:shadow-md hover:bg-[hsl(var(--muted)/0.5)] text-[hsl(var(--foreground))] transition-all inline-flex items-center justify-center cursor-pointer shrink-0"
          title="Back to Settings"
        >
          <ArrowLeft className="w-5 h-5" />
        </button>
      ) : undefined}
    >
      <div className="space-y-6 animate-fade-in w-full">
        
        {!viewingTabMobile ? (
          /* Settings Main Menu list */
          <div className="space-y-4">
            {tabs.map(t => {
              const Icon = t.icon
              return (
                <button
                  key={t.id}
                  onClick={() => {
                    setActiveTab(t.id)
                    setViewingTabMobile(true)
                  }}
                  className="w-full text-left glass rounded-3xl p-5 sm:p-6 border border-[hsl(var(--border)/0.5)] hover:bg-[hsl(var(--muted)/0.5)] transition-all flex items-center justify-between shadow-md hover:scale-[1.01]"
                >
                  <div className="flex items-center gap-4">
                    <div className="w-12 h-12 rounded-2xl bg-blue-500/10 flex items-center justify-center text-blue-500 shrink-0">
                      <Icon className="w-6 h-6" />
                    </div>
                    <div>
                      <h4 className="font-black text-base text-[hsl(var(--foreground))]">{t.label}</h4>
                      <p className="text-xs sm:text-sm text-[hsl(var(--muted-foreground))] mt-0.5">{t.desc}</p>
                    </div>
                  </div>
                  <ChevronRight className="w-5 h-5 text-[hsl(var(--muted-foreground))] shrink-0" />
                </button>
              )
            })}

            {/* Not a tab — the problem form lives on its own page. */}
            <Link
              href="/help"
              className="w-full text-left glass rounded-3xl p-5 sm:p-6 border border-[hsl(var(--border)/0.5)] hover:bg-[hsl(var(--muted)/0.5)] transition-all flex items-center justify-between shadow-md hover:scale-[1.01]"
            >
              <div className="flex items-center gap-4">
                <div className="w-12 h-12 rounded-2xl bg-blue-500/10 flex items-center justify-center text-blue-500 shrink-0">
                  <LifeBuoy className="w-6 h-6" />
                </div>
                <div>
                  <h4 className="font-black text-base text-[hsl(var(--foreground))]">Help &amp; Support</h4>
                  <p className="text-xs sm:text-sm text-[hsl(var(--muted-foreground))] mt-0.5">Report a problem or send us feedback.</p>
                </div>
              </div>
              <ChevronRight className="w-5 h-5 text-[hsl(var(--muted-foreground))] shrink-0" />
            </Link>
          </div>
        ) : (
          /* Sub-tab detailed settings panel */
          <div className="space-y-4">
            <div className="glass rounded-3xl overflow-hidden border border-[hsl(var(--border))] shadow-md">
              <div className="p-6 border-b border-[hsl(var(--border)/0.5)] bg-[hsl(var(--muted)/0.3)]">
                <h3 className="text-lg font-bold flex items-center gap-2">
                  <currentTab.icon className="w-5 h-5 text-blue-500" />
                  {currentTab.label}
                </h3>
                <p className="text-xs text-[hsl(var(--muted-foreground))] mt-0.5">{currentTab.desc}</p>
              </div>
              <div className="p-6">
                {renderTabContent()}
              </div>
            </div>
          </div>
        )}

      </div>
    </DashboardContainer>
  )
}
