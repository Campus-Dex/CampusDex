'use server'

import { createClient } from '@/lib/supabase/server'
import {
  FALLBACK_INSTITUTIONS,
  type TenantInstitution,
  type MinimalInstitution,
} from '@/lib/tenancy-fallback'

/**
 * Resolves an institution tenant by slug or domain.
 */
export async function getInstitutionBySlug(slug: string): Promise<TenantInstitution | null> {
  const clean = (slug || '').trim().toLowerCase()
  if (!clean) return null

  try {
    const supabase = await createClient()
    const { data, error } = await supabase.rpc('resolve_institution', { p_domain: clean })

    if (!error && data) {
      const row = Array.isArray(data) ? data[0] : data
      if (row && row.id) {
        return {
          id: row.id,
          name: row.name,
          code: row.code,
          slug: row.slug || clean,
          logoUrl: row.logo_url ?? null,
          coverImage: row.cover_image ?? null,
          primaryColor: row.primary_color || '#2563eb',
          secondaryColor: row.secondary_color || '#1d4ed8',
          website: row.website ?? null,
          email: row.email ?? null,
          phone: row.phone ?? null,
          city: row.city ?? null,
          state: row.state ?? null,
          verified: row.verified ?? true,
          organizationId: row.organization_id,
          orgName: row.org_name,
          orgSlug: row.org_slug,
        }
      }
    }
  } catch (e) {
    console.warn('Database institution lookup error, falling back to pre-seeded static data:', e)
  }

  // Fallback to pre-seeded static list if DB query returns null or fails
  const fallback = FALLBACK_INSTITUTIONS.find(i => i.slug === clean || i.code.toLowerCase() === clean)
  return fallback || null
}

/**
 * Returns all active institutions for the College Selector component.
 */
export async function getAvailableInstitutions(searchQuery?: string): Promise<MinimalInstitution[]> {
  const query = (searchQuery || '').trim().toLowerCase()

  try {
    const supabase = await createClient()
    const { data, error } = await supabase.rpc('get_active_institutions')

    if (!error && data && Array.isArray(data) && data.length > 0) {
      const mapped: MinimalInstitution[] = data.map((row: any) => ({
        id: row.id,
        name: row.name,
        code: row.code,
        slug: row.slug,
        logoUrl: row.logo_url ?? null,
        primaryColor: row.primary_color || '#2563eb',
        secondaryColor: row.secondary_color || '#1d4ed8',
        city: row.city ?? null,
        state: row.state ?? null,
        verified: row.verified ?? true,
      }))

      if (query) {
        return mapped.filter(
          i =>
            i.name.toLowerCase().includes(query) ||
            i.slug.toLowerCase().includes(query) ||
            i.code.toLowerCase().includes(query) ||
            (i.city && i.city.toLowerCase().includes(query)) ||
            (i.state && i.state.toLowerCase().includes(query))
        )
      }
      return mapped
    }
  } catch (e) {
    console.warn('Database query failed for active institutions, using fallback list:', e)
  }

  // Fallback list
  const fallbackList: MinimalInstitution[] = FALLBACK_INSTITUTIONS.map(i => ({
    id: i.id,
    name: i.name,
    code: i.code,
    slug: i.slug,
    logoUrl: i.logoUrl,
    primaryColor: i.primaryColor,
    secondaryColor: i.secondaryColor,
    city: i.city,
    state: i.state,
    verified: i.verified,
  }))

  if (query) {
    return fallbackList.filter(
      i =>
        i.name.toLowerCase().includes(query) ||
        i.slug.toLowerCase().includes(query) ||
        i.code.toLowerCase().includes(query) ||
        (i.city && i.city.toLowerCase().includes(query)) ||
        (i.state && i.state.toLowerCase().includes(query))
    )
  }

  return fallbackList
}

/**
 * Returns fallback institution array.
 */
export async function getFallbackInstitutions(): Promise<TenantInstitution[]> {
  return FALLBACK_INSTITUTIONS
}
