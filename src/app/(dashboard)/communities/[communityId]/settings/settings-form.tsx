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
    <div className="flex-1 flex flex-col items-center justify-center p-4 sm:p-6 md:p-12 overflow-y-auto animate-fade-in">
      <div className="w-full max-w-xl">
        
        <Link href={`/communities/${community.id}`} className="inline-flex items-center gap-2 text-xs sm:text-sm font-bold text-[hsl(var(--muted-foreground))] hover:text-blue-600 dark:hover:text-blue-400 transition-colors mb-6 group cursor-pointer">
          <ArrowLeft className="w-4 h-4 group-hover:-translate-x-0.5 transition-transform" />
          <span>Back to Community</span>
        </Link>

        <div className="glass rounded-3xl p-6 sm:p-8 border border-[hsl(var(--border)/0.6)] bg-[hsl(var(--card))] shadow-sm space-y-6">
          <div className="flex items-start gap-3 pb-4 border-b border-[hsl(var(--border)/0.4)]">
            <div className="w-10 h-10 rounded-2xl bg-blue-500/10 flex items-center justify-center text-blue-600 dark:text-blue-400 shrink-0">
              <Users className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-xl font-extrabold text-[hsl(var(--foreground))] tracking-tight">Community Settings</h1>
              <p className="text-[hsl(var(--muted-foreground))] mt-1 text-xs leading-relaxed font-medium">
                Update your community details, description, logo, or linked club profile.
              </p>
            </div>
          </div>

          {error && (
            <div className="bg-red-500/10 text-red-600 dark:text-red-400 p-3.5 rounded-2xl text-xs border border-red-500/20 text-center font-bold">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} encType="multipart/form-data" className="space-y-5">
            {/* Logo Upload Section */}
            <div className="flex items-center gap-4 p-4 rounded-2xl border border-[hsl(var(--border)/0.5)] bg-[hsl(var(--muted)/0.2)]">
              <div className="relative group/avatar cursor-pointer shrink-0">
                <div className="w-16 h-16 rounded-2xl bg-[hsl(var(--card))] border border-[hsl(var(--border)/0.6)] overflow-hidden flex items-center justify-center relative shadow-sm">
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
              <div className="flex-1 min-w-0">
                <div className="font-extrabold text-sm text-[hsl(var(--foreground))]">Community Logo</div>
                <div className="text-xs text-[hsl(var(--muted-foreground))] mt-0.5 font-medium">
                  Upload a custom image or select a club to sync automatically.
                </div>
              </div>
              {avatarPreview && (
                <button 
                  type="button" 
                  onClick={() => setAvatarPreview(null)}
                  className="text-xs text-red-500 hover:underline font-extrabold cursor-pointer shrink-0"
                >
                  Reset
                </button>
              )}
            </div>

            {/* Link to Club Select */}
            {clubs.length > 0 && (
              <div className="space-y-1.5">
                <label className="block text-xs font-extrabold text-[hsl(var(--foreground))] uppercase tracking-wider">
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
                  className="w-full bg-[hsl(var(--background))] border border-[hsl(var(--border)/0.8)] focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 rounded-xl p-3 text-xs font-medium text-[hsl(var(--foreground))] focus:outline-none transition-all"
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

            <div className="space-y-1.5">
              <label className="block text-xs font-extrabold text-[hsl(var(--foreground))] uppercase tracking-wider">
                Community Name
              </label>
              <input 
                name="name"
                type="text" 
                required
                defaultValue={community.name}
                className="w-full bg-[hsl(var(--background))] border border-[hsl(var(--border)/0.8)] focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 rounded-xl p-3 text-sm font-medium text-[hsl(var(--foreground))] focus:outline-none transition-all placeholder-[hsl(var(--muted-foreground))/0.7]"
                placeholder="e.g. Coding Club, Game Devs..."
              />
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-extrabold text-[hsl(var(--foreground))] uppercase tracking-wider">
                Description
              </label>
              <textarea 
                name="description"
                rows={3}
                defaultValue={community.description || ''}
                className="w-full bg-[hsl(var(--background))] border border-[hsl(var(--border)/0.8)] focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 rounded-xl p-3 text-sm font-medium text-[hsl(var(--foreground))] focus:outline-none resize-none transition-all placeholder-[hsl(var(--muted-foreground))/0.7]"
                placeholder="What is this community about?"
              />
            </div>

            <div className="flex items-center gap-4 p-4 rounded-2xl border border-[hsl(var(--border)/0.6)] bg-[hsl(var(--muted)/0.2)] hover:bg-[hsl(var(--muted)/0.4)] transition-colors cursor-pointer group" onClick={(e) => {
              const checkbox = e.currentTarget.querySelector('input[type="checkbox"]') as HTMLInputElement
              if (e.target !== checkbox) {
                checkbox.checked = !checkbox.checked
              }
            }}>
              <div className="w-10 h-10 rounded-xl bg-orange-500/10 flex items-center justify-center shrink-0 border border-orange-500/20 group-hover:scale-105 transition-transform">
                <Shield className="w-5 h-5 text-orange-500" />
              </div>
              <div className="flex-1 min-w-0">
                <div className="font-extrabold text-sm text-[hsl(var(--foreground))]">Private Community</div>
                <div className="text-xs text-[hsl(var(--muted-foreground))] font-medium">Only invited members can join</div>
              </div>
              <label className="relative inline-flex items-center cursor-pointer pointer-events-none shrink-0">
                <input type="checkbox" name="is_private" value="true" defaultChecked={community.is_private} className="sr-only peer" />
                <div className="w-11 h-6 bg-[hsl(var(--border))] peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-blue-600"></div>
              </label>
            </div>

            <div className="pt-4 flex justify-between items-center border-t border-[hsl(var(--border)/0.4)] gap-4">
              <button 
                type="button" 
                onClick={handleDelete} 
                disabled={isDeleting} 
                className="text-xs text-red-500 hover:underline font-extrabold disabled:opacity-50 flex items-center gap-1.5 cursor-pointer"
              >
                {isDeleting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Trash className="w-4 h-4" />}
                <span>Delete Community</span>
              </button>

              <button 
                type="submit"
                disabled={loading}
                className="bg-blue-600 hover:bg-blue-700 text-white px-6 py-2.5 rounded-xl font-extrabold text-sm transition-all disabled:opacity-50 flex items-center justify-center gap-2 shadow-md hover:shadow-lg cursor-pointer"
              >
                {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Save Changes'}
                {!loading && <ArrowRight className="w-4 h-4" />}
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  )
}
