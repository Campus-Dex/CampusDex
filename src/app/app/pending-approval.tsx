import { Clock, Ban } from 'lucide-react'
import { signOut } from '@/actions/auth'

/** Shown when a faculty/student account is pending, suspended or archived. */
export function PendingApproval({ fullName, status }: { fullName: string; status: string }) {
  const suspended = status === 'suspended' || status === 'archived'
  const Icon = suspended ? Ban : Clock
  return (
    <div className="min-h-screen flex items-center justify-center p-6">
      <div className="max-w-md w-full text-center space-y-4 rounded-2xl border border-[hsl(var(--border))] p-8 bg-[hsl(var(--card))]">
        <div className="mx-auto w-14 h-14 rounded-full bg-[hsl(var(--muted))] flex items-center justify-center">
          <Icon className="w-7 h-7 text-[hsl(var(--muted-foreground))]" />
        </div>
        <h1 className="text-xl font-bold">
          {suspended ? 'Account unavailable' : `Welcome, ${fullName.split(' ')[0]}`}
        </h1>
        <p className="text-sm text-[hsl(var(--muted-foreground))]">
          {suspended
            ? 'Your account has been suspended. Please contact your institution administrator.'
            : 'Your registration is awaiting approval from your institution administrator. You’ll get access as soon as it’s reviewed.'}
        </p>
        <form action={signOut}>
          <button className="text-sm font-medium text-[hsl(var(--primary))] hover:underline">
            Sign out
          </button>
        </form>
      </div>
    </div>
  )
}
