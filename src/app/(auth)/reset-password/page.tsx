'use client'

import React, { useState, useEffect } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { Lock, Eye, EyeOff, CheckCircle2, ShieldCheck, Loader2, ChevronRight } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import { resetPasswordWithSession } from '@/actions/auth'
import { PasswordStrengthMeter } from '@/components/ui/password-strength'
import { evaluatePasswordStrength } from '@/lib/password-validator'

export default function ResetPasswordPage() {
  const router = useRouter()
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [showNewPw, setShowNewPw] = useState(false)
  const [showConfirmPw, setShowConfirmPw] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [success, setSuccess] = useState<string | null>(null)
  // Set when /callback could not verify the link at all — there is no recovery
  // session, so showing the form would only lead to a second failure.
  const [linkDead, setLinkDead] = useState(false)

  useEffect(() => {
    const fromCallback = new URLSearchParams(window.location.search).get('error')
    if (fromCallback) {
      setError(fromCallback)
      setLinkDead(true)
    }
  }, [])

  useEffect(() => {
    const supabase = createClient()
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === 'PASSWORD_RECOVERY') {
        setError(null)
      }
    })
    return () => {
      subscription.unsubscribe()
    }
  }, [])

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    setLoading(true)
    setError(null)
    setSuccess(null)

    // Capture FormData synchronously BEFORE any async await points!
    const formData = new FormData(e.currentTarget)

    try {
      const supabase = createClient()

      // Attempt 1: Client SDK updateUser (fastest when hash token or recovery session is active)
      const { data: clientData, error: clientError } = await supabase.auth.updateUser({
        password: newPassword,
      })

      if (!clientError && clientData?.user) {
        setSuccess('Your password has been successfully reset!')
        setTimeout(() => {
          router.push('/feed')
        }, 2000)
        return
      }

      // Attempt 2: Server Action (when HTTP session cookies are active)
      const res = await resetPasswordWithSession(formData)

      if (res?.success) {
        setSuccess(res.success)
        setTimeout(() => {
          router.push('/feed')
        }, 2000)
        return
      }

      // Display clear error message if both attempts fail
      const errorMsg =
        res?.error ||
        clientError?.message ||
        'Unable to reset password. Your reset link may have expired. Please request a new link.'
      setError(errorMsg)
    } catch (err: any) {
      setError(err?.message || 'An unexpected error occurred. Please try again.')
    } finally {
      setLoading(false)
    }
  }

  const strengthResult = evaluatePasswordStrength(newPassword)
  const isMatch = newPassword === confirmPassword
  const canSubmit = strengthResult.isStrong && isMatch && confirmPassword.length > 0

  return (
    <div className="min-h-screen min-h-[100dvh] bg-[#FAFBFD] text-gray-900 flex flex-col justify-center items-center p-4 sm:p-6 antialiased font-sans">
      <div className="w-full max-w-[460px] mx-auto">
        {/* Top Header Card */}
        <div className="text-center mb-6">
          <div className="w-14 h-14 rounded-2xl bg-blue-600 text-white flex items-center justify-center shadow-lg shadow-blue-500/30 ring-4 ring-white mx-auto mb-3">
            <ShieldCheck size={28} />
          </div>
          <h1 className="text-2xl sm:text-3xl font-black text-[#0B1736] tracking-tight">
            Set New Password
          </h1>
          <p className="text-xs sm:text-sm text-gray-500 mt-1">
            Please enter and confirm your new secure password.
          </p>
        </div>

        {/* Card */}
        <div className="bg-white rounded-3xl border border-gray-200 shadow-xl p-5 sm:p-6 space-y-4">
          {error && (
            <div className="bg-rose-50 border border-rose-200 rounded-2xl p-3 text-xs text-rose-600 font-semibold">
              {error}
            </div>
          )}

          {success ? (
            <div className="bg-emerald-50 border border-emerald-200 rounded-2xl p-4 text-center space-y-2">
              <CheckCircle2 className="w-8 h-8 text-emerald-500 mx-auto" />
              <h3 className="text-sm font-bold text-emerald-800">Password Reset Successful!</h3>
              <p className="text-xs text-emerald-600 font-medium">
                {success} Redirecting you to the feed...
              </p>
            </div>
          ) : linkDead ? null : (
            <form onSubmit={handleSubmit} className="space-y-3.5">
              {/* New Password Input */}
              <div className="space-y-1 text-left">
                <label className="block text-[10px] font-black uppercase tracking-[0.2em] text-gray-400">
                  New Password
                </label>
                <div className="relative rounded-xl border border-gray-200 focus-within:ring-2 focus-within:ring-blue-500 focus-within:border-blue-500 transition-all">
                  <Lock size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
                  <input
                    type={showNewPw ? 'text' : 'password'}
                    name="newPassword"
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="Create a strong password"
                    required
                    className="w-full pl-9 pr-9 py-2.5 bg-white text-gray-900 text-base sm:text-sm rounded-xl placeholder-gray-400 focus:outline-none font-medium"
                  />
                  <button
                    type="button"
                    onClick={() => setShowNewPw(!showNewPw)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600"
                  >
                    {showNewPw ? <EyeOff size={14} /> : <Eye size={14} />}
                  </button>
                </div>
              </div>

              {/* Confirm Password Input */}
              <div className="space-y-1 text-left">
                <label className="block text-[10px] font-black uppercase tracking-[0.2em] text-gray-400">
                  Confirm New Password
                </label>
                <div className="relative rounded-xl border border-gray-200 focus-within:ring-2 focus-within:ring-blue-500 focus-within:border-blue-500 transition-all">
                  <Lock size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
                  <input
                    type={showConfirmPw ? 'text' : 'password'}
                    name="confirmPassword"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Repeat new password"
                    required
                    className="w-full pl-9 pr-9 py-2.5 bg-white text-gray-900 text-base sm:text-sm rounded-xl placeholder-gray-400 focus:outline-none font-medium"
                  />
                  <button
                    type="button"
                    onClick={() => setShowConfirmPw(!showConfirmPw)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600"
                  >
                    {showConfirmPw ? <EyeOff size={14} /> : <Eye size={14} />}
                  </button>
                </div>
              </div>

              {/* Password Strength Meter */}
              <PasswordStrengthMeter password={newPassword} />

              {/* Password Match Indicator */}
              {confirmPassword && !isMatch && (
                <p className="text-[11px] font-semibold text-red-500 text-left pt-0.5">
                  ❌ Passwords do not match.
                </p>
              )}

              {/* Submit Button */}
              <button
                type="submit"
                disabled={loading || !canSubmit}
                className="group w-full flex items-center justify-center gap-2 text-white font-black text-xs sm:text-sm py-3 rounded-2xl transition-all shadow-lg bg-blue-600 hover:bg-blue-500 disabled:opacity-50 disabled:cursor-not-allowed shadow-blue-500/20 mt-2"
              >
                {loading ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <>
                    <span>Reset Password</span>
                    <ChevronRight size={15} className="group-hover:translate-x-0.5 transition-transform" />
                  </>
                )}
              </button>
            </form>
          )}
        </div>

        {/* Return link */}
        <div className="text-center mt-5">
          <Link
            href="/portal"
            className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-semibold text-blue-600 hover:text-blue-700 transition-colors"
          >
            ← Return to portal sign in
          </Link>
        </div>
      </div>
    </div>
  )
}
