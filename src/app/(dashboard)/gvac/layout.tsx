import { redirect } from 'next/navigation'
import { getSessionUser } from '@/lib/auth'

/**
 * GVAC module shell.
 *
 * Role routing happens per-section (`admin/layout.tsx`, `faculty/layout.tsx`);
 * this only guarantees a signed-in caller.
 */
export default async function GvacLayout({ children }: { children: React.ReactNode }) {
  const user = await getSessionUser()

  if (!user) redirect('/portal')

  return (
    <div className="max-w-7xl mx-auto w-full space-y-4">
      {children}
    </div>
  )
}
