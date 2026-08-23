'use client'

import React, { useState, useEffect } from 'react'
import { useRouter, usePathname } from 'next/navigation'
import { AlertCircle, ArrowRight, ShieldAlert, X, Settings } from 'lucide-react'
import type { Profile } from '@/types/database'

interface ProfileCompletionModalProps {
  profile: Profile | null
}

export function ProfileCompletionModal({ profile }: ProfileCompletionModalProps) {
  const router = useRouter()
  const pathname = usePathname()
  const [isOpen, setIsOpen] = useState(false)

  const isFaculty = profile?.role === 'faculty'
  const isStudent = profile?.role === 'student' || !profile?.role

  useEffect(() => {
    // Exclude Admin, Super Admin, and Org Admins completely
    const isAdminRole =
      profile &&
      ['admin', 'superadmin', 'super_admin', 'organization_admin', 'institution_admin'].includes(profile.role)

    if (!profile || isAdminRole || pathname?.startsWith('/settings')) {
      setIsOpen(false)
      return
    }

    // Check if dismissed in current browser session
    const dismissed = typeof window !== 'undefined' && sessionStorage.getItem('campusdex_dismissed_profile_prompt')
    if (dismissed === 'true') {
      setIsOpen(false)
      return
    }

    // Check missing fields based on role
    const missingDept = !profile.department || profile.department.trim() === ''
    const missingPhone = !profile.phone && !(profile as any).mobile_number
    const missingRoll = isStudent && (!profile.roll_no || profile.roll_no.trim() === '')
    const missingBatch = isStudent && (!profile.batch || profile.batch.trim() === '')

    const isFresher = profile.year === 1 || ['2026-2030', '2026-2029', '2026-2028'].includes(profile.batch || '')
    const invalidFresherRoll = isStudent && isFresher && profile.roll_no && !/^GE\/2026\/\d{2,4}$/i.test(profile.roll_no.trim())

    const isIncomplete = missingDept || missingPhone || missingRoll || missingBatch || invalidFresherRoll

    if (isIncomplete) {
      setIsOpen(true)
    }
  }, [profile, pathname, isFaculty, isStudent])

  if (!isOpen || !profile) return null

  // Build missing fields checklist
  const missingFields: { key: string; label: string }[] = []

  const isFresher = profile.year === 1 || ['2026-2030', '2026-2029', '2026-2028'].includes(profile.batch || '')
  const invalidFresherRoll = isStudent && isFresher && profile.roll_no && !/^GE\/2026\/\d{2,4}$/i.test(profile.roll_no.trim())

  if (!profile.department || profile.department.trim() === '') {
    missingFields.push({ key: 'department', label: isFaculty ? 'Department Name' : 'Department / Branch' })
  }
  if (isStudent && (!profile.roll_no || profile.roll_no.trim() === '' || invalidFresherRoll)) {
    missingFields.push({ 
      key: 'roll_no', 
      label: isFresher ? 'Roll Number in GE/2026/000 format' : 'Roll Number / Student ID' 
    })
  }
  if (isStudent && (!profile.batch || profile.batch.trim() === '')) {
    missingFields.push({ key: 'batch', label: 'Batch / Graduation Year' })
  }
  if (!profile.phone && !(profile as any).mobile_number) {
    missingFields.push({ key: 'mobile', label: 'Mobile Number' })
  }

  // If no missing fields for this role, return early
  if (missingFields.length === 0) return null

  const handleGoToSettings = () => {
    setIsOpen(false)
    router.push('/settings')
  }

  const handleDismiss = () => {
    setIsOpen(false)
    if (typeof window !== 'undefined') {
      sessionStorage.setItem('campusdex_dismissed_profile_prompt', 'true')
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-fade-in select-none">
      <div className="w-full max-w-md bg-white dark:bg-[#0c0c12] border border-gray-200 dark:border-white/10 rounded-3xl p-6 sm:p-7 shadow-2xl space-y-6 text-gray-900 dark:text-white relative">
        
        {/* Close Button */}
        <button
          onClick={handleDismiss}
          className="absolute right-4 top-4 p-2 text-gray-400 hover:text-gray-700 dark:hover:text-white rounded-full transition-colors cursor-pointer"
        >
          <X size={18} />
        </button>

        {/* Icon & Title */}
        <div className="flex items-center gap-3.5">
          <div className="w-12 h-12 rounded-2xl bg-amber-500/10 text-amber-500 flex items-center justify-center shrink-0 border border-amber-500/20">
            <ShieldAlert size={26} />
          </div>
          <div>
            <h2 className="text-xl font-black tracking-tight">Complete Your Profile</h2>
            <p className="text-xs font-semibold text-gray-500 dark:text-white/50">
              {isFaculty ? 'Faculty Account Verification' : 'Required for full campus access'}
            </p>
          </div>
        </div>

        {/* Description */}
        <p className="text-xs text-gray-600 dark:text-white/70 leading-relaxed font-medium">
          Welcome to CampusDex! Please complete your missing profile details to access campus features, clubs, and notifications.
        </p>

        {/* Missing Fields Checklist */}
        <div className="space-y-2 bg-amber-50/50 dark:bg-amber-950/20 p-4 rounded-2xl border border-amber-200/60 dark:border-amber-900/30">
          <p className="text-[11px] font-black uppercase tracking-wider text-amber-800 dark:text-amber-300">
            Incomplete Profile Details ({missingFields.length}):
          </p>
          <div className="space-y-1.5">
            {missingFields.map(f => (
              <div key={f.key} className="flex items-center gap-2 text-xs font-bold text-amber-700 dark:text-amber-400">
                <AlertCircle size={14} className="shrink-0 text-amber-500" />
                <span>{f.label}</span>
              </div>
            ))}
          </div>
        </div>

        {/* Action Buttons */}
        <div className="space-y-2.5 pt-1">
          <button
            onClick={handleGoToSettings}
            className="w-full flex items-center justify-center gap-2 bg-blue-600 hover:bg-blue-500 text-white font-bold text-sm py-3.5 rounded-2xl shadow-lg shadow-blue-500/25 transition-all group cursor-pointer"
          >
            <Settings size={16} /> Complete Profile in Settings
            <ArrowRight size={16} className="group-hover:translate-x-1 transition-transform" />
          </button>
          
          <button
            onClick={handleDismiss}
            className="w-full py-2 text-xs font-bold text-gray-400 hover:text-gray-700 dark:hover:text-white/80 transition-colors cursor-pointer"
          >
            Remind Me Later
          </button>
        </div>

      </div>
    </div>
  )
}
