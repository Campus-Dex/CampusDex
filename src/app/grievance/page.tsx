import type { Metadata } from 'next'
import { LegalShell, GRIEVANCE, type LegalSection } from '@/components/legal/legal-shell'

export const metadata: Metadata = {
  title: 'Grievance Redressal',
  description: 'How to raise a complaint with CampusDex and who handles it.',
}

const SECTIONS: LegalSection[] = [
  {
    heading: 'How to file a complaint',
    body: 'Describe the routes available — email to the Grievance Officer, and any in-app reporting option — and confirm that complaints can be made about content, another user, an event organiser, or how CampusDex has handled personal data.',
  },
  {
    heading: 'What to include',
    body: 'Ask for enough to act on: the complainant\u2019s name and contact, what the complaint concerns, a link or screenshot where relevant, and the outcome being sought. Note that anonymous complaints may be harder to resolve.',
  },
  {
    heading: 'Our timelines',
    body: 'Under the IT Rules 2021 a complaint must be acknowledged within 24 hours and resolved within 15 days. State both commitments plainly and describe what an interim update looks like if a complaint takes longer to investigate.',
  },
  {
    heading: 'Data protection complaints',
    body: 'Explain that complaints about personal data — access, correction, erasure, or a suspected breach — follow the same route, and that a complainant who is not satisfied may escalate to the Data Protection Board of India.',
  },
  {
    heading: 'Escalation',
    body: 'Name who reviews a complaint if the complainant is unhappy with the first response, and how to reach them.',
  },
]

export default function GrievancePage() {
  return (
    <LegalShell
      title="Grievance Redressal"
      intro="If something on CampusDex has harmed you, breached these rules, or mishandled your personal data, this is how to raise it and who is accountable for answering."
      sections={SECTIONS}
    >
      <div className="mt-8 rounded-2xl border border-[hsl(var(--border)/0.6)] bg-[hsl(var(--card))] p-5">
        <p className="text-xs font-semibold uppercase tracking-wider text-[hsl(var(--muted-foreground))]">
          Grievance Officer
        </p>
        <dl className="mt-3 space-y-2 text-sm">
          <div className="flex gap-3">
            <dt className="w-20 shrink-0 text-[hsl(var(--muted-foreground))]">Name</dt>
            <dd className="font-medium">{GRIEVANCE.name}</dd>
          </div>
          <div className="flex gap-3">
            <dt className="w-20 shrink-0 text-[hsl(var(--muted-foreground))]">Email</dt>
            <dd>
              <a href={`mailto:${GRIEVANCE.email}`} className="font-medium text-blue-600 dark:text-blue-400 hover:underline">
                {GRIEVANCE.email}
              </a>
            </dd>
          </div>
          <div className="flex gap-3">
            <dt className="w-20 shrink-0 text-[hsl(var(--muted-foreground))]">Address</dt>
            <dd className="font-medium">{GRIEVANCE.address}</dd>
          </div>
        </dl>
        <p className="mt-4 text-xs text-[hsl(var(--muted-foreground))] leading-relaxed">
          Name and postal address are required by the IT Rules 2021 and must be filled in before
          launch. Edit them in <code className="font-mono">src/components/legal/legal-shell.tsx</code>.
        </p>
      </div>
    </LegalShell>
  )
}
