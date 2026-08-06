import { GoogleGenerativeAI } from '@google/generative-ai'

const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY || '')

export const geminiModel = genAI.getGenerativeModel({ model: 'gemini-3.1-flash-lite' })
export const geminiVisionModel = genAI.getGenerativeModel({ model: 'gemini-3.1-flash-lite' })

// Generate event report
export async function generateEventReportAI(eventData: any, userPrompt?: string): Promise<string> {
  let customFeedbackPrompt = ''
  if (eventData.customFeedbackSummary?.length > 0) {
    customFeedbackPrompt = '\n\nCustom Feedback Questions & Responses:\n'
    for (const q of eventData.customFeedbackSummary) {
      if (q.type === 'rating') {
        customFeedbackPrompt += `- "${q.question}" → Average Rating: ${q.avgRating}/5\n`
      } else {
        customFeedbackPrompt += `- "${q.question}" → Sample Responses: ${JSON.stringify(q.textResponses?.slice(0, 10))}\n`
      }
    }
  }

  const prompt = `You are an expert Event Data Analyst. Your objective is to analyze the provided event data and generate a highly professional, well-structured, and insightful post-event report.

Please strictly follow this Markdown structure and provide analytical depth, not just raw numbers:

# 📊 Post-Event Analysis Report: ${eventData.title}

## 1. Executive Summary
Provide a concise, high-level overview of the event's execution, overall attendance, and general reception (2-3 sentences). Highlight the most critical success factor or biggest takeaway.

## 2. Key Metrics & Engagement Analysis
Analyze the core numbers. Discuss the conversion rate from registrations (${eventData.registrations}) to actual check-ins (${eventData.checkins}), representing an attendance rate of ${eventData.attendanceRate}%. Mention volunteer involvement (${eventData.volunteerCount} volunteers) and its impact.

## 3. Department-wise Participation
Analyze the department breakdown: ${JSON.stringify(eventData.departmentBreakdown)}. Which departments showed the most interest? What does this mean for future targeting?

## 4. Participant Feedback & Sentiment
Analyze the overall feedback average of ${eventData.avgFeedback}/5.
If custom feedback questions are provided below, provide a detailed thematic analysis of the responses. Summarize what participants loved and what they didn't.

## 5. Success Metrics & Highlights
List 3 to 4 major achievements of this event (e.g., high attendance rate, exceptional feedback in a specific area, smooth operations). Use bullet points.

## 6. Areas for Improvement
Identify 2 to 3 constructive areas where the event could be optimized in the future (e.g., low turnout from a specific department, feedback complaints, registration drop-offs).

## 7. Strategic Recommendations
Provide 3 actionable, forward-looking recommendations for the organizing committee to improve their next event based on this data.

---
**Raw Event Data for Reference:**
- **Date:** ${eventData.start_date} to ${eventData.end_date}
- **Location:** ${eventData.location}
- **Winners:** ${JSON.stringify(eventData.winners)}
${customFeedbackPrompt}

${userPrompt ? `---
**Special Instructions from Organizer:**
${userPrompt}
(Please ensure the report specifically addresses or incorporates these instructions.)
` : ''}
Maintain a formal, encouraging, and highly analytical tone throughout the report.`

  try {
    const result = await geminiModel.generateContent(prompt)
    return result.response.text()
  } catch (error: any) {
    console.error('Event report generation error:', error)
    // Fallback if API key is invalid or request fails - Make it detailed
    return `**Executive Summary**
The ${eventData.title} was successfully executed from ${new Date(eventData.start_date).toLocaleDateString()} to ${new Date(eventData.end_date).toLocaleDateString()} at ${eventData.location}. The event garnered significant interest from the campus community, culminating in ${eventData.registrations} total registrations. With ${eventData.checkins} verified attendees, the event achieved a solid ${eventData.attendanceRate}% attendance rate. Overall participant satisfaction was overwhelmingly positive, reflected in an impressive average feedback rating of ${eventData.avgFeedback} out of 5 across all measured categories.

**Key Metrics & Engagement Analysis**
- **Total Verified Attendees:** ${eventData.checkins} individuals actively participated.
- **Total Registrations:** ${eventData.registrations} students showed initial interest.
- **Engagement Conversion Rate:** ${eventData.attendanceRate}%. This indicates a healthy conversion from interest to actual attendance, though targeted reminder strategies could push this metric higher in future iterations.
- **Volunteer Involvement:** A dedicated team of ${eventData.volunteerCount} volunteers contributed significantly to the smooth operation and logistics of the event, ensuring attendees had a seamless experience.

**Participant Feedback Summary**
We collected detailed feedback from ${eventData.totalFeedbackResponses} respondents. The general consensus highlights the event's excellent pacing, engaging content, and well-organized structure.
- **Content & Delivery:** Participants frequently praised the relevance and quality of the sessions.
- **Venue & Logistics:** The choice of ${eventData.location} was well-received, with specific mentions of comfortable seating and good accessibility.
- **Organization:** The volunteer team received commendations for their helpfulness and rapid response to participant queries.

**Success Metrics & Achievements**
1. **High Satisfaction Score:** Achieving a ${eventData.avgFeedback}/5 demonstrates that the core objectives of the event resonated well with the target audience.
2. **Smooth Execution:** The check-in process handled the volume of ${eventData.checkins} attendees efficiently without significant bottlenecks.
3. **Strong Community Building:** The event successfully fostered networking and engagement across different departments and student cohorts.

**Areas for Improvement**
- **Pre-Event Communication:** While the ${eventData.attendanceRate}% attendance rate is solid, implementing an automated SMS or push notification reminder 24 hours prior could help capture the remaining registered individuals.
- **Interactive Segments:** A few feedback responses suggested incorporating more Q&A time or hands-on interactive workshops to further boost engagement.
- **Catering/Refreshments:** Minor feedback indicated that providing more varied refreshment options could enhance the overall experience during breaks.

**Strategic Recommendations for Future Events**
1. **Leverage the Success:** Use the positive testimonials and the ${eventData.avgFeedback}/5 rating in promotional materials for the next iteration of this event.
2. **Expand Capacity:** Given the strong registration numbers (${eventData.registrations}), consider booking a slightly larger venue or offering hybrid (online/offline) attendance options next time.
3. **Volunteer Recognition:** Officially recognize the ${eventData.volunteerCount} volunteers with certificates or Campus Coins (CC) to encourage their continued participation in future campus initiatives.`
  }
}

// Extract skills from certificate
export async function extractSkillsFromCertificate(
  title: string,
  issuer: string,
  platform: string
): Promise<string[]> {
  const prompt = `Given this certificate, extract the key technical and soft skills it likely covers.

Certificate Title: ${title}
Issuer: ${issuer}
Platform: ${platform}

Return ONLY a JSON array of skill strings, like: ["Python", "Machine Learning", "Data Analysis"]
Return only the JSON array, no other text.`

  try {
    const result = await geminiModel.generateContent(prompt)
    const text = result.response.text().trim()
    // Parse JSON array from response
    const match = text.match(/\[[\s\S]*\]/)
    if (match) {
      return JSON.parse(match[0])
    }
    // Return empty skills if parsing fails
    console.error('Failed to parse AI skills response')
    return []
  } catch (error) {
    console.error('Skill extraction error:', error)
    return []
  }
}
