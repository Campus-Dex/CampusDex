import Link from 'next/link'
import { ArrowLeft, AlertTriangle } from 'lucide-react'

/** Bump both whenever the published wording changes. A consent record should
 *  store LEGAL_VERSION so you can prove which text a user actually accepted. */
export const LEGAL_VERSION = '0.1-draft'
export const LEGAL_EFFECTIVE = 'Not yet in force'

/** Grievance Officer details are published under the IT Rules 2021. Fill these
 *  in before launch — a name and postal address are both required. */
export const GRIEVANCE = {
  name: '[Grievance Officer name]',
  email: 'campusdex1@gmail.com',
  address: '[Registered postal address]',
}

export type LegalSection = { heading: string; body: string }

export function LegalShell({
  title,
  intro,
  sections,
  children,
}: {
  title: string
  intro: string
  sections: LegalSection[]
  children?: React.ReactNode
}) {
  return (
    <div className="min-h-screen bg-[hsl(var(--background))] text-[hsl(var(--foreground))]">
      <div className="max-w-3xl mx-auto px-5 py-12 sm:py-16">
        <Link
          href="/"
          className="inline-flex items-center gap-2 text-sm font-medium text-[hsl(var(--muted-foreground))] hover:text-[hsl(var(--foreground))] transition-colors"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to CampusDex
        </Link>

        <h1 className="mt-8 text-3xl sm:text-4xl font-bold tracking-tight">{title}</h1>
        <p className="mt-3 text-base text-[hsl(var(--muted-foreground))] leading-relaxed">{intro}</p>

        <p className="mt-4 text-xs font-medium uppercase tracking-wider text-[hsl(var(--muted-foreground))]">
          Version {LEGAL_VERSION} &middot; Effective: {LEGAL_EFFECTIVE}
        </p>

        <div className="mt-8 flex gap-3 rounded-2xl border border-amber-500/30 bg-amber-500/10 p-4">
          <AlertTriangle className="w-5 h-5 shrink-0 text-amber-600 dark:text-amber-400 mt-0.5" />
          <p className="text-sm text-[hsl(var(--foreground))] leading-relaxed">
            <span className="font-semibold">This document is not final.</span> The sections below are
            structure only — the notes under each heading describe what the finished clause has to
            say. Nothing here has been reviewed by a lawyer and none of it is binding yet.
          </p>
        </div>

        {children}

        <div className="mt-10 space-y-9">
          {sections.map((s, i) => (
            <section key={s.heading}>
              <h2 className="text-lg font-semibold tracking-tight">
                <span className="text-[hsl(var(--muted-foreground))] font-normal mr-2 tabular-nums">
                  {i + 1}.
                </span>
                {s.heading}
              </h2>
              <p className="mt-2 text-sm text-[hsl(var(--muted-foreground))] leading-relaxed">
                {s.body}
              </p>
            </section>
          ))}
        </div>

        <div className="mt-14 pt-6 border-t border-[hsl(var(--border)/0.6)] text-sm text-[hsl(var(--muted-foreground))]">
          <p>
            Questions about this document:{' '}
            <a href={`mailto:${GRIEVANCE.email}`} className="text-blue-600 dark:text-blue-400 hover:underline">
              {GRIEVANCE.email}
            </a>
          </p>
          <div className="mt-3 flex flex-wrap gap-x-5 gap-y-2">
            <Link href="/terms" className="hover:text-[hsl(var(--foreground))] transition-colors">Terms</Link>
            <Link href="/privacy" className="hover:text-[hsl(var(--foreground))] transition-colors">Privacy</Link>
            <Link href="/community-guidelines" className="hover:text-[hsl(var(--foreground))] transition-colors">Community Guidelines</Link>
            <Link href="/grievance" className="hover:text-[hsl(var(--foreground))] transition-colors">Grievance Redressal</Link>
          </div>
        </div>
      </div>
    </div>
  )
}
