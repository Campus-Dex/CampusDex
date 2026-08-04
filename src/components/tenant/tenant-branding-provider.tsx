'use client'

import React, { createContext, useContext, useEffect, useState } from 'react'
import type { TenantInstitution } from '@/lib/tenancy-fallback'

interface TenantContextType {
  institution: TenantInstitution | null
  tenantSlug: string | null
  isTenantDomain: boolean
  loading: boolean
}

const TenantContext = createContext<TenantContextType>({
  institution: null,
  tenantSlug: null,
  isTenantDomain: false,
  loading: false,
})

function hexToHsl(hex: string): string {
  let c = (hex || '#2563eb').replace('#', '')
  if (c.length === 3) c = c.split('').map(x => x + x).join('')
  const num = parseInt(c, 16)
  const r = (num >> 16) / 255
  const g = ((num >> 8) & 0xff) / 255
  const b = (num & 0xff) / 255

  const max = Math.max(r, g, b)
  const min = Math.min(r, g, b)
  let h = 0
  let s = 0
  const l = (max + min) / 2

  if (max !== min) {
    const d = max - min
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min)
    switch (max) {
      case r:
        h = (g - b) / d + (g < b ? 6 : 0)
        break
      case g:
        h = (b - r) / d + 2
        break
      case b:
        h = (r - g) / d + 4
        break
    }
    h /= 6
  }

  return `${Math.round(h * 360)} ${Math.round(s * 100)}% ${Math.round(l * 100)}%`
}

export function TenantBrandingProvider({
  institution,
  tenantSlug,
  children,
}: {
  institution: TenantInstitution | null
  tenantSlug: string | null
  children: React.ReactNode
}) {
  const isTenantDomain = Boolean(tenantSlug && tenantSlug !== 'admin')

  useEffect(() => {
    if (!institution) return

    const root = document.documentElement
    const primaryHsl = hexToHsl(institution.primaryColor)
    const secondaryHsl = hexToHsl(institution.secondaryColor)

    // Inject tenant dynamic branding CSS variables
    root.style.setProperty('--primary', primaryHsl)
    root.style.setProperty('--secondary', secondaryHsl)
    root.style.setProperty('--tenant-primary', institution.primaryColor)
    root.style.setProperty('--tenant-secondary', institution.secondaryColor)

    // Update document title for institution subdomain
    if (institution.name) {
      document.title = `${institution.name} | CampusDex`
    }
  }, [institution])

  return (
    <TenantContext.Provider
      value={{
        institution,
        tenantSlug,
        isTenantDomain,
        loading: false,
      }}
    >
      {children}
    </TenantContext.Provider>
  )
}

export function useTenant() {
  return useContext(TenantContext)
}
