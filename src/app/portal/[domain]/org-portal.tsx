'use client'

import React, { useState } from 'react'
import Link from 'next/link'
import Image from 'next/image'
import {
  Mail, Lock, User, Eye, EyeOff, ArrowRight, ArrowLeft, Building2,
  Phone, Loader2, CheckCircle2, ChevronRight
} from 'lucide-react'
import { portalSignIn, portalSignUp, type OrgInstitution } from '@/actions/portal'

interface OrgInfo {
  id: string
  name: string
  slug: string
  logoUrl: string | null
}

export type PortalRole = 'student' | 'faculty' | 'org'

function Field({ label, icon: Icon, type = 'text', name, placeholder, required, ...rest }: any) {
  const [show, setShow] = useState(false)
  const isPw = type === 'password'
  return (
    <div className="space-y-1.5 text-left">
      <label className="block text-[10px] font-black uppercase tracking-[0.25em] text-gray-400">{label}</label>
      <div className="relative rounded-xl border border-gray-200 focus-within:ring-2 focus-within:ring-blue-500 focus-within:border-blue-500 transition-all">
        {Icon && <Icon size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400" />}
        <input
          type={isPw ? (show ? 'text' : 'password') : type}
          name={name}
          placeholder={placeholder}
          required={required}
          onInput={(e) => {
            if (name === 'username') e.currentTarget.value = e.currentTarget.value.toLowerCase()
          }}
          className="w-full pl-10 pr-10 py-3 bg-white text-gray-900 text-sm rounded-xl placeholder-gray-400 focus:outline-none font-medium"
          {...rest}
        />
        {isPw && (
          <button type="button" onClick={() => setShow(s => !s)} className="absolute right-3.5 top-1/2 -translate-y-1/2 text-gray-400">
            {show ? <EyeOff size={15} /> : <Eye size={15} />}
          </button>
        )}
      </div>
    </div>
  )
}

function SubmitButton({ loading, label }: { loading: boolean; label: string }) {
  return (
    <button
      type="submit"
      disabled={loading}
      className="group w-full flex items-center justify-center gap-2 disabled:opacity-50 text-white font-black text-sm py-3.5 rounded-2xl transition-all shadow-lg bg-blue-600 hover:bg-blue-500 shadow-blue-500/20 mt-1"
    >
      {loading ? <Loader2 className="w-5 h-5 animate-spin" /> : <>{label} <ArrowRight size={16} className="group-hover:translate-x-1 transition-transform" /></>}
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

  const [tab, setTab] = useState<'signin' | 'signup'>('signin')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [success, setSuccess] = useState<string | null>(null)

  async function onSignIn(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    setLoading(true); setError(null)
    const res = await portalSignIn(new FormData(e.currentTarget))
    if (res?.error) { setError(res.error); setLoading(false) }
  }

  async function onSignUp(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    setLoading(true); setError(null); setSuccess(null)
    const res = await portalSignUp(new FormData(e.currentTarget))
    if (res?.error) { setError(res.error); setLoading(false) }
    else if (res?.success) { setSuccess(res.success); setLoading(false) }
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
    <div className="min-h-screen relative flex items-center justify-center bg-[#FAFBFD] text-gray-900 px-4 sm:px-6 py-8 select-none overflow-x-hidden">
      {/* Background Image for Gateway Education */}
      {isGateway ? (
        <div className="absolute inset-0 pointer-events-none z-0 overflow-hidden">
          <Image
            src="/ge-portal-bg.png"
            alt="Gateway Education Campus Background"
            fill
            priority
            className="object-cover object-center"
          />
          {/* Subtle overlay to guarantee clean text contrast */}
          <div className="absolute inset-0 bg-slate-950/35 backdrop-blur-[2px]" />
        </div>
      ) : (
        <div className="absolute inset-0 pointer-events-none z-0 bg-[#FAFBFD]" />
      )}

      {/* Main Column Wrapper */}
      <div className="w-full flex flex-col items-center gap-3.5 sm:gap-4 relative z-10">

        {/* Org header (OUTSIDE the authentication form card) */}
        <div className={`w-full flex flex-col items-center text-center mb-4 sm:mb-8 transition-all duration-300 ${
          tab === 'signup' ? 'mt-2 sm:mt-6' : '-mt-16 sm:-mt-28'
        }`}>
          {isGateway ? (
            <div className="w-full flex items-center justify-center px-4 mb-2">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img 
                src="/gateway-logo-transparent.png" 
                alt="Gateway Education Logo" 
                className="w-[90vw] max-w-[1000px] h-auto object-contain select-none" 
              />
            </div>
          ) : (
            <div className="flex flex-col items-center gap-1.5 w-full max-w-[480px] sm:max-w-[500px]">
              {org.logoUrl ? (
                /* eslint-disable-next-line @next/next/no-img-element */
                <img src={org.logoUrl} alt={org.name} className="h-16 w-auto max-w-[320px] object-contain" />
              ) : (
                <div className="w-14 h-14 rounded-2xl bg-white border border-gray-200 flex items-center justify-center shadow-sm">
                  <Building2 className="w-7 h-7 text-blue-500" />
                </div>
              )}
              <h1 className="text-2xl font-black tracking-tight text-slate-900">
                {org.name}
              </h1>
            </div>
          )}
        </div>

        {/* Authentication Card (Separated from the logo header) */}
        <div className={`w-full max-w-[480px] sm:max-w-[500px] space-y-3.5 p-6 sm:p-8 rounded-3xl ${
          isGateway
            ? 'bg-white/95 backdrop-blur-md shadow-2xl border border-white/50'
            : 'bg-white border border-gray-200 shadow-xl'
        }`}>

        {error && <div className="bg-rose-50 border border-rose-200 rounded-xl px-4 py-2.5 text-xs text-rose-600 font-semibold">{error}</div>}
        {success && (
          <div className="bg-emerald-50 border border-emerald-200 rounded-xl px-4 py-2.5 text-xs text-emerald-600 font-semibold flex items-start gap-2">
            <CheckCircle2 size={15} className="shrink-0 mt-0.5" /> <span>{success}</span>
          </div>
        )}

        {!college && sortedInstitutions.length > 1 ? (
          /* ---- College picker if multiple institutions exist ---- */
          <div className="space-y-2.5">
            <p className="text-center text-xs font-semibold text-gray-500 uppercase tracking-wider">Choose your college</p>
            {sortedInstitutions.map((inst) => (
              <button
                key={inst.id}
                onClick={() => { setCollege(inst); setError(null); setSuccess(null) }}
                className="w-full flex items-center gap-3 rounded-2xl border border-gray-200 bg-white p-3.5 text-left hover:border-blue-400 hover:bg-blue-50/40 transition-all shadow-sm"
              >
                <div className="hidden sm:flex w-10 h-10 rounded-xl bg-gray-100 items-center justify-center overflow-hidden shrink-0">
                  {inst.logoUrl
                    // eslint-disable-next-line @next/next/no-img-element
                    ? <img src={inst.logoUrl} alt="" className="w-full h-full object-cover" />
                    : <Building2 className="w-5 h-5 text-gray-400" />}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="font-bold text-[12px] sm:text-sm leading-tight sm:leading-snug">{inst.name}</div>
                  <div className="text-[11px] sm:text-xs text-gray-400">{inst.code}</div>
                </div>
                <ChevronRight size={16} className="text-gray-300 shrink-0" />
              </button>
            ))}
          </div>
        ) : (
          /* ---- Unified Authentication Portal ---- */
          <>
            <div className="flex gap-1 p-1 bg-gray-100 border border-gray-200 rounded-2xl">
              {(['signin', 'signup'] as const).map(t => (
                <button
                  key={t}
                  type="button"
                  onClick={() => { setTab(t); setError(null); setSuccess(null) }}
                  className={`flex-1 py-2 text-xs font-bold rounded-xl transition-all ${
                    tab === t ? 'bg-white shadow-sm border border-gray-200 text-gray-900' : 'text-gray-500 hover:text-gray-700'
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
                <Field label="Email Address" icon={Mail} type="email" name="email" placeholder="you@college.edu" required />
                <Field label="Password" icon={Lock} type="password" name="password" placeholder="Your password" required />
                <SubmitButton loading={loading} label="Sign In" />
              </form>
            ) : (
              /* Simplified Common Registration Form (Common Fields Only) */
              <form onSubmit={onSignUp} className="space-y-2.5">
                {college && (
                  <>
                    <input type="hidden" name="institutionId" value={college.id} />
                    <input type="hidden" name="collegeName" value={college.name} />
                  </>
                )}

                <Field label="Full Name" icon={User} name="fullName" placeholder="Enter your full name" required />
                <Field label="Username" icon={User} name="username" placeholder="Enter a username" required />
                <Field label="Email Address" icon={Mail} type="email" name="email" placeholder="you@college.edu" required />
                <Field label="Mobile Number" icon={Phone} type="tel" name="mobileNumber" placeholder="10-digit mobile number" pattern="\d{10}" maxLength={10} required />
                <Field label="Password" icon={Lock} type="password" name="password" placeholder="Create a password" required />
                <Field label="Confirm Password" icon={Lock} type="password" name="confirmPassword" placeholder="Repeat password" required />

                <SubmitButton loading={loading} label="Create Account" />
              </form>
            )}

            {sortedInstitutions.length > 1 && (
              <button
                type="button"
                onClick={() => { setCollege(null); setError(null); setSuccess(null) }}
                className="w-full inline-flex items-center justify-center gap-1.5 text-xs font-bold text-gray-400 hover:text-gray-700"
              >
                <ArrowLeft size={13} /> Choose a different college
              </button>
            )}
          </>
        )}
        </div>

        {/* Footer Navigation Link */}
        <div className="text-center pt-1">
          <a href="/portal" onClick={handleGoRoot('/portal')} className={`inline-flex items-center gap-1.5 text-xs font-bold ${isGateway ? 'text-white/80 hover:text-white drop-shadow-sm' : 'text-gray-400 hover:text-gray-700'} cursor-pointer`}>
            <ArrowLeft size={13} /> Change campus
          </a>
        </div>
      </div>
    </div>
  )
}
