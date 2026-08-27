import { describe, it, expect, vi, beforeEach } from 'vitest'

// Records every filter the action chains onto the profiles query, so the test
// asserts on what actually reaches PostgREST rather than on the return value.
const calls: Array<[string, ...any[]]> = []
const result = { data: [], error: null, count: 0 }

function builder(): any {
  const b: any = {
    then: (r: any) => r(result),
    select: (...a: any[]) => (calls.push(['select', ...a]), b),
    order: () => b,
    range: () => b,
    eq: (...a: any[]) => (calls.push(['eq', ...a]), b),
    in: (...a: any[]) => (calls.push(['in', ...a]), b),
    or: (...a: any[]) => (calls.push(['or', ...a]), b),
  }
  return b
}

vi.mock('@/lib/auth', () => ({
  getSessionUser: async () => ({ id: 'admin-1' }),
  getSessionRole: async () => 'admin',
}))
vi.mock('@/lib/supabase/server', () => ({
  createClient: async () => ({ from: () => builder() }),
}))
vi.mock('@supabase/supabase-js', () => ({ createClient: () => ({}) }))
vi.mock('@/actions/activity-logs', () => ({ logActivity: vi.fn() }))

const { fetchAllUsers } = await import('@/actions/admin')

const eqs = () => calls.filter(c => c[0] === 'eq').map(c => [c[1], c[2]])
const ins = () => calls.filter(c => c[0] === 'in')

describe('fetchAllUsers hides unconfirmed accounts', () => {
  beforeEach(() => { calls.length = 0 })

  it('excludes them from the default list', async () => {
    await fetchAllUsers()
    expect(eqs()).toContainEqual(['email_confirmed', true])
  })

  it('excludes them from a role filter too', async () => {
    await fetchAllUsers(undefined, 1, 'students')
    expect(eqs()).toContainEqual(['email_confirmed', true])
    expect(ins()[0]).toEqual(['in', 'role', ['student', 'user']])
  })

  it('excludes them from a search', async () => {
    await fetchAllUsers('papa')
    expect(eqs()).toContainEqual(['email_confirmed', true])
    expect(calls.some(c => c[0] === 'or')).toBe(true)
  })

  it('shows only them under the unverified filter', async () => {
    await fetchAllUsers(undefined, 1, 'unverified')
    expect(eqs()).toContainEqual(['email_confirmed', false])
    expect(eqs()).not.toContainEqual(['email_confirmed', true])
    // 'unverified' is not a role — it must not also constrain profiles.role
    expect(ins()).toHaveLength(0)
  })
})
