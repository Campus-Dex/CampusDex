'use client'

import { useEffect, useRef, useState } from 'react'
import { isStaleDeploymentError, recoverFromStaleDeployment } from '@/lib/stale-deploy'

/**
 * Root error boundary — the last line before a blank screen.
 *
 * Unlike `error.tsx`, this replaces the root layout, so it cannot rely on the
 * app shell or on globals.css having loaded. Everything here is inline and
 * self-contained on purpose; the whole point is that it still renders when the
 * rest of the app did not.
 *
 * Same reasoning as `error.tsx`: retry on a backoff because the failure this
 * targets (Cloudflare 1102) is transient, but stop after MAX_ATTEMPTS rather
 * than spinning forever at someone who deserves to be told what happened.
 */

const MAX_ATTEMPTS = 3
const backoffMs = (attempt: number) => 2000 * 2 ** attempt

export default function GlobalError({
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
    <html lang="en">
      <body
        style={{
          margin: 0,
          minHeight: '100vh',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          background: '#f8f9ff',
          color: '#0b1c30',
          fontFamily:
            'ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, sans-serif',
        }}
      >
        {/* Inline so the spinner animates without an external stylesheet. */}
        <style>{`
          @keyframes cdx-spin { to { transform: rotate(360deg) } }
          /* Literal copies of the dark tokens in globals.css (--background,
             --foreground, --muted-foreground). Spelled out rather than
             referenced because that stylesheet may not have loaded here. */
          @media (prefers-color-scheme: dark) {
            body { background: hsl(0 0% 2%) !important; color: hsl(0 0% 98%) !important }
            .cdx-sub { color: hsl(0 0% 65%) !important }
          }
        `}</style>

        <div style={{ textAlign: 'center', padding: '0 24px' }} role="status" aria-live="polite">
          {!gaveUp ? (
            <>
              <div
                style={{
                  width: 32,
                  height: 32,
                  margin: '0 auto 16px',
                  borderRadius: '50%',
                  border: '3px solid rgba(0, 88, 190, 0.2)',
                  borderTopColor: '#0058be',
                  animation: 'cdx-spin 0.8s linear infinite',
                }}
              />
              <p style={{ margin: 0, fontSize: 14, fontWeight: 600 }}>Getting things ready…</p>
              <p className="cdx-sub" style={{ margin: '4px 0 0', fontSize: 12, color: '#424754' }}>
                Campus is busy right now. Reconnecting for you.
              </p>
            </>
          ) : (
            <>
              <p style={{ margin: 0, fontSize: 14, fontWeight: 600 }}>Still busy</p>
              <p
                className="cdx-sub"
                style={{ margin: '4px 0 16px', fontSize: 12, color: '#424754', maxWidth: 280 }}
              >
                We could not load CampusDex after a few tries. It is usually back within a minute.
              </p>
              <button
                type="button"
                onClick={() => setAttempt(0)}
                style={{
                  padding: '8px 16px',
                  borderRadius: 12,
                  border: 'none',
                  background: '#0058be',
                  color: '#fff',
                  fontSize: 14,
                  fontWeight: 600,
                  cursor: 'pointer',
                }}
              >
                Try again
              </button>
            </>
          )}
        </div>
      </body>
    </html>
  )
}
