'use client'

import { useEffect, useRef, useState } from 'react'
import { Loader2 } from 'lucide-react'
import { isStaleDeploymentError, recoverFromStaleDeployment } from '@/lib/stale-deploy'

/**
 * Route-level error boundary.
 *
 * The failure this exists for is Cloudflare Error 1102 ("Worker exceeded
 * resource limits"), which fires when a burst of concurrent requests pushes one
 * isolate past its shared 128 MB. It is transient by nature — the isolate is
 * replaced and the very next request usually succeeds — so surfacing a dead-end
 * error screen for it is the wrong call. We show a calm loading state and retry
 * on a backoff instead.
 *
 * We do NOT spin forever: a spinner that never resolves is worse than an error
 * because the student waits indefinitely with no way out. After MAX_ATTEMPTS we
 * say plainly what happened and hand over a manual retry.
 *
 * Note this only covers failures that reach the browser with the app already
 * running (client navigations, Server Action calls). A cold full-page load that
 * 1102s never reaches React at all — Cloudflare serves its own page, and only a
 * zone-level Custom Error Page can replace that.
 */

const MAX_ATTEMPTS = 3
/** 2s, 4s, 8s — long enough for the isolate to be recycled under load. */
const backoffMs = (attempt: number) => 2000 * 2 ** attempt

export default function Error({
  error,
  reset,
}: {
  error: Error & { digest?: string }
  reset: () => void
}) {
  const [attempt, setAttempt] = useState(0)
  const gaveUp = attempt >= MAX_ATTEMPTS

  // `reset` is not a stable identity across renders, so it stays out of the
  // dependency array — otherwise any re-render restarts the timer and the
  // retry never actually fires.
  const resetRef = useRef(reset)
  useEffect(() => {
    resetRef.current = reset
  })

  // Surface the digest — it is the only handle for correlating what a student
  // saw with the corresponding invocation in Workers Logs.
  useEffect(() => {
    console.error('[campusdex] render boundary hit', {
      digest: error.digest,
      message: error.message,
    })
  }, [error])

  // Deployment skew is a different failure from an overloaded isolate: the
  // stale JS is already in memory, so retrying the render repeats it exactly.
  // Reload to fetch the new build instead.
  //
  // No state tracks this on purpose. A reload that starts unloads the page long
  // before the retry timer matters, and a reload suppressed by the cooldown is
  // precisely when we DO want the normal retry-then-give-up flow to run.
  useEffect(() => {
    if (isStaleDeploymentError(error)) recoverFromStaleDeployment()
  }, [error])

  useEffect(() => {
    if (gaveUp) return
    const timer = setTimeout(() => {
      setAttempt(a => a + 1)
      resetRef.current()
    }, backoffMs(attempt))
    return () => clearTimeout(timer)
  }, [attempt, gaveUp])

  return (
    <div
      className="min-h-[60vh] flex flex-col items-center justify-center gap-4 px-6 text-center animate-fade-in"
      role="status"
      aria-live="polite"
      aria-busy={!gaveUp}
    >
      {!gaveUp ? (
        <>
          <Loader2 className="w-8 h-8 animate-spin text-[hsl(var(--primary))]" />
          <div className="space-y-1">
            <p className="text-sm font-semibold text-[hsl(var(--foreground))]">
              Getting things ready…
            </p>
            <p className="text-xs text-[hsl(var(--muted-foreground))]">
              Campus is busy right now. Reconnecting for you.
            </p>
          </div>
        </>
      ) : (
        <>
          <div className="space-y-1">
            <p className="text-sm font-semibold text-[hsl(var(--foreground))]">
              Still busy
            </p>
            <p className="text-xs text-[hsl(var(--muted-foreground))] max-w-xs">
              We could not load this page after a few tries. It is usually back
              within a minute.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setAttempt(0)}
            className="px-4 py-2 rounded-xl bg-[hsl(var(--primary))] text-white text-sm font-semibold hover:opacity-90 transition-opacity cursor-pointer"
          >
            Try again
          </button>
        </>
      )}
    </div>
  )
}
