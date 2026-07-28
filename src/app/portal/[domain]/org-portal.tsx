'use client'

import { useState, useEffect } from 'react'
import Link from 'next/link'
import {
  Mail, Lock, User, Eye, EyeOff, ArrowRight, ArrowLeft, Building2,
  GraduationCap, Users, BookOpen, Phone, IdCard, Loader2, CheckCircle2,
  ShieldCheck, ChevronRight,
} from 'lucide-react'
import { portalSignIn, portalSignUp, type OrgInstitution } from '@/actions/portal'
import { COLLEGE_DEPARTMENTS_COURSES, resolveCollegeKey } from '@/lib/constants'

export type PortalRole = 'student' | 'faculty' | 'org'

interface OrgInfo {
  id: string
  name: string
  slug: string
  logoUrl: string | null
}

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

function SubmitButton({ loading, label, dark }: { loading: boolean; label: string; dark?: boolean }) {
  return (
    <button
      type="submit"
      disabled={loading}
      className={`group w-full flex items-center justify-center gap-2 disabled:opacity-50 text-white font-black text-sm py-3.5 rounded-2xl transition-all shadow-lg mt-1 ${
        dark ? 'bg-gray-900 hover:bg-gray-800 shadow-gray-900/20' : 'bg-blue-600 hover:bg-blue-500 shadow-blue-500/20'
      }`}
    >
      {loading ? <Loader2 className="w-5 h-5 animate-spin" /> : <>{label} <ArrowRight size={16} className="group-hover:translate-x-1 transition-transform" /></>}
    </button>
  )
}

