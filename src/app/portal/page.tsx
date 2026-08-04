'use client'

import React, { useState, useEffect, useRef } from 'react'
import Link from 'next/link'
import { ChevronUp, Building2, CheckCircle2, ArrowRight, ExternalLink, Loader2, Globe, MapPin } from 'lucide-react'
import Image from 'next/image'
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

  // Filter logic: requires 3 or more characters to search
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

  // Keyboard navigation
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

  // Redirect to institution subdomain on selection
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
      className="min-h-screen bg-white text-gray-900 flex flex-col items-center justify-center p-4 antialiased font-sans select-none"
      onKeyDown={handleKeyDown}
    >
      <div className="w-full max-w-[480px] flex flex-col items-center space-y-6">
        
        {/* Brand Logo Header */}
        <a href="/" onClick={handleReturnHome} className="flex items-center gap-1 text-6xl sm:text-7xl font-black tracking-tight cursor-pointer my-3">
          <span className="text-gray-900">Campus</span>
          <span className="text-blue-600">Dex</span>
        </a>

        {/* Institution Selector Box (Squarish Design) */}
        <div className="w-full bg-white border border-gray-300 rounded-none shadow-sm overflow-hidden">
          
          {/* Box Header Bar */}
          <div className="px-4 py-2.5 bg-gray-50 border-b border-gray-200 text-sm font-medium text-gray-500 flex items-center justify-between">
            <span>Select your institution</span>
            <ChevronUp size={14} className="text-gray-400" />
          </div>

          {/* Search Box & List */}
          <div className="p-4 space-y-3">
            {/* Input Box (Squarish) */}
            <div className="relative">
              <input
                ref={inputRef}
                type="text"
                value={search}
                onChange={e => setSearch(e.target.value)}
                autoFocus
                className="w-full px-3 py-2 border border-gray-300 rounded-none text-sm font-medium text-gray-900 bg-white focus:outline-none focus:border-gray-500 shadow-sm placeholder:text-gray-400"
              />
            </div>

            {/* Content / Status */}
            {loading ? (
              <div className="py-4 flex items-center gap-2 text-sm text-gray-500 font-medium">
                <Loader2 className="w-4 h-4 animate-spin text-blue-600" />
                <span>Loading institutions...</span>
              </div>
            ) : !isSearchActive ? (
              /* Message when under 3 characters */
              <div className="py-3 px-1 text-sm text-gray-600 font-medium">
                Please enter 3 or more characters
              </div>
            ) : filtered.length === 0 ? (
              /* No matches found */
              <div className="py-4 px-1 text-sm text-gray-600 font-medium space-y-1">
                <div>No institution found matching &ldquo;{search}&rdquo;</div>
                <div className="text-xs text-gray-400">Try searching by slug (e.g. ge, dcrust, iitd, demo) or city.</div>
              </div>
            ) : (
              /* Filtered Institution Results List */
              <div ref={listRef} className="space-y-1.5 pt-1 max-h-[280px] overflow-y-auto">
                {filtered.map((inst, index) => {
                  const isSelected = index === selectedIndex
                  return (
                    <button
                      key={inst.id}
                      onClick={() => selectInstitution(inst)}
                      onMouseEnter={() => setSelectedIndex(index)}
                      className={`w-full flex items-center justify-between p-3 rounded-none border text-left transition-colors ${
                        isSelected
                          ? 'bg-blue-600 text-white border-blue-600'
                          : 'bg-white border-gray-200 hover:border-blue-400 text-gray-900'
                      }`}
                    >
                      <div className="text-sm font-bold truncate">
                        {inst.name}
                      </div>

                      <ExternalLink size={15} className={`shrink-0 ${isSelected ? 'text-white' : 'text-gray-400'}`} />
                    </button>
                  )
                })}
              </div>
            )}
          </div>
        </div>

        {/* Footer Link */}
        <div className="text-center">
          <a
            href="/"
            onClick={handleReturnHome}
            className="text-xs font-semibold text-gray-500 hover:text-gray-800 transition-colors cursor-pointer"
          >
            ← Return to homepage
          </a>
        </div>

      </div>
    </div>
  )
}
