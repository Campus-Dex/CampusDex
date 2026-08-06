import { createClient, withCookies } from '../supabase'
import { extractSkillsFromCertificate } from '../lib/ai'
import { isOptionalString } from '../lib/validate'

// Replaces the main app's direct @/lib/ai import in actions/ai.ts, so the
// Gemini SDK doesn't have to be bundled there.
export async function handleExtractSkills(request: Request): Promise<Response> {
  const { supabase, outgoing } = createClient(request)

  try {
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) {
      return withCookies(Response.json({ error: 'Unauthorized' }, { status: 401 }), outgoing)
    }

    const { title, issuer, platform } = await request.json() as {
      title?: string
      issuer?: string
      platform?: string
    }

    if (
      !isOptionalString(title, 300) ||
      !isOptionalString(issuer, 300) ||
      !isOptionalString(platform, 300)
    ) {
      return withCookies(Response.json({ error: 'Certificate details exceed allowed length' }, { status: 400 }), outgoing)
    }

    const skills = await extractSkillsFromCertificate(title || '', issuer || '', platform || '')

    return withCookies(Response.json({ skills }), outgoing)
  } catch (error: any) {
    console.error('Skill extraction error:', error)
    return withCookies(Response.json({ error: error.message || 'Failed to extract skills' }, { status: 500 }), outgoing)
  }
}
