'use client'

import React, { useState, useEffect, useRef } from 'react'
import { Search, Loader2, ArrowRight, MapPin } from 'lucide-react'
import { getAvailableInstitutions } from '@/actions/tenancy-resolver'
import { FALLBACK_INSTITUTIONS, type MinimalInstitution } from '@/lib/tenancy-fallback'

export default function PortalPage() {
  const [search, setSearch] = useState('')
  const [institutions, setInstitutions] = useState<MinimalInstitution[]>([])
  const [loading, setLoading] = useState(true)
  const [selectedIndex, setSelectedIndex] = useState<number>(0)

  const inputRef = useRef<HTMLInputElement>(null)
  const listRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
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

    return () => {
      isMounted = false
    }
  }, [])

  const isSearchActive = search.trim().length >= 3

  const filtered = isSearchActive
    ? institutions.filter(inst => {
        const s = search.toLowerCase().trim()
        return (
          inst.name.toLowerCase().includes(s) ||
          inst.slug.toLowerCase().includes(s) ||
          inst.code.toLowerCase().includes(s) ||
          (inst.city && inst.city.toLowerCase().includes(s)) ||
          (inst.state && inst.state.toLowerCase().includes(s))
        )
      })
    : []

  useEffect(() => {
    setSelectedIndex(0)
  }, [search])

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (!isSearchActive || filtered.length === 0) return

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

  const selectInstitution = (institution: MinimalInstitution) => {
    const host = window.location.host
    const protocol = window.location.protocol
    let targetUrl = ''

    if (host.includes('localhost') || host.includes('127.0.0.1')) {
      const port = window.location.port ? `:${window.location.port}` : ''
      targetUrl = `${protocol}//${institution.slug}.localhost${port}`
    } else {
      const domainParts = host.split('.')
      const baseDomain = domainParts.length >= 2 ? domainParts.slice(-2).join('.') : host
      targetUrl = `${protocol}//${institution.slug}.${baseDomain}`
    }

    window.location.href = targetUrl
  }

  const handleReturnHome = (e: React.MouseEvent) => {
    e.preventDefault()
    const host = window.location.host
    const protocol = window.location.protocol
    let rootUrl = ''

    if (host.includes('localhost') || host.includes('127.0.0.1')) {
      const port = window.location.port ? `:${window.location.port}` : ''
      rootUrl = `${protocol}//localhost${port}/`
    } else {
      const parts = host.split('.')
      const baseDomain = parts.length >= 2 ? parts.slice(-2).join('.') : host
      rootUrl = `${protocol}//${baseDomain}/`
    }

    window.location.href = rootUrl
  }

  return (
    <div
      className="min-h-screen bg-gradient-to-b from-[#F0F5FF] via-[#F5F8FF] to-[#EBF2FE] text-[#0B1736] flex flex-col justify-between items-center p-4 sm:p-6 md:p-8 antialiased font-sans select-none relative overflow-x-hidden"
      onKeyDown={handleKeyDown}
    >
      {/* Soft Ambient Radial Blur Orbs */}
      <div className="absolute top-12 left-1/4 w-48 sm:w-72 h-48 sm:h-72 bg-blue-300/30 rounded-full blur-3xl pointer-events-none" />
      <div className="absolute top-1/2 right-8 sm:right-16 w-56 sm:w-80 h-56 sm:h-80 bg-blue-200/40 rounded-full blur-3xl pointer-events-none" />

      {/* Background Soft Curved Wave Lines */}
      <div className="absolute inset-0 pointer-events-none overflow-hidden">
        <svg className="w-full h-full opacity-40" viewBox="0 0 1440 900" fill="none">
          <path d="M-100 400 C 300 250, 800 650, 1540 300 L 1540 900 L -100 900 Z" fill="url(#wave-grad-1)" />
          <path d="M-100 500 C 400 350, 900 700, 1540 450 L 1540 900 L -100 900 Z" fill="url(#wave-grad-2)" />
          <defs>
            <linearGradient id="wave-grad-1" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#2563EB" stopOpacity="0.04" />
              <stop offset="100%" stopColor="#3B82F6" stopOpacity="0.08" />
            </linearGradient>
            <linearGradient id="wave-grad-2" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.6" />
              <stop offset="100%" stopColor="#DBEAFE" stopOpacity="0.3" />
            </linearGradient>
          </defs>
        </svg>
      </div>

      {/* Top Left Dot Matrix (4x4 blue dots) - Hidden on Mobile to prevent logo collision */}
      <div className="hidden md:block absolute top-8 left-8 sm:top-10 sm:left-12 pointer-events-none z-0">
        <div className="grid grid-cols-4 gap-2.5 opacity-60">
          {[...Array(16)].map((_, i) => (
            <div key={i} className="w-1.5 h-1.5 rounded-full bg-[#3B82F6]" />
          ))}
        </div>
      </div>

      {/* Top Right Hexagonal Graduation Cap Badge - Hidden on Mobile to prevent logo collision */}
      <div className="hidden md:flex absolute top-8 right-8 sm:top-10 sm:right-12 pointer-events-none z-0">
        <div className="relative w-14 h-16 flex items-center justify-center">
          <svg viewBox="0 0 100 115" className="w-full h-full drop-shadow-sm">
            <path
              d="M50 0 L93.3 25 V75 L50 100 L6.7 75 V25 Z"
              fill="#FFFFFF"
              stroke="#BFDBFE"
              strokeWidth="3"
            />
          </svg>
          <svg className="w-7 h-7 text-[#2563EB] absolute inset-0 m-auto" viewBox="0 0 24 24" fill="currentColor">
            <path d="M12 3L1 9l11 6 9-4.91V17h2V9L12 3zM5 13.18v4L12 21l7-3.82v-4L12 17l-7-3.82z" />
          </svg>
        </div>
      </div>

      {/* Background Architectural Vector Illustrations (Hidden on mobile) */}
      {/* Left Campus Building Illustration */}
      <div className="absolute bottom-0 left-0 w-[440px] h-[360px] pointer-events-none hidden xl:block opacity-35 text-[#3B82F6] z-0">
        <svg viewBox="0 0 450 360" fill="none" stroke="currentColor" strokeWidth="1.25" strokeLinecap="round" strokeLinejoin="round" className="w-full h-full">
          <path d="M90 350 V 140 L 130 90 L 170 140 V 350" />
          <path d="M130 90 V 60 L 130 50" />
          <circle cx="130" cy="75" r="3" fill="currentColor" />
          <circle cx="130" cy="165" r="14" />
          <path d="M130 155 V 175 M 120 165 H 140" />
          <path d="M110 200 H 150 V 230 H 110 Z M 110 250 H 150 V 280 H 110 Z" />
          <path d="M10 350 H 90 V 200 H 10 Z" />
          <path d="M25 220 H 40 V 260 H 25 Z M 55 220 H 70 V 260 H 55 Z" />
          <path d="M25 280 H 40 V 320 H 25 Z M 55 280 H 70 V 320 H 55 Z" />
          <path d="M170 200 H 380 V 350 H 170 Z" />
          <path d="M170 200 L 275 140 L 380 200" />
          <circle cx="275" cy="175" r="8" />
          <path d="M200 230 V 350 M 230 230 V 350 M 260 230 V 350 M 290 230 V 350 M 320 230 V 350 M 350 230 V 350" />
          <path d="M185 230 H 365" />
          <path d="M170 350 H 420" />
          <path d="M210 320 H 340 M 195 330 H 355 M 180 340 H 370" />
          <path d="M30 350 Q 20 310 35 290 Q 50 310 40 350" fill="none" />
          <path d="M410 350 Q 395 320 410 300 Q 425 320 415 350" fill="none" />
        </svg>
      </div>

      {/* Right Modern Campus Building Illustration */}
      <div className="absolute bottom-0 right-0 w-[420px] h-[360px] pointer-events-none hidden xl:block opacity-35 text-[#3B82F6] z-0">
        <svg viewBox="0 0 420 360" fill="none" stroke="currentColor" strokeWidth="1.25" strokeLinecap="round" strokeLinejoin="round" className="w-full h-full">
          <path d="M40 350 V 160 H 380 V 350 Z" />
          <path d="M40 160 L 210 110 L 380 160" />
          <path d="M70 190 H 120 V 240 H 70 Z M 150 190 H 200 V 240 H 150 Z M 230 190 H 280 V 240 H 230 Z M 310 190 H 360 V 240 H 310 Z" />
          <path d="M70 260 H 120 V 310 H 70 Z M 150 260 H 200 V 310 H 150 Z M 230 260 H 280 V 310 H 230 Z M 310 260 H 360 V 310 H 310 Z" />
          <path d="M95 190 V 240 M 70 215 H 120 M 175 190 V 240 M 150 215 H 200 M 255 190 V 240 M 230 215 H 280 M 335 190 V 240 M 310 215 H 360" />
          <path d="M95 260 V 310 M 70 285 H 120 M 175 260 V 310 M 150 285 H 200 M 255 260 V 310 M 230 285 H 280 M 335 260 V 310 M 310 285 H 360" />
          <path d="M20 350 H 400" />
          <path d="M360 350 Q 350 320 365 300 Q 380 320 370 350" />
        </svg>
      </div>

      {/* Top Header Section */}
      <div className="w-full max-w-lg mx-auto flex flex-col items-center text-center mt-3 sm:mt-8 z-10 px-2">
        {/* CampusDex Logo */}
        <a
          href="/"
          onClick={handleReturnHome}
          className="flex items-center justify-center text-4xl sm:text-5xl md:text-6xl font-black tracking-tight cursor-pointer hover:opacity-95 transition-opacity mb-2 sm:mb-3"
        >
          <span className="text-[#0B1736]">Campus</span>
          <span className="text-[#2563EB]">Dex</span>
        </a>

        {/* Welcome Heading */}
        <h1 className="text-xl sm:text-2xl md:text-3xl font-extrabold text-[#0B1736] tracking-tight">
          Welcome to CampusDex
        </h1>

        {/* Subtitle */}
        <p className="text-xs sm:text-sm md:text-[15px] text-[#64748B] max-w-xs sm:max-w-sm mt-1 sm:mt-1.5 leading-snug px-1">
          Discover your campus community, events,<br className="hidden sm:inline" />
          and clubs – all in one place.
        </p>
      </div>

      {/* Center Institution Selector Card */}
      <div className="w-full max-w-[460px] mx-auto my-6 sm:my-8 z-10 px-1 sm:px-0">
        <div className="relative bg-white rounded-2xl sm:rounded-[28px] border border-blue-100/80 shadow-[0_20px_50px_rgba(37,99,235,0.07)] p-5 sm:p-8">
          
          {/* Top Overlapping Blue Circular Badge */}
          <div className="w-12 h-12 sm:w-14 sm:h-14 rounded-full bg-gradient-to-b from-[#2563EB] to-[#1D4ED8] text-white flex items-center justify-center shadow-lg shadow-blue-500/30 ring-4 ring-white absolute -top-6 sm:-top-7 left-1/2 -translate-x-1/2">
            <svg className="w-5 h-5 sm:w-7 sm:h-7" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M2 22h20 M4 18h16 M3 10l9-7 9 7 M5 10v8 M9 10v8 M15 10v8 M19 10v8" />
            </svg>
          </div>

          {/* Card Title & Subtitle */}
          <div className="text-center mt-2 sm:mt-3 mb-5 sm:mb-6">
            <h2 className="text-lg sm:text-[22px] font-bold text-[#0B1736] tracking-tight">
              Select your institution
            </h2>
            <p className="text-xs sm:text-sm text-[#64748B] mt-0.5 sm:mt-1">
              Search for your college or university to continue
            </p>
          </div>

          {/* Search Box & Status */}
          <div className="space-y-3.5 sm:space-y-4">
            {/* Search Input Box */}
            <div className="relative">
              <div className="absolute inset-y-0 left-0 pl-3.5 sm:pl-4 flex items-center pointer-events-none text-[#64748B]">
                <Search className="w-4 h-4 sm:w-5 sm:h-5" />
              </div>
              <input
                ref={inputRef}
                type="text"
                value={search}
                onChange={e => setSearch(e.target.value)}
                autoFocus
                placeholder="Type at least 3 characters to search..."
                className="w-full pl-10 sm:pl-11 pr-4 py-2.5 sm:py-3 bg-[#F8FAFC] border border-[#CBD5E1] rounded-xl sm:rounded-2xl text-xs sm:text-sm text-[#0B1736] placeholder:text-[#94A3B8] focus:outline-none focus:bg-white focus:border-[#2563EB] focus:ring-4 focus:ring-[#2563EB]/10 transition-all"
              />
            </div>

            {/* Default State: Under 3 Characters */}
            {loading ? (
              <div className="py-4 flex items-center justify-center gap-2 text-xs sm:text-sm text-[#64748B]">
                <Loader2 className="w-4 h-4 animate-spin text-[#2563EB]" />
                <span>Loading institutions...</span>
              </div>
            ) : !isSearchActive ? (
              <div className="flex items-center gap-2 pt-0.5 text-xs sm:text-sm text-[#64748B]">
                <div className="w-4 h-4 rounded-full bg-[#2563EB] text-white flex items-center justify-center shrink-0 font-bold text-[10px]">
                  i
                </div>
                <span>Please enter 3 or more characters</span>
              </div>
            ) : filtered.length === 0 ? (
              /* No Results State */
              <div className="py-5 px-2 text-center space-y-1 text-xs sm:text-sm text-[#64748B]">
                <div>No institution found matching &ldquo;{search}&rdquo;</div>
                <div className="text-[11px] sm:text-xs text-[#94A3B8]">Try searching by name, slug (e.g. ge, dcrust, iitd), or city.</div>
              </div>
            ) : (
              /* Filtered Institution Results List */
              <div ref={listRef} className="space-y-2 pt-1 max-h-[260px] overflow-y-auto pr-1">
                {filtered.map((inst, index) => {
                  const isSelected = index === selectedIndex
                  return (
                    <button
                      key={inst.id}
                      onClick={() => selectInstitution(inst)}
                      onMouseEnter={() => setSelectedIndex(index)}
                      className={`w-full flex items-center justify-between p-3 rounded-xl border text-left transition-all duration-150 ${
                        isSelected
                          ? 'bg-[#2563EB] text-white border-[#2563EB] shadow-md shadow-blue-500/20'
                          : 'bg-white border-[#E2E8F0] hover:border-[#93C5FD] hover:bg-[#F8FAFC] text-[#0B1736]'
                      }`}
                    >
                      <div className="flex items-center gap-2.5 sm:gap-3 min-w-0 pr-2">
                        <div
                          className={`w-8 h-8 sm:w-9 sm:h-9 rounded-lg flex items-center justify-center font-extrabold text-xs shrink-0 ${
                            isSelected
                              ? 'bg-white/20 text-white'
                              : 'bg-[#F1F5F9] text-[#2563EB] border border-[#E2E8F0]'
                          }`}
                        >
                          {inst.code || inst.slug.toUpperCase().slice(0, 3)}
                        </div>
                        <div className="min-w-0">
                          <div className="text-xs sm:text-sm font-bold truncate">
                            {inst.name}
                          </div>
                          {inst.city && (
                            <div className={`text-[11px] sm:text-xs flex items-center gap-1 ${isSelected ? 'text-blue-100' : 'text-[#64748B]'}`}>
                              <MapPin className="w-2.5 h-2.5 sm:w-3 sm:h-3" />
                              <span>{inst.city}{inst.state ? `, ${inst.state}` : ''}</span>
                            </div>
                          )}
                        </div>
                      </div>

                      <ArrowRight className={`w-4 h-4 shrink-0 ${isSelected ? 'text-white' : 'text-[#94A3B8]'}`} />
                    </button>
                  )
                })}
              </div>
            )}
          </div>
        </div>

        {/* Return to Homepage Link */}
        <div className="text-center mt-4 sm:mt-5">
          <a
            href="/"
            onClick={handleReturnHome}
            className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-semibold text-[#2563EB] hover:text-[#1D4ED8] transition-colors"
          >
            <span>←  Return to homepage</span>
          </a>
        </div>
      </div>

      {/* Bottom Feature Cards Row */}
      <div className="w-full max-w-2xl mx-auto flex flex-col sm:flex-row items-stretch sm:items-center justify-center gap-3 sm:gap-10 z-10 mb-2 sm:mb-4 px-2">
        
        {/* Feature 1: Secure & Trusted */}
        <div className="flex items-center gap-3 bg-white/50 sm:bg-transparent backdrop-blur-xs sm:backdrop-blur-none p-2.5 sm:p-0 rounded-xl sm:rounded-none border border-blue-100/50 sm:border-none shadow-xs sm:shadow-none max-w-xs mx-auto w-full sm:w-auto">
          <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-full bg-[#E0EDFF] text-[#2563EB] flex items-center justify-center shrink-0">
            <svg className="w-4 h-4 sm:w-5 sm:h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
              <path d="m9 12 2 2 4-4" />
            </svg>
          </div>
          <div>
            <div className="text-xs font-bold text-[#0B1736]">Secure & Trusted</div>
            <div className="text-[11px] text-[#64748B]">Your data is safe with us</div>
          </div>
        </div>

        {/* Feature 2: Campus Community */}
        <div className="flex items-center gap-3 bg-white/50 sm:bg-transparent backdrop-blur-xs sm:backdrop-blur-none p-2.5 sm:p-0 rounded-xl sm:rounded-none border border-blue-100/50 sm:border-none shadow-xs sm:shadow-none max-w-xs mx-auto w-full sm:w-auto">
          <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-full bg-[#E0EDFF] text-[#2563EB] flex items-center justify-center shrink-0">
            <svg className="w-4 h-4 sm:w-5 sm:h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
              <circle cx="9" cy="7" r="4" />
              <path d="M22 21v-2a4 4 0 0 0-3-3.87" />
              <path d="M16 3.13a4 4 0 0 1 0 7.75" />
            </svg>
          </div>
          <div>
            <div className="text-xs font-bold text-[#0B1736]">Campus Community</div>
            <div className="text-[11px] text-[#64748B]">Connect. Engage. Grow.</div>
          </div>
        </div>

        {/* Feature 3: All in One Place */}
        <div className="flex items-center gap-3 bg-white/50 sm:bg-transparent backdrop-blur-xs sm:backdrop-blur-none p-2.5 sm:p-0 rounded-xl sm:rounded-none border border-blue-100/50 sm:border-none shadow-xs sm:shadow-none max-w-xs mx-auto w-full sm:w-auto">
          <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-full bg-[#E0EDFF] text-[#2563EB] flex items-center justify-center shrink-0">
            <svg className="w-4 h-4 sm:w-5 sm:h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2" />
            </svg>
          </div>
          <div>
            <div className="text-xs font-bold text-[#0B1736]">All in One Place</div>
            <div className="text-[11px] text-[#64748B]">Events, Clubs & More</div>
          </div>
        </div>

      </div>
    </div>
  )
}
