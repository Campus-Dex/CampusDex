import { createClient, withCookies } from '../supabase'
import { geminiVisionModel } from '../lib/ai'
import { isOptionalString, isValidBase64Image } from '../lib/validate'

export async function handleAnalyzeCreative(request: Request): Promise<Response> {
  const { supabase, outgoing } = createClient(request)

  try {
    // SECURITY: this route forwards images to the paid Gemini Vision API.
    // Without auth it was an open proxy anyone could use to burn quota.
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) {
      return withCookies(Response.json({ error: 'Unauthorized' }, { status: 401 }), outgoing)
    }

    const body = await request.json() as any
    const { creativeImage, eventTitle, eventDescription, organizingDepartment } = body

    // Require a real, size-capped image and bound the text fields that
    // get interpolated into the AI prompt.
    if (!isValidBase64Image(creativeImage)) {
      return withCookies(
        Response.json({ error: 'A valid creative image (png/jpeg/webp/gif, max 8MB) is required' }, { status: 400 }),
        outgoing
      )
    }
    if (
      !isOptionalString(eventTitle, 300) ||
      !isOptionalString(eventDescription, 2000) ||
      !isOptionalString(organizingDepartment, 300)
    ) {
      return withCookies(Response.json({ error: 'Event details exceed allowed length' }, { status: 400 }), outgoing)
    }

    const aiPrompt = `You are assisting in extracting information from an event poster/creative to help fill out an Event/Activity Report.

Event Title: "${eventTitle}"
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

    const result = await Promise.race([
      geminiVisionModel.generateContent([aiPrompt, imagePart]),
      new Promise<any>((_, reject) => setTimeout(() => reject(new Error('AI generation timed out (60s)')), 60000)),
    ])

    const text = result.response.text().trim()
    const match = text.match(/\{[\s\S]*\}/)

    if (match) {
      const parsed = JSON.parse(match[0])
      return withCookies(Response.json(parsed), outgoing)
    } else {
      throw new Error('Failed to parse AI response as JSON')
    }
  } catch (error: any) {
    console.error('Creative analysis failed:', error)
    return withCookies(Response.json({ error: error.message || 'Failed to analyze creative' }, { status: 500 }), outgoing)
  }
}
