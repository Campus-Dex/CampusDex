'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { ArrowRight, Globe, ArrowLeft, Loader2, Lock, ShieldCheck } from 'lucide-react'
import { resolvePortalDomain, portalSignIn } from '@/actions/portal'

export default function PortalDomainPage() {
  const router = useRouter()
  const [domain, setDomain] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  // Hidden super-admin sign-in (revealed when an email is entered above).
  const [superEmail, setSuperEmail] = useState<string | null>(null)

  async function handleContinue(e: React.FormEvent) {
    e.preventDefault()
    setError(null)
    if (!domain.trim()) return setError('Enter your college domain.')

    setLoading(true)
    const res = await resolvePortalDomain(domain)
    setLoading(false)

    if (res.kind === 'error') return setError(res.error)
    if (res.kind === 'super_admin') return setSuperEmail(res.email)
    router.push(`/portal/${encodeURIComponent(res.orgKey)}?as=${res.role}`)
  }

  async function handleSuperSignIn(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    setLoading(true); setError(null)
    const res = await portalSignIn(new FormData(e.currentTarget))
    if (res?.error) { setError(res.error); setLoading(false) }
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-[#f8f8fc] text-gray-900 px-6 py-12">
      <div className="w-full max-w-lg space-y-8">
        <div className="text-center space-y-2">
          <span className="text-2xl font-extrabold tracking-tight">
            Campus<span className="text-blue-500">Dex</span>
          </span>
          <h1 className="text-3xl font-black tracking-tight pt-2">Enter your campus</h1>
          <p className="text-sm text-gray-500 sm:whitespace-nowrap">
            Enter your college domain to access your campus.
          </p>
        </div>

        {superEmail ? (
          /* ---- Hidden platform (super-admin) sign-in ---- */
          <form onSubmit={handleSuperSignIn} className="space-y-4">
            <div className="flex items-center gap-2 rounded-xl bg-gray-900 text-white px-4 py-3 text-sm font-semibold">
              <ShieldCheck size={16} className="text-amber-400" /> Platform sign-in
            </div>
            <input type="hidden" name="email" value={superEmail} />
            <input type="hidden" name="role" value="super_admin" />
            <div className="space-y-1.5 text-left">
              <label className="block text-[10px] font-black uppercase tracking-[0.25em] text-gray-400">Email</label>
              <div className="w-full px-4 py-3 rounded-xl bg-gray-100 border border-gray-200 text-sm font-medium text-gray-600">
                {superEmail}
              </div>
            </div>
            <div className="space-y-1.5 text-left">
              <label className="block text-[10px] font-black uppercase tracking-[0.25em] text-gray-400">Password</label>
              <div className="relative">
                <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
                <input
                  name="password"
                  type="password"
                  required
                  autoFocus
                  placeholder="Your password"
                  className="w-full pl-10 pr-4 py-3 rounded-xl bg-white border border-gray-200 text-sm font-medium focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                />
              </div>
            </div>
            {error && <div className="bg-rose-50 border border-rose-200 rounded-xl px-4 py-3 text-xs text-rose-600 font-semibold">{error}</div>}
            <button
              type="submit"
              disabled={loading}
              className="w-full flex items-center justify-center gap-2 bg-gray-900 hover:bg-gray-800 disabled:opacity-50 text-white font-black text-sm py-3.5 rounded-2xl transition-all"
            >
              {loading ? <Loader2 className="w-5 h-5 animate-spin" /> : <>Sign in <ArrowRight size={16} /></>}
            </button>
            <button
              type="button"
              onClick={() => { setSuperEmail(null); setError(null) }}
              className="w-full text-xs font-bold text-gray-400 hover:text-gray-700"
            >
              ← Use a campus domain instead
            </button>
          </form>
        ) : (
          /* ---- Domain entry ---- */
          <form onSubmit={handleContinue} className="space-y-4">
            <div className="space-y-1.5">
              <label className="block text-[10px] font-black uppercase tracking-[0.25em] text-gray-600">
                Portal Domain
              </label>
              <div className="relative">
                <Globe className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
                <input
                  value={domain}
                  onChange={(e) => { setDomain(e.target.value); setError(null) }}
                  placeholder="student.gateway.edu.in"
                  autoFocus
                  className="w-full pl-10 pr-4 py-3 rounded-xl bg-white border border-gray-200 text-sm font-medium focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                />
              </div>
            </div>

            {error && (
              <div className="bg-rose-50 border border-rose-200 rounded-xl px-4 py-3 text-xs text-rose-600 font-semibold">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="group w-full flex items-center justify-center gap-2 bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-white font-black text-sm py-3.5 rounded-2xl transition-all shadow-lg shadow-blue-500/20"
            >
              {loading ? <Loader2 className="w-5 h-5 animate-spin" /> : <>Continue <ArrowRight size={16} className="group-hover:translate-x-1 transition-transform" /></>}
            </button>
          </form>
        )}

        <div className="text-center">
          <Link href="/" className="inline-flex items-center gap-2 text-xs font-bold text-gray-600 hover:text-gray-700">
            <ArrowLeft size={13} /> Back to homepage
          </Link>
        </div>
      </div>
    </div>
  )
}
