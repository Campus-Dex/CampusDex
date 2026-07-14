'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { updateCommunity, deleteCommunity } from '@/actions/communities'
import { Users, Shield, ArrowRight, Loader2, ArrowLeft, Camera, Trash } from 'lucide-react'
import Link from 'next/link'
import { toast } from 'sonner'

export function SettingsForm({ 
  community, 
  clubs 
}: { 
  community: any
  clubs: any[]
}) {
  const router = useRouter()
  const [loading, setLoading] = useState(false)
  const [isDeleting, setIsDeleting] = useState(false)
  const [error, setError] = useState('')
  const [avatarPreview, setAvatarPreview] = useState<string | null>(community.avatar_url || null)
  
  const initialClub = clubs.find(c => c.id === community.linked_entity_id) || null
  const [selectedClub, setSelectedClub] = useState<any | null>(initialClub)

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    setLoading(true)
    setError('')
    
    const formData = new FormData(e.currentTarget)
    const res = await updateCommunity(community.id, formData)

    if (res.success) {
      toast.success('Community updated successfully!')
      router.push(`/communities/${community.id}`)
      router.refresh()
    } else {
      setError(res.error || 'Failed to update community')
      setLoading(false)
    }
  }

  async function handleDelete() {
    if (!confirm('Are you sure you want to delete this community? This action cannot be undone.')) return
    setIsDeleting(true)
    const res = await deleteCommunity(community.id)
    if (res.success) {
      toast.success('Community deleted successfully!')
      router.push('/communities')
      router.refresh()
    } else {
      setError(res.error || 'Failed to delete community')
      setIsDeleting(false)
    }
  }

  return (
    <div className="flex-1 flex flex-col items-center justify-center p-6 md:p-12 overflow-y-auto animate-in fade-in duration-300">
      <div className="w-full max-w-lg">
        
        <Link href={`/communities/${community.id}`} className="inline-flex items-center gap-2 text-sm text-[hsl(var(--muted-foreground))] hover:text-[hsl(var(--foreground))] transition-colors mb-8 group">
          <ArrowLeft className="w-4 h-4 group-hover:-translate-x-0.5 transition-transform" />
          <span>Back to Community</span>
        </Link>

        <div className="mb-8 flex items-start gap-3">
          <Users className="w-6 h-6 text-primary shrink-0 mt-0.5" />
          <div>
            <h1 className="text-xl font-extrabold text-[hsl(var(--foreground))] tracking-tight">Community Settings</h1>
            <p className="text-[hsl(var(--muted-foreground))] mt-1 text-xs leading-relaxed">
              Update your community name, description, privacy settings, or linked club profile.
            </p>
          </div>
        </div>

        {error && (
          <div className="bg-destructive/10 text-destructive p-3.5 rounded-xl text-sm mb-6 border border-destructive/20 text-center font-medium">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} encType="multipart/form-data" className="space-y-6">
          {/* Logo Upload Section */}
          <div className="flex items-center gap-4 p-4 rounded-xl border border-[hsl(var(--border)/0.8)] bg-[hsl(var(--muted)/0.1)]">
            <div className="relative group/avatar cursor-pointer">
              <div className="w-16 h-16 rounded-2xl bg-[hsl(var(--muted)/0.3)] border border-[hsl(var(--border)/0.8)] overflow-hidden flex items-center justify-center relative shadow-sm">
                {avatarPreview ? (
                  <img src={avatarPreview} alt="Preview" className="w-full h-full object-cover" />
                ) : selectedClub?.logo_url ? (
                  <img src={selectedClub.logo_url} alt="Club Logo" className="w-full h-full object-cover" />
                ) : (
                  <Users className="w-8 h-8 text-[hsl(var(--muted-foreground))]" />
                )}
                <div className="absolute inset-0 bg-black/40 opacity-0 group-hover/avatar:opacity-100 transition-opacity flex items-center justify-center">
                  <Camera className="w-5 h-5 text-white" />
                </div>
              </div>
              <input 
                type="file" 
                name="avatar" 
                accept="image/*"
                onChange={(e) => {
                  const file = e.target.files?.[0]
                  if (file) {
                    const reader = new FileReader()
                    reader.onloadend = () => {
                      setAvatarPreview(reader.result as string)
                    }
                    reader.readAsDataURL(file)
                  }
                }}
                className="absolute inset-0 opacity-0 cursor-pointer"
              />
            </div>
            <div className="flex-1">
              <div className="font-bold text-sm text-[hsl(var(--foreground))]">Community Logo</div>
              <div className="text-xs text-[hsl(var(--muted-foreground))] mt-0.5">
                Upload a custom image or click to change it.
              </div>
            </div>
            {avatarPreview && (
              <button 
                type="button" 
                onClick={() => setAvatarPreview(null)}
                className="text-xs text-destructive hover:underline font-bold"
              >
                Reset
              </button>
            )}
          </div>

          {/* Link to Club Select */}
          {clubs.length > 0 && (
            <div>
              <label className="block text-xs font-bold text-[hsl(var(--foreground))] uppercase tracking-wider mb-2">
                Link to Club (Optional)
              </label>
              <select 
                name="club_id"
                defaultValue={community.linked_entity_id || 'none'}
                onChange={(e) => {
                  const val = e.target.value
                  if (val === 'none') {
                    setSelectedClub(null)
                  } else {
                    const club = clubs.find(c => c.id === val)
                    setSelectedClub(club)
                    // Auto-fill form values
                    const nameInput = document.querySelector('input[name="name"]') as HTMLInputElement
                    const descInput = document.querySelector('textarea[name="description"]') as HTMLTextAreaElement
                    if (nameInput && club) nameInput.value = club.name
                    if (descInput && club) descInput.value = club.description || ''
                  }
                }}
                className="w-full bg-[hsl(var(--muted)/0.15)] border border-[hsl(var(--border)/0.8)] focus:border-primary focus:bg-[hsl(var(--background))] rounded-xl p-3 text-[hsl(var(--foreground))] focus:outline-none focus:ring-2 focus:ring-primary/20 transition-all"
              >
                <option value="none">None (Custom Community)</option>
                {clubs.map(club => (
                  <option key={club.id} value={club.id}>
                    {club.name}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div>
            <label className="block text-xs font-bold text-[hsl(var(--foreground))] uppercase tracking-wider mb-2">
              Community Name
            </label>
            <input 
              name="name"
              type="text" 
              required
              defaultValue={community.name}
              className="w-full bg-[hsl(var(--muted)/0.15)] border border-[hsl(var(--border)/0.8)] focus:border-primary focus:bg-[hsl(var(--background))] rounded-xl p-3 text-[hsl(var(--foreground))] focus:outline-none focus:ring-2 focus:ring-primary/20 transition-all placeholder-[hsl(var(--muted-foreground))/0.7]"
              placeholder="e.g. Coding Club, Game Devs..."
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-[hsl(var(--foreground))] uppercase tracking-wider mb-2">
              Description
            </label>
            <textarea 
              name="description"
              rows={3}
              defaultValue={community.description || ''}
              className="w-full bg-[hsl(var(--muted)/0.15)] border border-[hsl(var(--border)/0.8)] focus:border-primary focus:bg-[hsl(var(--background))] rounded-xl p-3 text-[hsl(var(--foreground))] focus:outline-none focus:ring-2 focus:ring-primary/20 resize-none transition-all placeholder-[hsl(var(--muted-foreground))/0.7]"
              placeholder="What is this community about?"
            />
          </div>

          <div className="flex items-center gap-4 p-4 rounded-xl border border-[hsl(var(--border)/0.8)] bg-[hsl(var(--muted)/0.25)] hover:bg-[hsl(var(--muted)/0.4)] transition-colors cursor-pointer group" onClick={(e) => {
            const checkbox = e.currentTarget.querySelector('input[type="checkbox"]') as HTMLInputElement
            if (e.target !== checkbox) {
              checkbox.checked = !checkbox.checked
            }
          }}>
            <div className="w-10 h-10 rounded-full bg-orange-500/10 flex items-center justify-center shrink-0 border border-orange-500/20 group-hover:scale-105 transition-transform">
              <Shield className="w-5 h-5 text-orange-500" />
            </div>
            <div className="flex-1">
              <div className="font-bold text-sm text-[hsl(var(--foreground))]">Private Community</div>
              <div className="text-xs text-[hsl(var(--muted-foreground))]">Only invited members can join</div>
            </div>
            <label className="relative inline-flex items-center cursor-pointer pointer-events-none">
              <input type="checkbox" name="is_private" value="true" defaultChecked={community.is_private} className="sr-only peer" />
              <div className="w-11 h-6 bg-[hsl(var(--border))] peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-primary"></div>
            </label>
          </div>

          <div className="pt-6 flex justify-between items-center border-t border-[hsl(var(--border)/0.8)] gap-4">
            <button 
              type="button" 
              onClick={handleDelete} 
              disabled={isDeleting} 
              className="text-sm text-destructive hover:underline font-bold disabled:opacity-50 flex items-center gap-2"
            >
              {isDeleting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Trash className="w-4 h-4" />}
              <span>Delete Community</span>
            </button>
            <button 
              type="submit"
              disabled={loading}
              className="bg-primary hover:bg-primary/90 text-primary-foreground px-6 py-2.5 rounded-xl font-bold transition-all disabled:opacity-50 flex items-center justify-center gap-2 shadow-lg shadow-primary/20 hover:shadow-primary/30"
            >
              {loading ? <Loader2 className="w-5 h-5 animate-spin" /> : 'Save Changes'}
              {!loading && <ArrowRight className="w-5 h-5" />}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
