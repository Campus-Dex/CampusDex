import { describe, it, expect, vi, beforeEach } from 'vitest'

// Records the RPC name and args, which is what proves no user identifier ever
// crosses the boundary — the database derives it from the caller's own JWT.
const rpcCalls: Array<[string, any]> = []
let rpcResult: any = { data: [], error: null }
let sessionUser: any = { id: 'me-123' }

vi.mock('@/lib/auth', () => ({
  getSessionUser: async () => sessionUser,
  getSessionRole: async () => 'student',
}))
vi.mock('@/lib/supabase/server', () => ({
  createClient: async () => ({
    rpc: async (name: string, args?: any) => {
      rpcCalls.push([name, args])
      return rpcResult
    },
  }),
}))
vi.mock('@/actions/activity-logs', () => ({ logActivity: vi.fn() }))

const { getMySessions, revokeSession, revokeOtherSessions } = await import('@/actions/sessions')

describe('session actions never accept a user identifier', () => {
  beforeEach(() => {
    rpcCalls.length = 0
    sessionUser = { id: 'me-123' }
    rpcResult = { data: [], error: null }
  })

  it('lists sessions with no arguments at all', async () => {
    rpcResult = { data: [{ id: 's1', created_at: 'x', last_seen_at: 'y', user_agent: 'ua', ip: '1.2.3.4', is_current: true }], error: null }
    const r = await getMySessions()
    expect(rpcCalls[0][0]).toBe('my_sessions')
    expect(rpcCalls[0][1]).toBeUndefined()
    expect(r.sessions[0].isCurrent).toBe(true)
  })

  it('revokes by session id only — no user id is sent', async () => {
    rpcResult = { data: true, error: null }
    await revokeSession('sess-abc')
    expect(rpcCalls[0][0]).toBe('revoke_my_session')
    expect(rpcCalls[0][1]).toEqual({ target_session_id: 'sess-abc' })
    expect(JSON.stringify(rpcCalls[0][1])).not.toContain('me-123')
  })

  it("reports a miss when the id is not the caller's session", async () => {
    // The SQL function filters on auth.uid(), so another user's id deletes
    // nothing and returns false rather than revoking anything.
    rpcResult = { data: false, error: null }
    const r = await revokeSession('someone-elses-session')
    expect(r.error).toBe('That device is already signed out.')
    expect((r as any).success).toBeUndefined()
  })

  it('signs out other devices and reports the count', async () => {
    rpcResult = { data: 3, error: null }
    const r = await revokeOtherSessions()
    expect(rpcCalls[0][0]).toBe('revoke_my_other_sessions')
    expect(rpcCalls[0][1]).toBeUndefined()
    expect(r.count).toBe(3)
  })

  it('refuses every operation without a session', async () => {
    sessionUser = null
    expect((await getMySessions()).error).toBe('Not authenticated')
    expect((await revokeSession('s1')).error).toBe('Not authenticated')
    expect((await revokeOtherSessions()).error).toBe('Not authenticated')
    expect(rpcCalls).toHaveLength(0)
  })
})
