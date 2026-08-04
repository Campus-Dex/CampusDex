'use client'

import React, { useState, useEffect, useRef } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import {
  Search,
  Building2,
  MapPin,
  CheckCircle2,
  ArrowRight,
  Clock,
  Sparkles,
  X,
  Loader2,
  Globe,
  ExternalLink
} from 'lucide-react'
import Image from 'next/image'
import { getAvailableInstitutions } from '@/actions/tenancy-resolver'
import { FALLBACK_INSTITUTIONS, type MinimalInstitution } from '@/lib/tenancy-fallback'

interface InstitutionSelectorModalProps {
  isOpen: boolean
  onClose: () => void
}

const RECENT_KEY = 'campusdex_recent_institutions'

export function InstitutionSelectorModal({ isOpen, onClose }: InstitutionSelectorModalProps) {
  const [search, setSearch] = useState('')
  const [institutions, setInstitutions] = useState<MinimalInstitution[]>([])
  const [loading, setLoading] = useState(true)
  const [selectedIndex, setSelectedIndex] = useState<number>(0)
  const [recentSlugs, setRecentSlugs] = useState<string[]>([])
  
  const inputRef = useRef<HTMLInputElement>(null)
  const listRef = useRef<HTMLDivElement>(null)

  // Load available institutions & recent items
  useEffect(() => {
    if (!isOpen) return

    let isMounted = true
    setLoading(true)

    getAvailableInstitutions()
      .then(data => {
        if (isMounted) {
          setInstitutions(data.length > 0 ? data : FALLBACK_INSTITUTIONS)
          setLoading(false)
        }
      })
      .catch(() => {
        if (isMounted) {
          setInstitutions(FALLBACK_INSTITUTIONS)
          setLoading(false)
        }
      })

    try {
      const stored = localStorage.getItem(RECENT_KEY)
      if (stored) {
        setRecentSlugs(JSON.parse(stored))
      }
    } catch {
      // ignore localstorage errors
    }

    // Auto-focus input after modal transition
    const timer = setTimeout(() => inputRef.current?.focus(), 50)
    return () => {
      isMounted = false
      clearTimeout(timer)
    }
  }, [isOpen])

  // Filter institutions by search term
  const filtered = institutions.filter(inst => {
    if (!search.trim()) return true
    const s = search.toLowerCase().trim()
    return (
      inst.name.toLowerCase().includes(s) ||
      inst.slug.toLowerCase().includes(s) ||
      inst.code.toLowerCase().includes(s) ||
      (inst.city && inst.city.toLowerCase().includes(s)) ||
      (inst.state && inst.state.toLowerCase().includes(s))
    )
  })

  // Recent institutions list
  const recentInstitutions = institutions.filter(i => recentSlugs.includes(i.slug))

  // Keyboard navigation logic
  useEffect(() => {
    setSelectedIndex(0)
  }, [search])

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') {
      onClose()
      return
    }
    if (filtered.length === 0) return

    if (e.key === 'ArrowDown') {
      e.preventDefault()
      setSelectedIndex(prev => (prev + 1) % filtered.length)
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      setSelectedIndex(prev => (prev - 1 + filtered.length) % filtered.length)
    } else if (e.key === 'Enter') {
      e.preventDefault()
      if (filtered[selectedIndex]) {
        selectInstitution(filtered[selectedIndex])
      }
    }
  }

  // Scroll active item into view
  useEffect(() => {
    if (listRef.current && filtered.length > 0) {
      const activeEl = listRef.current.children[selectedIndex] as HTMLElement
      if (activeEl) {
        activeEl.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
      }
    }
  }, [selectedIndex, filtered.length])

  // On Institution Selection -> Save to Recent & Redirect to Subdomain
  const selectInstitution = (institution: MinimalInstitution) => {
    try {
      const updated = Array.from(new Set([institution.slug, ...recentSlugs])).slice(0, 5)
      localStorage.setItem(RECENT_KEY, JSON.stringify(updated))
    } catch {
      // ignore storage errors
    }

    const host = window.location.host
    const protocol = window.location.protocol
    let targetUrl = ''

    // Localhost dev handling
    if (host.includes('localhost') || host.includes('127.0.0.1')) {
      const port = window.location.port ? `:${window.location.port}` : ''
      targetUrl = `${protocol}//${institution.slug}.localhost${port}`
    } else {
      // Production domain handling: ge.campusdex.com
      const domainParts = host.split('.')
      const baseDomain = domainParts.length >= 2 ? domainParts.slice(-2).join('.') : host
      targetUrl = `${protocol}//${institution.slug}.${baseDomain}`
    }

    window.location.href = targetUrl
  }

  if (!isOpen) return null

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-[200] flex items-center justify-center p-4 sm:p-6 overflow-y-auto">
        {/* Backdrop */}
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
          className="fixed inset-0 bg-black/70 backdrop-blur-md"
        />

        {/* Modal Window */}
        <motion.div
          initial={{ opacity: 0, scale: 0.95, y: 10 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.95, y: 10 }}
          transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
          className="relative w-full max-w-2xl bg-white dark:bg-[#0c0c12] border border-gray-200 dark:border-white/10 rounded-3xl shadow-2xl overflow-hidden z-10 flex flex-col max-h-[85vh]"
          onKeyDown={handleKeyDown}
        >
          {/* Header */}
          <div className="p-6 border-b border-gray-100 dark:border-white/5 space-y-4 bg-gray-50/50 dark:bg-white/[0.02]">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="w-10 h-10 rounded-2xl bg-blue-50 dark:bg-blue-950/50 flex items-center justify-center text-blue-600 dark:text-blue-400">
                  <Building2 size={20} />
                </div>
                <div>
                  <h2 className="text-xl font-extrabold text-gray-900 dark:text-white tracking-tight">
                    Select Your Institution
                  </h2>
                  <p className="text-xs font-semibold text-gray-500 dark:text-white/40">
                    Search your college to access your dedicated campus portal
                  </p>
                </div>
              </div>
              <button
                onClick={onClose}
                className="w-9 h-9 rounded-full bg-gray-100 dark:bg-white/5 hover:bg-gray-200 dark:hover:bg-white/10 flex items-center justify-center text-gray-500 dark:text-white/60 transition-colors"
              >
                <X size={18} />
              </button>
            </div>

            {/* Instant Search Bar */}
            <div className="relative">
              <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400 dark:text-white/30" />
              <input
                ref={inputRef}
                type="text"
                value={search}
                onChange={e => setSearch(e.target.value)}
                placeholder="Search by college name, slug (e.g. ge, dcrust, iitd), or city..."
                className="w-full pl-12 pr-10 py-3.5 rounded-2xl bg-white dark:bg-[#14141f] border border-gray-200 dark:border-white/10 text-sm font-semibold text-gray-900 dark:text-white placeholder:text-gray-400 dark:placeholder:text-white/30 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent transition-all shadow-sm"
              />
              {search && (
                <button
                  onClick={() => setSearch('')}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-bold text-gray-400 hover:text-gray-600 dark:hover:text-white px-2 py-1"
                >
                  Clear
                </button>
              )}
            </div>
          </div>

          {/* Modal Content / List */}
          <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-6">

            {/* Loading State */}
            {loading ? (
              <div className="py-12 flex flex-col items-center justify-center text-center space-y-3">
                <Loader2 className="w-8 h-8 animate-spin text-blue-500" />
                <p className="text-xs font-bold text-gray-400">Loading campus registry...</p>
              </div>
            ) : filtered.length === 0 ? (
              /* Empty State */
              <div className="py-12 text-center space-y-3">
                <div className="w-14 h-14 rounded-2xl bg-rose-50 dark:bg-rose-950/30 text-rose-500 mx-auto flex items-center justify-center">
                  <Building2 size={28} />
                </div>
                <h3 className="text-base font-black text-gray-900 dark:text-white">
                  No institution found for &ldquo;{search}&rdquo;
                </h3>
                <p className="text-xs text-gray-500 dark:text-white/40 max-w-sm mx-auto">
                  Check for typos or try searching by city or abbreviation. Need to onboard your institution? Contact us.
                </p>
              </div>
            ) : (
              <>
                {/* Recent Institutions Section (if search is empty) */}
                {!search && recentInstitutions.length > 0 && (
                  <div className="space-y-2.5">
                    <div className="flex items-center gap-2 text-xs font-black uppercase tracking-wider text-gray-600 dark:text-white/50">
                      <Clock size={12} className="text-blue-500" /> Recent Campus Visited
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {recentInstitutions.map(inst => (
                        <button
                          key={`recent-${inst.slug}`}
                          onClick={() => selectInstitution(inst)}
                          className="flex items-center justify-between p-3 rounded-2xl border border-blue-500/20 bg-blue-50/40 dark:bg-blue-950/20 hover:bg-blue-50 dark:hover:bg-blue-950/40 text-left transition-all group"
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            {inst.logoUrl ? (
                              <div className="relative w-8 h-8 rounded-xl overflow-hidden shrink-0 border border-gray-200 dark:border-white/10">
                                <Image src={inst.logoUrl} alt={inst.name} fill className="object-cover" />
                              </div>
                            ) : (
                              <div
                                className="w-8 h-8 rounded-xl flex items-center justify-center text-xs font-black text-white shrink-0"
                                style={{ backgroundColor: inst.primaryColor }}
                              >
                                {inst.code}
                              </div>
                            )}
                            <div className="min-w-0">
                              <div className="text-xs font-extrabold text-gray-900 dark:text-white truncate flex items-center gap-1">
                                {inst.name}
                                {inst.verified && <CheckCircle2 size={12} className="text-blue-500 shrink-0" fill="currentColor" />}
                              </div>
                              <div className="text-[10px] font-bold text-gray-400 dark:text-white/40">
                                {inst.slug}.campusdex.com
                              </div>
                            </div>
                          </div>
                          <ArrowRight size={14} className="text-blue-500 group-hover:translate-x-1 transition-transform shrink-0" />
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {/* Main Results List */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-xs font-black uppercase tracking-wider text-gray-600 dark:text-white/50">
                    <span className="flex items-center gap-1.5">
                      <Sparkles size={12} className="text-amber-500" /> Active Campus Registry ({filtered.length})
                    </span>
                    <span className="text-[10px] font-semibold text-gray-600 dark:text-white/50">
                      Use ↑ ↓ keys &amp; Enter to select
                    </span>
                  </div>

                  <div ref={listRef} className="space-y-2">
                    {filtered.map((inst, index) => {
                      const isSelected = index === selectedIndex
                      return (
                        <button
                          key={inst.id}
                          onClick={() => selectInstitution(inst)}
                          onMouseEnter={() => setSelectedIndex(index)}
                          className={`w-full flex items-center justify-between p-3.5 rounded-2xl border text-left transition-all duration-150 ${
                            isSelected
                              ? 'bg-blue-600 text-white border-blue-600 shadow-md shadow-blue-500/20 scale-[1.01]'
                              : 'bg-white dark:bg-[#12121c] border-gray-100 dark:border-white/5 hover:border-blue-500/30 text-gray-900 dark:text-white'
                          }`}
                        >
                          <div className="flex items-center gap-3.5 min-w-0">
                            {/* Logo Avatar */}
                            {inst.logoUrl ? (
                              <div className="relative w-10 h-10 rounded-2xl overflow-hidden shrink-0 border border-white/20 bg-gray-100 dark:bg-white/10 shadow-sm">
                                <Image src={inst.logoUrl} alt={inst.name} fill className="object-cover" />
                              </div>
                            ) : (
                              <div
                                className="w-10 h-10 rounded-2xl flex items-center justify-center text-sm font-black text-white shrink-0 shadow-sm"
                                style={{ backgroundColor: inst.primaryColor }}
                              >
                                {inst.code}
                              </div>
                            )}

                            {/* Details */}
                            <div className="min-w-0 space-y-0.5">
                              <div className="flex items-center gap-1.5 flex-wrap">
                                <span className={`text-sm font-black tracking-tight truncate ${isSelected ? 'text-white' : 'text-gray-900 dark:text-white'}`}>
                                  {inst.name}
                                </span>
                                {inst.verified && (
                                  <CheckCircle2
                                    size={14}
                                    className={isSelected ? 'text-white shrink-0' : 'text-blue-500 shrink-0'}
                                    fill="currentColor"
                                  />
                                )}
                              </div>

                              <div className="flex items-center gap-3 text-xs font-semibold">
                                <span className={`inline-flex items-center gap-1 ${isSelected ? 'text-blue-100' : 'text-gray-600 dark:text-white/50'}`}>
                                  <Globe size={11} /> {inst.slug}.campusdex.com
                                </span>
                                {(inst.city || inst.state) && (
                                  <span className={`inline-flex items-center gap-1 ${isSelected ? 'text-blue-100' : 'text-gray-600 dark:text-white/50'}`}>
                                    <MapPin size={11} /> {[inst.city, inst.state].filter(Boolean).join(', ')}
                                  </span>
                                )}
                              </div>
                            </div>
                          </div>

                          {/* Action Icon */}
                          <div className="flex items-center gap-2 shrink-0 pl-2">
                            <span
                              className={`hidden sm:inline-block text-[10px] font-black uppercase tracking-wider px-2.5 py-1 rounded-full ${
                                isSelected ? 'bg-white/20 text-white' : 'bg-gray-100 dark:bg-white/10 text-gray-500 dark:text-white/60'
                              }`}
                            >
                              {inst.code}
                            </span>
                            <ExternalLink size={16} className={isSelected ? 'text-white' : 'text-gray-400 dark:text-white/30'} />
                          </div>
                        </button>
                      )
                    })}
                  </div>
                </div>
              </>
            )}

          </div>

          {/* Footer note */}
          <div className="p-4 border-t border-gray-100 dark:border-white/5 bg-gray-50/50 dark:bg-white/[0.02] text-center text-xs font-bold text-gray-600 dark:text-white/50 flex items-center justify-between">
            <span>Powered by CampusDex Multi-Tenant OS</span>
            <span>All campus data is strictly isolated &amp; encrypted</span>
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  )
}
