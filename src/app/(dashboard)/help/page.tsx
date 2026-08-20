import { LifeBuoy, ExternalLink } from 'lucide-react'

// ponytail: the form itself lives in Google Forms — swap this link to change it.
const HELP_FORM_URL = 'https://forms.gle/sJ62GqzMjEkh3EkN9'

export default function HelpPage() {
  return (
    <div className="max-w-2xl mx-auto px-4 py-8">
      <div className="bg-card rounded-3xl border border-[hsl(var(--border)/0.5)] shadow-sm p-8 text-center">
        <div className="w-14 h-14 rounded-2xl bg-blue-500/10 flex items-center justify-center mx-auto mb-5">
          <LifeBuoy className="w-7 h-7 text-blue-600 dark:text-blue-400" />
        </div>

        <h1 className="text-2xl font-bold tracking-tight text-[hsl(var(--foreground))]">Help Center</h1>
        <p className="text-sm text-[hsl(var(--muted-foreground))] mt-2 leading-relaxed">
          Something broken, confusing, or missing? Tell us about it and we will look into it.
        </p>

        {HELP_FORM_URL ? (
          <a
            href={HELP_FORM_URL}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-2 mt-6 px-6 py-3 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold transition-colors shadow-sm"
          >
            Post a Problem
            <ExternalLink className="w-4 h-4" />
          </a>
        ) : (
          <p className="mt-6 text-sm font-medium text-[hsl(var(--muted-foreground))]">
            The problem form is not set up yet. Please check back soon.
          </p>
        )}
      </div>
    </div>
  )
}
