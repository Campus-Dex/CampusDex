import { describe, it, expect, vi, beforeEach } from 'vitest'

const getSessionUser = vi.fn()
const getSessionRole = vi.fn()
const updateEq = vi.fn()
const selectEq = vi.fn()
const logActivity = vi.fn()

vi.mock('@/lib/auth', () => ({ getSessionUser, getSessionRole }))
vi.mock('@/lib/supabase/server', () => ({
  createClient: async () => ({
    auth: {
      getUser: vi.fn().mockResolvedValue({ data: { user: { id: 'admin-1' } } }),
    },
    from: (table: string) => {
      if (table === 'clubs') {
        return {
          select: () => ({ eq: () => ({ single: selectEq }) }),
          update: (payload: any) => ({ eq: updateEq.mockReturnValue(Promise.resolve({ error: null })) }),
        }
      }
      return {}
    },
  }),
}))
vi.mock('@supabase/supabase-js', () => ({
  createClient: () => ({}),
}))
vi.mock('@/actions/activity-logs', () => ({ logActivity }))

const { updateClubNameAdmin } = await import('@/actions/admin')

describe('updateClubNameAdmin', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    selectEq.mockResolvedValue({ data: { name: 'Old Club Name' } })
  })

  it('rejects an unauthenticated caller', async () => {
    getSessionUser.mockResolvedValue(null)
    getSessionRole.mockResolvedValue(null)
    const res = await updateClubNameAdmin('club-1', 'New Club Name')
    expect(res).toEqual({ error: 'Unauthorized' })
  })

  it('rejects a non-admin caller', async () => {
    getSessionUser.mockResolvedValue({ id: 'user-1' })
    getSessionRole.mockResolvedValue('student')
    const res = await updateClubNameAdmin('club-1', 'New Club Name')
    expect(res).toEqual({ error: 'Unauthorized' })
  })

  it('rejects an empty club name', async () => {
    getSessionUser.mockResolvedValue({ id: 'admin-1' })
    getSessionRole.mockResolvedValue('admin')
    const res = await updateClubNameAdmin('club-1', '   ')
    expect(res).toEqual({ error: 'Club name cannot be empty' })
  })

  it('successfully updates club name and logs activity for admin', async () => {
    getSessionUser.mockResolvedValue({ id: 'admin-1' })
    getSessionRole.mockResolvedValue('admin')
    const res = await updateClubNameAdmin('club-1', '  Robotics Club  ')
    expect(res).toEqual({ success: true })
    expect(updateEq).toHaveBeenCalledWith('id', 'club-1')
    expect(logActivity).toHaveBeenCalledWith(
      expect.objectContaining({
        action: 'club.update_name',
        entityId: 'club-1',
        metadata: { previousName: 'Old Club Name', newName: 'Robotics Club' },
      })
    )
  })
})
