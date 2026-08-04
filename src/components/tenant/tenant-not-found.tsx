'use client'

import React, { useState } from 'react'
import { AlertCircle, Building2, ArrowLeft, Search } from 'lucide-react'
import { InstitutionSelectorModal } from '@/components/landing/institution-selector-modal'

interface TenantNotFoundProps {
  slug: string
}

export function TenantNotFound({ slug }: TenantNotFoundProps) {
  const [selectorOpen, setSelectorOpen] = useState(false)

  const handleGoHome = () => {
    const host = window.location.host
    const protocol = window.location.protocol
    let rootUrl = ''

    if (host.includes('localhost') || host.includes('127.0.0.1')) {
      const port = window.location.port ? `:${window.location.port}` : ''
      rootUrl = `${protocol}//localhost${port}`
    } else {
      const parts = host.split('.')
      const baseDomain = parts.length >= 2 ? parts.slice(-2).join('.') : host
      rootUrl = `${protocol}//${baseDomain}`
    }

    window.location.href = rootUrl
  }

  return (
    <div className="min-h-screen bg-[#f8f8fc] dark:bg-[#07070a] text-gray-900 dark:text-white flex items-center justify-center p-6">
      <div className="w-full max-w-lg text-center space-y-8 bg-white dark:bg-[#0c0c12] p-8 sm:p-12 rounded-3xl border border-gray-200 dark:border-white/10 shadow-2xl">
        {/* Icon */}
        <div className="w-20 h-20 rounded-3xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200/50 dark:border-rose-900/30 text-rose-500 mx-auto flex items-center justify-center shadow-lg">
          <AlertCircle size={40} />
        </div>

        {/* Text */}
        <div className="space-y-3">
          <span className="inline-flex items-center gap-1.5 px-3.5 py-1 rounded-full text-xs font-black uppercase tracking-wider bg-rose-100 dark:bg-rose-950/50 text-rose-600 dark:text-rose-400">
            Unknown Institution Subdomain
          </span>
          <h1 className="text-3xl font-black tracking-tight text-gray-900 dark:text-white">
            Institution Not Found
          </h1>
          <p className="text-sm font-semibold text-gray-500 dark:text-white/50 leading-relaxed">
            The institution handle <code className="bg-gray-100 dark:bg-white/10 px-2 py-0.5 rounded text-blue-600 dark:text-blue-400 font-mono">{slug}</code> is not registered on CampusDex or may have been renamed.
          </p>
        </div>

        {/* Action Buttons */}
        <div className="space-y-3 pt-2">
          <button
            onClick={() => setSelectorOpen(true)}
            className="w-full flex items-center justify-center gap-2 bg-blue-600 hover:bg-blue-500 text-white font-black text-sm py-4 rounded-2xl transition-all shadow-lg shadow-blue-500/25"
          >
            <Search size={18} /> Search Registered Institutions
          </button>
          
          <button
            onClick={handleGoHome}
            className="w-full flex items-center justify-center gap-2 bg-gray-100 dark:bg-white/5 hover:bg-gray-200 dark:hover:bg-white/10 text-gray-700 dark:text-white/80 font-bold text-sm py-3.5 rounded-2xl transition-all"
          >
            <ArrowLeft size={16} /> Return to Main Landing Page
          </button>
        </div>

        {/* Footer */}
        <div className="pt-4 border-t border-gray-100 dark:border-white/5 text-xs text-gray-400 dark:text-white/30 flex items-center justify-center gap-2">
          <Building2 size={14} /> CampusDex Multi-Tenant Platform
        </div>
      </div>

      {/* College Selector Modal */}
      <InstitutionSelectorModal
        isOpen={selectorOpen}
        onClose={() => setSelectorOpen(false)}
      />
    </div>
  )
}
