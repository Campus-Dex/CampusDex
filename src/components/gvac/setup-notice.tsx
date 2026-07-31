import { Database, Terminal } from 'lucide-react'

/**
 * Shown when `gvac_settings` has no row — migration 150 has not been applied
 * to this database, so every GVAC table is missing.
 *
 * This is a deployment state rather than a user error, so it explains the fix
 * instead of apologising. Only staff can act on it; students see the same
 * message worded as "not available yet" via the pages that render it.
 */
export function GvacSetupNotice({ canFix = false }: { canFix?: boolean }) {
  return (
    <section className="glass rounded-2xl p-6 sm:p-8 text-center max-w-xl mx-auto animate-fade-in">
      <div className="w-12 h-12 rounded-2xl bg-amber-500/12 text-amber-500 flex items-center justify-center mx-auto mb-4">
        <Database className="w-6 h-6" />
      </div>

      <h2 className="text-lg font-bold tracking-tight">
        {canFix ? 'GVAC is not set up yet' : 'GVAC is not available yet'}
      </h2>
      <p className="text-sm text-[hsl(var(--muted-foreground))] mt-2 leading-relaxed">
        {canFix
          ? 'The GVAC database tables have not been created on this environment. Apply the module migration, then reload this page.'
          : 'The Gateway Value Added Courses module has not been opened by your institution yet. Check back once the administration announces the preference window.'}
      </p>

      {canFix && (
        <div className="mt-5 text-left rounded-xl bg-[hsl(var(--muted)/0.5)] p-4">
          <p className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-wider text-[hsl(var(--muted-foreground))] mb-2">
            <Terminal className="w-3.5 h-3.5" />
            Run in the Supabase SQL editor
          </p>
          <code className="text-xs font-mono text-[hsl(var(--foreground))] break-all">
            supabase/migrations/150_gvac_module.sql
          </code>
          <p className="text-[11px] text-[hsl(var(--muted-foreground))] mt-2.5 leading-relaxed">
            Creates the courses, preference, allocation, attendance, resource and certificate tables with their
            row-level security policies, and seeds the settings row.
          </p>
        </div>
      )}
    </section>
  )
}
