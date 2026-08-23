'use client'

import React, { useState, useEffect, useRef } from 'react'
import Link from 'next/link'
import Image from 'next/image'
import { unstable_rethrow } from 'next/navigation'
import {
  Mail, Lock, User, Eye, EyeOff, ArrowRight, ArrowLeft, Building2,
  Phone, Loader2, CheckCircle2, ChevronRight
} from 'lucide-react'
import { portalSignIn, portalSignUp, portalVerifyOtp, portalResendOtp, type OrgInstitution } from '@/actions/portal'
import { requestPasswordReset } from '@/actions/auth'
import { PasswordStrengthMeter } from '@/components/ui/password-strength'
import { evaluatePasswordStrength } from '@/lib/password-validator'

interface OrgInfo {
  id: string
  name: string
  slug: string
  logoUrl: string | null
}

export type PortalRole = 'student' | 'faculty' | 'org'

// Draft persistence: signup fields are saved to sessionStorage so an accidental
// refresh doesn't wipe what the user typed. sessionStorage (not localStorage) so
// it clears when the tab closes. Passwords are never persisted.
const DRAFT_PREFIX = 'signup:'
function clearSignupDraft() {
  if (typeof window === 'undefined') return
  for (const key of ['fullName', 'username', 'email', 'mobileNumber']) {
    sessionStorage.removeItem(DRAFT_PREFIX + key)
  }
}

