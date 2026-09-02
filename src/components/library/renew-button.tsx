'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { Loader2, RefreshCw } from 'lucide-react'
import { toast } from 'sonner'

import { renewLoan } from '@/actions/library/circulation'

/** Self-service renewal. The server runs the same checks as the desk. */
export function RenewButton({ loanId }: { loanId: string }) {
  const [busy, setBusy] = useState(false)
  const router = useRouter()

  async function onClick() {
    setBusy(true)
    const res = await renewLoan(loanId)
    setBusy(false)
    if (res.error) return toast.error(res.error)
    toast.success(res.success!)
    router.refresh()
  }

  return (
    <button
      onClick={onClick}
      disabled={busy}
      className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-[hsl(var(--muted))] hover:bg-blue-500/10 hover:text-blue-600 dark:hover:text-blue-400 transition-colors disabled:opacity-50"
    >
      {busy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RefreshCw className="w-3.5 h-3.5" />}
      Renew
    </button>
  )
}
