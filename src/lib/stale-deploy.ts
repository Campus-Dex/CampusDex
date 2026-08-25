/**
 * Recovery for Next.js deployment skew.
 *
 * Next hashes Server Action IDs per build, so a tab that was open across a
 * deploy keeps calling IDs the new Worker no longer knows about and gets
 * "Server Action ... was not found on the server". Vercel solves this with
 * Skew Protection; on Cloudflare there is no equivalent, so the only cure is to
 * fetch the new assets — a hard reload.
 *
 * An error-boundary `reset()` cannot fix it: re-rendering reuses the same stale
 * JavaScript already in memory, so it fails again identically.
 *
 * This app is unusually exposed because the feed calls a Server Action on a
 * timer, so long-lived tabs hit a stale ID on their own without the student
 * touching anything.
 */

const RELOAD_KEY = 'cdx:stale-deploy-reload'
/** One reload per window. Without this a still-broken tab reloads forever. */
const RELOAD_COOLDOWN_MS = 30_000

export function isStaleDeploymentError(error: unknown): boolean {
  const message = error instanceof Error ? error.message : String(error ?? '')
  return /Failed to find Server Action|Server Action .* was not found|Server Reference ID did not match/i.test(
    message
  )
}

/**
 * Reload once to pick up the current build.
 *
 * @returns whether a reload was actually started — false means we already tried
 * recently, and the caller should fall back to showing something to the user
 * rather than assuming the page is about to disappear.
 */
export function recoverFromStaleDeployment(): boolean {
  if (typeof window === 'undefined') return false

  try {
    const last = Number(sessionStorage.getItem(RELOAD_KEY) || 0)
    if (Date.now() - last < RELOAD_COOLDOWN_MS) return false
    sessionStorage.setItem(RELOAD_KEY, String(Date.now()))
  } catch {
    // Private mode or blocked storage: no loop guard available, but a single
    // reload is still the right move, so fall through rather than give up.
  }

  window.location.reload()
  return true
}