function Field({ label, icon: Icon, type = 'text', name, placeholder, required, persist, ...rest }: any) {
  const [show, setShow] = useState(false)
  const isPw = type === 'password'
  const inputRef = useRef<HTMLInputElement>(null)

  // Restore a saved draft value after mount (avoids SSR hydration mismatch).
  useEffect(() => {
    if (!persist || typeof window === 'undefined') return
    const saved = sessionStorage.getItem(DRAFT_PREFIX + name)
    if (saved && inputRef.current && !inputRef.current.value) inputRef.current.value = saved
  }, [persist, name])

  return (
    <div className="space-y-1.5 text-left">
      <label className="block text-[10px] font-black uppercase tracking-[0.2em] text-slate-700/90 drop-shadow-[0_1px_0_rgba(255,255,255,0.8)]">{label}</label>
      <div className="group relative rounded-2xl bg-white/60 hover:bg-white/80 focus-within:bg-white/95 backdrop-blur-md border border-white/80 hover:border-blue-400/80 focus-within:border-blue-500 shadow-[0_2px_10px_rgba(0,0,0,0.03),inset_0_1px_1px_rgba(255,255,255,0.95)] focus-within:ring-4 focus-within:ring-blue-500/15 transition-all duration-200">
        {Icon && <Icon size={14} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 group-focus-within:text-blue-600 transition-colors" />}
        <input
          ref={inputRef}
          type={isPw ? (show ? 'text' : 'password') : type}
          name={name}
          placeholder={placeholder}
          required={required}
          onInput={(e) => {
            // Username: letters, numbers, . and _ only — no spaces/symbols.
            // Uppercase stays visible as you type; it's lowercased server-side on save.
            if (name === 'username') e.currentTarget.value = e.currentTarget.value.replace(/[^a-zA-Z0-9._]/g, '')
            // Full name: letters, spaces, and name punctuation only — no digits/symbols
            if (name === 'fullName') e.currentTarget.value = e.currentTarget.value.replace(/[^a-zA-Z\s'.-]/g, '')
            // Mobile number: digits only — no letters/symbols
            if (name === 'mobileNumber') e.currentTarget.value = e.currentTarget.value.replace(/\D/g, '')
            // Save the (filtered) value so a refresh doesn't lose it
            if (persist && typeof window !== 'undefined') sessionStorage.setItem(DRAFT_PREFIX + name, e.currentTarget.value)
          }}
          className="w-full pl-9 pr-9 py-2.5 bg-transparent text-slate-900 text-base sm:text-sm rounded-2xl placeholder:text-slate-400 focus:outline-none font-semibold selection:bg-blue-100"
          {...rest}
        />
        {isPw && (
          <button type="button" onClick={() => setShow(s => !s)} className="absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 transition-colors cursor-pointer">
            {show ? <EyeOff size={14} /> : <Eye size={14} />}
          </button>
        )}
      </div>
    </div>
  )
}

function SubmitButton({ loading, label, disabled }: { loading: boolean; label: string; disabled?: boolean }) {
  return (
    <button
      type="submit"
      disabled={loading || disabled}
      className="group relative overflow-hidden w-full flex items-center justify-center gap-2 disabled:opacity-50 text-white font-black text-xs sm:text-sm py-3 rounded-2xl transition-all duration-200 shadow-lg bg-gradient-to-r from-blue-600 via-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 shadow-blue-500/30 hover:shadow-blue-500/40 border border-white/20 active:scale-[0.99] mt-1.5 disabled:cursor-not-allowed cursor-pointer"
    >
      <div className="pointer-events-none absolute inset-0 bg-gradient-to-r from-transparent via-white/20 to-transparent -translate-x-full group-hover:translate-x-full transition-transform duration-700 ease-out" />
      {loading ? (
        <Loader2 className="w-4 h-4 animate-spin" />
      ) : (
        <>
          <span>{label}</span>
          <ChevronRight size={15} className="group-hover:translate-x-0.5 transition-transform" />
        </>
      )}
    </button>
  )
}

export function OrgPortal({
  org,
  institutions,
}: {
  role?: string
  org: OrgInfo
  institutions: OrgInstitution[]
}) {
  const sortedInstitutions = [...institutions].sort((a, b) => a.name.localeCompare(b.name))
  const [college, setCollege] = useState<OrgInstitution | null>(institutions.length === 1 ? institutions[0] : null)

  const [tab, setTab] = useState<'signin' | 'signup' | 'forgot' | 'verify'>('signin')
  const [verifyEmail, setVerifyEmail] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [success, setSuccess] = useState<string | null>(null)
  const [signUpPassword, setSignUpPassword] = useState('')
  const [signUpConfirmPassword, setSignUpConfirmPassword] = useState('')

  async function onSignIn(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const formData = new FormData(e.currentTarget)
    setLoading(true); setError(null); setSuccess(null)
    try {
      const res = await portalSignIn(formData)
      if (res?.error) {
        // Signed up but never entered the code: sign-in is a dead end (signing up
        // again only says "already registered"), so send them back to verification.
        if (/not confirmed/i.test(res.error)) {
          const email = String(formData.get('email') || '')
          setVerifyEmail(email)
          setTab('verify')
          const resend = await portalResendOtp(email)
          if (resend?.error) setError(resend.error)
          else setSuccess('We sent a new verification code to your email. Enter it below.')
          return
        }
        setError(res.error)
      }
    } catch (err: any) {
      // A successful sign-in redirects, which surfaces here as NEXT_REDIRECT —
      // hand it back to the router instead of rendering it as an error.
      unstable_rethrow(err)
      setError(err?.message || 'Failed to sign in. Please try again.')
    } finally {
      setLoading(false)
    }
  }

  async function onSignUp(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const formData = new FormData(e.currentTarget)
    setLoading(true); setError(null); setSuccess(null)
    try {
      const res = await portalSignUp(formData)
      if (res?.error) setError(res.error)
      else if (res?.verify) {
        clearSignupDraft() // account created — the saved draft is no longer needed
        setVerifyEmail(res.email)
        setTab('verify')
        setSuccess('We sent a verification code to your email. Enter it below to verify your account.')
      }
    } catch (err: any) {
      unstable_rethrow(err)
      setError(err?.message || 'Failed to create account. Please try again.')
    } finally {
      setLoading(false)
    }
  }

  async function onVerify(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const formData = new FormData(e.currentTarget)
    setLoading(true); setError(null)
    try {
      const res = await portalVerifyOtp(formData)
      if (res?.error) setError(res.error)
    } catch (err: any) {
      unstable_rethrow(err)
      setError(err?.message || 'Failed to verify. Please try again.')
    } finally {
      setLoading(false)
    }
  }

  async function onResendOtp() {
    setError(null); setSuccess(null)
    try {
      const res = await portalResendOtp(verifyEmail)
      if (res?.error) setError(res.error)
      else if (res?.success) setSuccess(res.success)
    } catch (err: any) {
      setError(err?.message || 'Failed to resend code. Please try again.')
    }
  }

  async function onResetPasswordRequest(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const formData = new FormData(e.currentTarget)
    setLoading(true); setError(null); setSuccess(null)
    try {
      const res = await requestPasswordReset(formData)
      if (res?.error) setError(res.error)
      else if (res?.success) setSuccess(res.success)
    } catch (err: any) {
      setError(err?.message || 'Failed to request password reset. Please try again.')
    } finally {
      setLoading(false)
    }
  }

  const handleGoRoot = (path: string = '/') => (e: React.MouseEvent) => {
    e.preventDefault()
    const host = window.location.host
    const protocol = window.location.protocol
    let rootUrl = ''

    if (host.includes('localhost') || host.includes('127.0.0.1')) {
      const port = window.location.port ? `:${window.location.port}` : ''
      rootUrl = `${protocol}//localhost${port}${path}`
    } else {
      const parts = host.split('.')
      const baseDomain = parts.length >= 2 ? parts.slice(-2).join('.') : host
      rootUrl = `${protocol}//${baseDomain}${path}`
    }

    window.location.href = rootUrl
  }

  const isGateway = org.slug === 'ge' || org.slug === 'gateway' || org.name.toLowerCase().includes('gateway')

  return (
    <div className="min-h-screen min-h-[100dvh] relative flex flex-col bg-[#FAFBFD] text-gray-900 overflow-x-hidden">
      {/* Background Image for Gateway Education */}
      {isGateway ? (
        <div className="fixed inset-0 pointer-events-none z-0 overflow-hidden">
          <Image
            src="/ge-portal-bg.webp"
            alt="Gateway Education Campus Background"
            fill
            priority
            className="object-cover object-center"
          />
        </div>
      ) : (
        <div className="fixed inset-0 pointer-events-none z-0 bg-[#FAFBFD]" />
      )}

      {/* Gateway Education Logo (Desktop View: floating in the sky) */}
      {isGateway && (
        <div className="hidden sm:flex absolute top-6 md:top-10 left-1/2 -translate-x-1/2 z-20 w-full items-center justify-center px-4 pointer-events-none">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img 
            src="/gateway-logo-transparent.webp" 
            alt="Gateway Education Logo" 
            onError={(e) => { e.currentTarget.src = '/gateway-logo-transparent.png' }}
            className="w-[85vw] max-w-[1200px] md:max-w-[1350px] h-auto max-h-[110px] md:max-h-[140px] object-contain select-none drop-shadow-[0_4px_16px_rgba(0,0,0,0.25)]" 
          />
        </div>
      )}

      {/* Inner Content Layer — smooth native page scrolling */}
      <div className="relative z-10 min-h-full w-full flex flex-col items-center justify-center px-4 py-6 sm:py-8 my-auto">

      {/* Main Column Wrapper */}
      <div className={`w-full max-w-[480px] sm:max-w-[520px] flex flex-col items-center gap-2 sm:gap-3 ${
        isGateway ? 'mt-3 sm:mt-[170px] md:mt-[200px] mb-8' : 'my-auto'
      }`}>

        {/* Gateway Education Logo (Mobile View: placed directly above form box) */}
        {isGateway && (
          <div className="sm:hidden w-full flex items-center justify-center px-2 mb-3 shrink-0">
            <Image 
              src="/gateway-logo-transparent.webp" 
              alt="Gateway Education Logo" 
              width={380}
              height={58}
              className="w-[85vw] max-w-[340px] h-auto max-h-[52px] object-contain select-none drop-shadow-md" 
            />
          </div>
        )}

        {/* Non-Gateway Org Header */}
        {!isGateway && (
          <div className="w-full flex flex-col items-center text-center shrink-0">
            <div className="flex flex-col items-center gap-1 w-full max-w-[480px]">
              {org.logoUrl ? (
                /* eslint-disable-next-line @next/next/no-img-element */
                <img src={org.logoUrl} alt={org.name} className="h-12 sm:h-14 w-auto max-w-[280px] object-contain" />
              ) : (
                <div className="w-12 h-12 rounded-2xl bg-white border border-gray-200 flex items-center justify-center shadow-sm">
                  <Building2 className="w-6 h-6 text-blue-500" />
                </div>
              )}
              <h1 className="text-xl sm:text-2xl font-black tracking-tight text-slate-900">
                {org.name}
              </h1>
            </div>
          </div>
        )}

        {/* Authentication Card with Premium Glassmorphism */}
        <div className={`relative overflow-hidden w-full space-y-3 p-5 sm:p-6 rounded-[28px] sm:rounded-[32px] transition-all duration-300 ${
          isGateway
            ? 'bg-white/75 backdrop-blur-2xl backdrop-saturate-[180%] border border-white/70 shadow-[0_24px_60px_-12px_rgba(0,0,0,0.18),0_10px_24px_-6px_rgba(0,0,0,0.08),inset_0_1px_1px_rgba(255,255,255,0.95)]'
            : 'bg-white/85 backdrop-blur-xl border border-white/80 shadow-[0_20px_50px_rgba(0,0,0,0.08),inset_0_1px_1px_rgba(255,255,255,0.95)]'
        }`}>
          {/* Glass Specular Glare & Ambient Glow */}
          <div className="pointer-events-none absolute -top-24 -left-24 w-72 h-72 bg-gradient-to-br from-white/60 via-white/20 to-transparent rounded-full blur-2xl" />
          <div className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-white to-transparent" />

        {error && (
          <div className="relative z-10 bg-rose-50/85 backdrop-blur-md border border-rose-200/80 rounded-2xl px-3.5 py-2.5 text-xs text-rose-700 font-semibold shadow-xs">
            {error}
          </div>
        )}
        {success && (
          <div className="relative z-10 bg-emerald-50/85 backdrop-blur-md border border-emerald-200/80 rounded-2xl px-3.5 py-2.5 text-xs text-emerald-700 font-semibold flex items-start gap-2 shadow-xs">
            <CheckCircle2 size={15} className="shrink-0 mt-0.5 text-emerald-600" /> <span>{success}</span>
          </div>
        )}

        {!college && sortedInstitutions.length > 1 ? (
          /* ---- College picker if multiple institutions exist ---- */
          <div className="relative z-10 space-y-2">
            <p className="text-center text-[10px] font-black uppercase tracking-[0.18em] text-slate-500">Choose your college</p>
            {sortedInstitutions.map((inst) => (
              <button
                key={inst.id}
                onClick={() => { setCollege(inst); setError(null); setSuccess(null) }}
                className="w-full flex items-center gap-3 rounded-2xl border border-white/80 bg-white/65 hover:bg-white/90 backdrop-blur-md p-3 text-left hover:border-blue-400 shadow-[0_2px_8px_rgba(0,0,0,0.03),inset_0_1px_1px_rgba(255,255,255,0.8)] hover:shadow-md transition-all cursor-pointer"
              >
                <div className="hidden sm:flex w-9 h-9 rounded-xl bg-white/80 border border-white items-center justify-center overflow-hidden shrink-0 shadow-xs">
                  {inst.logoUrl
                    // eslint-disable-next-line @next/next/no-img-element
                    ? <img src={inst.logoUrl} alt="" className="w-full h-full object-cover" />
                    : <Building2 className="w-4 h-4 text-slate-400" />}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="font-bold text-[12px] sm:text-sm leading-tight sm:leading-snug text-slate-900">{inst.name}</div>
                  <div className="text-[11px] sm:text-xs text-slate-400">{inst.code}</div>
                </div>
                <ChevronRight size={15} className="text-slate-400 shrink-0" />
              </button>
            ))}
          </div>
        ) : (
          /* ---- Unified Authentication Portal ---- */
          <div className="relative z-10 space-y-3">
            <div className="relative flex gap-1 p-1 bg-slate-900/[0.04] backdrop-blur-md border border-white/60 rounded-2xl shadow-[inset_0_1px_2px_rgba(0,0,0,0.04)]">
              {(['signin', 'signup'] as const).map(t => (
                <button
                  key={t}
                  type="button"
                  onClick={() => { setTab(t); setError(null); setSuccess(null) }}
                  className={`flex-1 py-1.5 sm:py-2 text-xs font-bold rounded-xl transition-all duration-200 cursor-pointer ${
                    tab === t
                      ? 'bg-white/90 text-slate-900 shadow-[0_2px_8px_rgba(0,0,0,0.08),inset_0_1px_0_rgba(255,255,255,0.95)] border border-white/80 backdrop-blur-md'
                      : 'text-slate-500 hover:text-slate-800 hover:bg-white/40'
                  }`}
                >
                  {t === 'signin' ? 'Sign In' : 'Create Account'}
                </button>
              ))}
            </div>

            {tab === 'signin' ? (
              /* Single Unified Sign In Form */
              <form onSubmit={onSignIn} className="space-y-2.5">
                {college && <input type="hidden" name="institutionId" value={college.id} />}
                <Field label="Email Address" icon={Mail} type="email" name="email" placeholder="you@gateway.edu.in" required />
                <div>
                  <Field label="Password" icon={Lock} type="password" name="password" placeholder="Your password" required />
                  <div className="flex justify-end pt-1">
                    <button
                      type="button"
                      onClick={() => { setTab('forgot'); setError(null); setSuccess(null) }}
                      className="text-xs font-semibold text-blue-600 hover:text-blue-700 hover:underline transition-all drop-shadow-[0_1px_1px_rgba(255,255,255,0.8)] cursor-pointer"
                    >
                      Forgot password?
                    </button>
                  </div>
                </div>
                <SubmitButton loading={loading} label="Sign In" />
              </form>
            ) : tab === 'forgot' ? (
              /* Forgot Password Reset Request Form */
              <form onSubmit={onResetPasswordRequest} className="space-y-2.5">
                <div className="text-left py-0.5">
                  <h3 className="text-sm font-bold text-slate-900">Reset your password</h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Enter your email address below to receive a password reset link.
                  </p>
                </div>
                <Field label="Email Address" icon={Mail} type="email" name="email" placeholder="you@college.edu" required />
                <SubmitButton loading={loading} label="Send Reset Link" />
                <button
                  type="button"
                  onClick={() => { setTab('signin'); setError(null); setSuccess(null) }}
                  className="w-full text-center text-xs font-semibold text-slate-500 hover:text-slate-800 transition-colors pt-1 cursor-pointer"
                >
                  ← Back to Sign In
                </button>
              </form>
            ) : tab === 'verify' ? (
              /* Email OTP Verification Step (post-signup) */
              <form onSubmit={onVerify} className="space-y-2.5">
                <div className="text-left py-0.5">
                  <h3 className="text-sm font-bold text-slate-900">Verify your email</h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Enter the code we sent to <strong className="text-slate-700">{verifyEmail}</strong>.
                  </p>
                </div>
                <input type="hidden" name="email" value={verifyEmail} />
                <Field label="Verification Code" icon={Mail} name="token" placeholder="Enter the code from your email" inputMode="numeric" pattern="\d{6,8}" maxLength={8} required />
                <SubmitButton loading={loading} label="Verify & Continue" />
                <div className="flex items-center justify-between pt-1">
                  <button
                    type="button"
                    onClick={() => { setTab('signup'); setError(null); setSuccess(null) }}
                    className="text-xs font-semibold text-slate-500 hover:text-slate-800 transition-colors cursor-pointer"
                  >
                    ← Back
                  </button>
                  <button
                    type="button"
                    onClick={onResendOtp}
                    className="text-xs font-semibold text-blue-600 hover:text-blue-700 hover:underline transition-all cursor-pointer"
                  >
                    Resend code
                  </button>
                </div>
              </form>
            ) : (
              /* Simplified Common Registration Form (Common Fields Only) */
              <form onSubmit={onSignUp} className="space-y-2">
                {college && (
                  <>
                    <input type="hidden" name="institutionId" value={college.id} />
                    <input type="hidden" name="collegeName" value={college.name} />
                  </>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <Field label="Full Name" icon={User} name="fullName" placeholder="Enter your full name" required maxLength={20} persist />
                  <Field label="Username" icon={User} name="username" placeholder="Enter a username" required maxLength={15} persist />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <Field label="Email Address" icon={Mail} type="email" name="email" placeholder="you@gateway.edu.in" required persist />
                  <Field label="Mobile Number" icon={Phone} type="tel" name="mobileNumber" placeholder="10-digit mobile number" pattern="\d{10}" maxLength={10} required persist />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <Field
                    label="Password"
                    icon={Lock}
                    type="password"
                    name="password"
                    placeholder="Create a password"
                    required
                    value={signUpPassword}
                    onChange={(e: React.ChangeEvent<HTMLInputElement>) => setSignUpPassword(e.target.value)}
                  />
                  <Field
                    label="Confirm Password"
                    icon={Lock}
                    type="password"
                    name="confirmPassword"
                    placeholder="Repeat password"
                    required
                    value={signUpConfirmPassword}
                    onChange={(e: React.ChangeEvent<HTMLInputElement>) => setSignUpConfirmPassword(e.target.value)}
                  />
                </div>

                <PasswordStrengthMeter password={signUpPassword} />

                {signUpConfirmPassword && signUpPassword !== signUpConfirmPassword && (
                  <p className="text-[11px] font-semibold text-rose-500 text-left pt-0.5">
                    ❌ Passwords do not match.
                  </p>
                )}

                <SubmitButton
                  loading={loading}
                  label="Create Account"
                  disabled={
                    !evaluatePasswordStrength(signUpPassword).isStrong ||
                    signUpPassword !== signUpConfirmPassword
                  }
                />
              </form>
            )}

            {sortedInstitutions.length > 1 && (
              <button
                type="button"
                onClick={() => { setCollege(null); setError(null); setSuccess(null) }}
                className="w-full inline-flex items-center justify-center gap-1.5 text-xs font-bold text-slate-400 hover:text-slate-700 pt-1 cursor-pointer transition-colors"
              >
                <ArrowLeft size={13} /> Choose a different college
              </button>
            )}
          </div>
        )}
        </div>

        {/* Footer Navigation Link */}
        <div className="text-center pt-1">
          <a
            href="/portal"
            onClick={handleGoRoot('/portal')}
            className={`inline-flex items-center gap-1.5 text-xs font-bold ${
              isGateway
                ? 'text-slate-700 hover:text-slate-900 bg-white/60 hover:bg-white/85 backdrop-blur-md px-3.5 py-1.5 rounded-full border border-white/70 shadow-[0_2px_8px_rgba(0,0,0,0.05),inset_0_1px_0_rgba(255,255,255,0.9)]'
                : 'text-gray-400 hover:text-gray-700'
            } transition-all cursor-pointer`}
          >
            <ArrowLeft size={13} /> Change campus
          </a>
        </div>
      </div>
      </div>
    </div>
  )
}
