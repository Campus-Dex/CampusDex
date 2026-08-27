import { describe, it, expect, vi, beforeEach } from 'vitest'

// The action pulls the caller's identity/role from these two modules; stubbing
// them is what lets the guard ladder be exercised without a live session.
const getSessionUser = vi.fn()
const getSessionRole = vi.fn()
const single = vi.fn()
const deleteUser = vi.fn()

vi.mock('@/lib/auth', () => ({ getSessionUser, getSessionRole }))
vi.mock('@/lib/supabase/server', () => ({
  createClient: async () => ({
    from: () => ({ select: () => ({ eq: () => ({ single }) }) }),
  }),
}))
vi.mock('@supabase/supabase-js', () => ({
  createClient: () => ({ auth: { admin: { deleteUser } } }),
}))
vi.mock('@/actions/activity-logs', () => ({ logActivity: vi.fn() }))

const { adminDeleteUser } = await import('@/actions/admin')

function caller(id: string, role: string) {
  getSessionUser.mockResolvedValue({ id })
  getSessionRole.mockResolvedValue(role)
}
function target(role: string) {
  single.mockResolvedValue({ data: { email: 't@x.edu', full_name: 'T', role } })
}

describe('adminDeleteUser guards', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    process.env.SUPABASE_SERVICE_ROLE_KEY = 'test-key'
    process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://test.supabase.co'
    deleteUser.mockResolvedValue({ error: null })
  })

  it('rejects a non-admin caller', async () => {
    caller('c1', 'student')
    target('student')
    expect(await adminDeleteUser('u1')).toEqual({ error: 'Unauthorized' })
    expect(deleteUser).not.toHaveBeenCalled()
  })

  it('rejects deleting yourself', async () => {
    caller('u1', 'admin')
    target('admin')
    expect((await adminDeleteUser('u1')).error).toMatch(/your own account/)
    expect(deleteUser).not.toHaveBeenCalled()
  })

  it('never deletes a superadmin', async () => {
    caller('c1', 'superadmin')
    target('superadmin')
    expect((await adminDeleteUser('u1')).error).toMatch(/Super Admin/)
    expect(deleteUser).not.toHaveBeenCalled()
  })

  it('blocks a plain admin from deleting another admin', async () => {
    caller('c1', 'admin')
    target('admin')
    expect((await adminDeleteUser('u1')).error).toMatch(/Only a Super Admin/)
    expect(deleteUser).not.toHaveBeenCalled()
  })

  it('lets a superadmin delete an admin', async () => {
    caller('c1', 'superadmin')
    target('admin')
    expect(await adminDeleteUser('u1')).toEqual({ success: true })
    expect(deleteUser).toHaveBeenCalledWith('u1')
  })

  it('lets an admin delete a student', async () => {
    caller('c1', 'admin')
    target('student')
    expect(await adminDeleteUser('u1')).toEqual({ success: true })
    expect(deleteUser).toHaveBeenCalledWith('u1')
  })

  it('reports a missing target instead of calling the admin API', async () => {
    caller('c1', 'admin')
    single.mockResolvedValue({ data: null })
    expect((await adminDeleteUser('gone')).error).toMatch(/no longer exists/)
    expect(deleteUser).not.toHaveBeenCalled()
  })
})