export function OrgPortal({
  role,
  org,
  institutions,
}: {
  role: PortalRole
  org: OrgInfo
  institutions: OrgInstitution[]
}) {
  const sortedInstitutions = [...institutions].sort((a, b) => {
    const order: Record<string, number> = {
      'GIET': 1,
      'GCAD': 2,
      'GCP': 3
    }
    return (order[a.code.toUpperCase()] || 99) - (order[b.code.toUpperCase()] || 99)
  })

  const isOrgAdmin = role === 'org'
  const isFaculty = role === 'faculty'
  const [college, setCollege] = useState<OrgInstitution | null>(null)
  const [selDept, setSelDept] = useState<string>('')
  const [selCourse, setSelCourse] = useState<string>('')
  const [customDept, setCustomDept] = useState<string>('')
  
  const collegeKey = college ? resolveCollegeKey(college.code || college.name) : null
  const availableDepts = collegeKey ? Object.keys(COLLEGE_DEPARTMENTS_COURSES[collegeKey] || {}) : []
  const availableCourses = collegeKey && selDept ? (COLLEGE_DEPARTMENTS_COURSES[collegeKey] as any)[selDept] || [] : []

  const [tab, setTab] = useState<'signin' | 'signup'>('signin')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [success, setSuccess] = useState<string | null>(null)

  useEffect(() => {
    setSelDept('')
    setSelCourse('')
  }, [college])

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

  const RoleIcon = isOrgAdmin ? ShieldCheck : isFaculty ? Users : GraduationCap
  const roleLabel = isOrgAdmin ? 'Organization Admin' : isFaculty ? 'Faculty' : 'Student'

  return (
    <div className="min-h-screen flex items-center justify-center bg-[#f8f8fc] text-gray-900 px-6 py-12">
      <div className="w-full max-w-[500px] space-y-6">

        {/* Org header */}
        <div className="flex flex-col items-center text-center gap-3">
          {org.name === 'Gateway Education' ? (
            <div className="py-2 w-full flex items-center justify-center">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img 
                src="/gateway-logo.png" 
                alt="Gateway Education Logo" 
                className="w-full max-w-[320px] h-auto object-contain select-none" 
              />
            </div>
          ) : (
            <>
              <div className="w-14 h-14 rounded-2xl bg-white border border-gray-200 flex items-center justify-center overflow-hidden shadow-sm">
                {org.logoUrl
                  // eslint-disable-next-line @next/next/no-img-element
                  ? <img src={org.logoUrl} alt="" className="w-full h-full object-cover" />
                  : <Building2 className="w-7 h-7 text-blue-500" />}
              </div>
              <div>
                <h1 className="text-xl font-black tracking-tight">{org.name}</h1>
              </div>
            </>
          )}
          {college && <p className="text-xs text-gray-500 -mt-1">{college.name}</p>}
          <div className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-bold uppercase tracking-wider ${
            isOrgAdmin ? 'bg-gray-900 text-white' : 'bg-blue-50 border border-blue-200 text-blue-600'
          }`}>
            <RoleIcon size={13} /> {roleLabel} portal
          </div>
        </div>

        {error && <div className="bg-rose-50 border border-rose-200 rounded-xl px-4 py-3 text-xs text-rose-600 font-semibold">{error}</div>}
        {success && (
          <div className="bg-emerald-50 border border-emerald-200 rounded-xl px-4 py-3 text-xs text-emerald-600 font-semibold flex items-start gap-2">
            <CheckCircle2 size={15} className="shrink-0 mt-0.5" /> <span>{success}</span>
          </div>
        )}

        {isOrgAdmin ? (
          /* ---- Organization admin: sign-in only (accounts are provisioned) ---- */
          <form onSubmit={onSignIn} className="space-y-4">
            <input type="hidden" name="organizationId" value={org.id} />
            <input type="hidden" name="role" value={role} />
            <Field label="Email Address" icon={Mail} type="email" name="email" placeholder="admin@org.edu" required />
            <Field label="Password" icon={Lock} type="password" name="password" placeholder="Your password" required />
            <SubmitButton loading={loading} label="Sign In" dark />
          </form>
        ) : !college ? (
          /* ---- College picker (students & faculty) ---- */
          <div className="space-y-3">
            <p className="text-center text-xs font-semibold text-gray-500 uppercase tracking-wider">Choose your college</p>
            {sortedInstitutions.length === 0 ? (
              <div className="rounded-xl border border-gray-200 bg-white p-5 text-center text-sm text-gray-500">
                No colleges are set up for this campus yet.
              </div>
            ) : (
              sortedInstitutions.map((inst) => (
                <button
                  key={inst.id}
                  onClick={() => { setCollege(inst); setError(null); setSuccess(null) }}
                  className="w-full flex items-center gap-3 rounded-2xl border border-gray-200 bg-white p-3.5 sm:p-4 text-left hover:border-blue-400 hover:bg-blue-50/40 transition-all"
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
              ))
            )}
          </div>
        ) : (
          /* ---- Role-aware auth for the chosen college ---- */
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
              <form onSubmit={onSignIn} className="space-y-4">
                <input type="hidden" name="institutionId" value={college.id} />
                <input type="hidden" name="role" value={role} />
                <Field label="Email Address" icon={Mail} type="email" name="email" placeholder="you@college.edu" required />
                <Field label="Password" icon={Lock} type="password" name="password" placeholder="Your password" required />
                <SubmitButton loading={loading} label="Sign In" />
              </form>
            ) : (
              <form onSubmit={onSignUp} className="space-y-3.5">
                <input type="hidden" name="institutionId" value={college.id} />
                <input type="hidden" name="collegeName" value={college.name} />
                <input type="hidden" name="role" value={role} />
                <Field label="Full Name" icon={User} name="fullName" placeholder="Enter your full name" required />
                <Field label="Username" icon={User} name="username" placeholder="Enter a username" required />
                <Field label="Email Address" icon={Mail} type="email" name="email" placeholder="you@college.edu" required />
                {isFaculty ? (
                  <Field label="Employee ID" icon={IdCard} name="employeeId" placeholder="Faculty / employee ID" />
                ) : (
                  <>
                    <Field label="Roll / Student ID" icon={BookOpen} name="rollNo" placeholder="Your student ID" required />
                    <Field label="Batch" icon={BookOpen} name="batch" placeholder="e.g. 2023-2027" required />
                  </>
                )}

                {/* Dynamic Department Dropdown */}
                <div className="space-y-1.5 text-left">
                  <label className="block text-[10px] font-black uppercase tracking-[0.25em] text-gray-400">
                    {isFaculty ? 'Department' : 'Branch / Department'}
                  </label>
                  <div className="relative rounded-xl border border-gray-200 focus-within:ring-2 focus-within:ring-blue-500 focus-within:border-blue-500 transition-all bg-white">
                    <Building2 size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400 pointer-events-none" />
                    <select
                      name={selDept !== '__other__' ? 'department' : undefined}
                      value={selDept}
                      onChange={(e) => {
                        setSelDept(e.target.value)
                        setSelCourse('')
                        if (e.target.value !== '__other__') setCustomDept('')
                      }}
                      required
                      className="w-full pl-10 pr-10 py-3 bg-transparent text-gray-900 text-sm rounded-xl placeholder-gray-400 focus:outline-none font-medium appearance-none"
                    >
                      <option value="" className="text-gray-400">Select Department...</option>
                      {availableDepts.map(d => (
                        <option key={d} value={d}>{d}</option>
                      ))}
                      {isFaculty && <option value="__other__">Other (Enter manually)</option>}
                    </select>
                    <span className="absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none text-gray-400 text-[10px]">▼</span>
                  </div>
                  {selDept === '__other__' && isFaculty && (
                    <div className="relative rounded-xl border border-gray-200 focus-within:ring-2 focus-within:ring-blue-500 focus-within:border-blue-500 transition-all mt-2">
                      <Building2 size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400 pointer-events-none" />
                      <input
                        type="text"
                        name="department"
                        list="dept-suggestions"
                        value={customDept}
                        onChange={(e) => setCustomDept(e.target.value)}
                        placeholder="Enter your department name"
                        required
                        className="w-full pl-10 pr-4 py-3 bg-white text-gray-900 text-sm rounded-xl placeholder-gray-400 focus:outline-none font-medium"
                      />
                      <datalist id="dept-suggestions">
                        <option value="Applied Science and Humanities Cell (ASHC)" />
                      </datalist>
                    </div>
                  )}
                </div>

                {/* Dynamic Course Dropdown (Only for Students) */}
                {!isFaculty && (
                  <div className="space-y-1.5 text-left">
                    <label className="block text-[10px] font-black uppercase tracking-[0.25em] text-gray-400">Course</label>
                    <div className="relative rounded-xl border border-gray-200 focus-within:ring-2 focus-within:ring-blue-500 focus-within:border-blue-500 transition-all bg-white">
                      <BookOpen size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400 pointer-events-none" />
                      <select
                        name="course"
                        value={selCourse}
                        onChange={(e) => setSelCourse(e.target.value)}
                        required
                        className="w-full pl-10 pr-10 py-3 bg-transparent text-gray-900 text-sm rounded-xl placeholder-gray-400 focus:outline-none font-medium appearance-none"
                      >
                        <option value="" className="text-gray-400">Select Course...</option>
                        {availableCourses.map((c: string) => (
                          <option key={c} value={c}>{c}</option>
                        ))}
                      </select>
                      <span className="absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none text-gray-400 text-[10px]">▼</span>
                    </div>
                  </div>
                )}
                <Field label="Mobile Number" icon={Phone} type="tel" name="mobileNumber" placeholder="10-digit number" pattern="\d{10}" maxLength={10} />
                <Field label="Password" icon={Lock} type="password" name="password" placeholder="Create a password" required />
                <Field label="Confirm Password" icon={Lock} type="password" name="confirmPassword" placeholder="Repeat password" required />
                <p className="text-[11px] text-gray-400">
                  New {isFaculty ? 'faculty ' : ''}accounts are reviewed by your institution admin before access is granted.
                </p>
                <SubmitButton loading={loading} label="Create Account" />
              </form>
            )}

            <button
              type="button"
              onClick={() => { setCollege(null); setError(null); setSuccess(null) }}
              className="w-full inline-flex items-center justify-center gap-1.5 text-xs font-bold text-gray-400 hover:text-gray-700"
            >
              <ArrowLeft size={13} /> Choose a different college
            </button>
          </>
        )}

        <div className="text-center pt-1">
          <Link href="/portal" className="inline-flex items-center gap-1.5 text-xs font-bold text-gray-400 hover:text-gray-700">
            <ArrowLeft size={13} /> Change campus
          </Link>
        </div>
      </div>
    </div>
  )
}
