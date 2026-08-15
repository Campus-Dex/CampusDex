import { MessageSquareOff } from 'lucide-react'

// Removed redirect so the ClientLayout can show the Channels List on mobile.
// On desktop, this will show the placeholder below. The channel list itself is
// already loaded by the layout, so this segment needs no query of its own.
export default function CommunityRootPage() {
  return (
    <div className="flex-1 flex flex-col items-center justify-center p-8 text-center bg-[hsl(var(--background)/0.5)]">
      <div className="w-16 h-16 rounded-2xl bg-[hsl(var(--muted))] flex items-center justify-center mb-4">
        <MessageSquareOff className="w-8 h-8 text-[hsl(var(--muted-foreground))]" />
      </div>
      <h3 className="text-xl font-bold text-[hsl(var(--foreground))] mb-2">It's quiet in here...</h3>
      <p className="text-[hsl(var(--muted-foreground))] max-w-sm">
        This community doesn't have any text channels yet. An admin needs to create a channel to start chatting.
      </p>
    </div>
  )
}
