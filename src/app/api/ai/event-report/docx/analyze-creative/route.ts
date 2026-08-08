import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { GoogleGenerativeAI } from '@google/generative-ai'

function isValidBase64Image(creativeImage?: any): boolean {
  if (!creativeImage || typeof creativeImage !== 'object') return false
  if (!creativeImage.base64 || typeof creativeImage.base64 !== 'string') return false
  if (!creativeImage.mimeType || !['image/png', 'image/jpeg', 'image/webp', 'image/gif'].includes(creativeImage.mimeType)) return false
  // 8MB limit (approx 11MB base64 string length)
  if (creativeImage.base64.length > 11 * 1024 * 1024) return false
  return true
}

export async function POST(request: Request) {
  try {
    const supabase = await createClient()
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const body = await request.json() as any
    const { creativeImage, eventTitle, eventDescription, organizingDepartment } = body

    if (!isValidBase64Image(creativeImage)) {
      return NextResponse.json({ error: 'A valid creative image (png/jpeg/webp/gif, max 8MB) is required' }, { status: 400 })
    }

    const apiKey = (process.env.GEMINI_API_KEY || '').trim()
    if (!apiKey) {
      return NextResponse.json({ error: 'GEMINI_API_KEY is missing' }, { status: 500 })
    }

    const genAI = new GoogleGenerativeAI(apiKey)
    const visionModel = genAI.getGenerativeModel({ model: 'gemini-1.5-flash' })

    const aiPrompt = `You are assisting in extracting information from an event poster/creative to help fill out an Event/Activity Report.

Event Title: "${eventTitle || ''}"
Event Description: "${eventDescription || 'Not provided'}"
Department: "${organizingDepartment || 'Not provided'}"

Analyze the attached poster and extract information for the following fields. Each should be 1-3 formal sentences (or just the names for guests/judges) suitable for a college event report. Do NOT use markdown formatting. Use plain text only.

Respond STRICTLY as a JSON object with these keys:
{
  "expectedOutcome": "...",
  "chiefGuest": "...",
  "judgesDetail": "...",
  "rulesAndRegulations": "...",
  "targetAudience": "..."
}

Field descriptions:
- expectedOutcome: What the organizers expected participants to gain from this event. If not explicitly stated, infer a professional outcome based on the event theme.
- targetAudience: Specific target audience mentioned (e.g. "BBA & MBA students", "Fresher students", etc). If none, return 'None'.
- chiefGuest: Names and designations of any chief guests or speakers mentioned in the creative. If none, return 'None'.
- judgesDetail: Names and designations of any judges mentioned in the creative. If none, return 'None'.
- rulesAndRegulations: General rules mentioned in the creative (e.g., deadlines, fees, team size). If none, return 'None'.

Return ONLY the JSON, no other text.`

    const imagePart = {
      inlineData: {
        data: creativeImage.base64,
        mimeType: creativeImage.mimeType,
      },
    }

    const result = await visionModel.generateContent([aiPrompt, imagePart])
    const text = result.response.text().trim()
    const match = text.match(/\{[\s\S]*\}/)

    if (match) {
      const parsed = JSON.parse(match[0])
      return NextResponse.json(parsed)
    } else {
      throw new Error('Failed to parse AI response as JSON')
    }
  } catch (error: any) {
    console.error('Creative analysis failed:', error)
    return NextResponse.json({ error: error.message || 'Failed to analyze creative' }, { status: 500 })
  }
}
