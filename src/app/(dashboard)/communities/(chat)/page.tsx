import { MessageSquare } from 'lucide-react'

export default async function CommunitiesPage() {
  return (
    <div className="flex-1 hidden md:flex flex-col items-center justify-center p-8 text-center bg-[hsl(var(--background)/0.5)] relative">
      <div className="w-14 h-14 rounded-2xl bg-blue-500/10 text-blue-600 dark:text-blue-400 flex items-center justify-center mb-3 border border-blue-500/20">
        <MessageSquare className="w-7 h-7" />
      </div>
      <h3 className="text-base font-extrabold text-[hsl(var(--foreground))] mb-1">Select a Community</h3>
      <p className="text-xs text-[hsl(var(--muted-foreground))] max-w-xs font-medium">
        Choose a community from the left pane to view announcements and sub-group messages.
      </p>
    </div>
  )
}
