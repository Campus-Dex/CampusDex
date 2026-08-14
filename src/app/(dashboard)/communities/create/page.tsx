'use client'

import { useState, useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { createCommunity, fetchClubsForCommunityCreation } from '@/actions/communities'
import { Users, Shield, ArrowRight, Loader2, ArrowLeft, Camera } from 'lucide-react'
import Link from 'next/link'
import { toast } from 'sonner'

export default function CreateCommunityPage() {
  const router = useRouter()
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [loadingRole, setLoadingRole] = useState(true)
  const [userRole, setUserRole] = useState<string | null>(null)
  const [clubs, setClubs] = useState<any[]>([])
  const [selectedClub, setSelectedClub] = useState<any | null>(null)
  const [avatarPreview, setAvatarPreview] = useState<string | null>(null)

  useEffect(() => {
    import('@/actions/auth').then(m => m.getUserRole()).then(role => {
      setUserRole(role)
      setLoadingRole(false)
      const isAllowed = role === 'admin' || role === 'superadmin' || role === 'club_leader' || role === 'faculty'
      if (!isAllowed) {
        toast.error('Only admins, faculty, or club leaders can create communities.')
        router.push('/communities')
      } else {
        fetchClubsForCommunityCreation().then(res => {
          setClubs(res.clubs || [])
        }).catch(() => {})
      }
    }).catch(() => {
      setLoadingRole(false)
    })
  }, [router])

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    setLoading(true)
    setError('')
    
    const formData = new FormData(e.currentTarget)
    const res = await createCommunity(formData)

    if (res.success && res.community) {
      router.push(`/communities/${res.community.id}`)
    } else {
      setError(res.error || 'Failed to create community')
      setLoading(false)
    }
  }

  if (loadingRole) {
    return (
      <div className="flex-1 flex items-center justify-center p-8">
        <Loader2 className="w-8 h-8 animate-spin text-primary" />
      </div>
    )
  }

  const isAllowed = userRole === 'admin' || userRole === 'superadmin' || userRole === 'club_leader' || userRole === 'faculty'
  if (!isAllowed) return null

  return (
    <div className="flex-1 flex flex-col items-center justify-center p-4 sm:p-6 md:p-12 overflow-y-auto animate-fade-in">
      <div className="w-full max-w-xl">
        
        <Link href="/communities" className="inline-flex items-center gap-2 text-xs sm:text-sm font-bold text-[hsl(var(--muted-foreground))] hover:text-blue-600 dark:hover:text-blue-400 transition-colors mb-6 group cursor-pointer">
          <ArrowLeft className="w-4 h-4 group-hover:-translate-x-0.5 transition-transform" />
          <span>Back to Communities</span>
        </Link>

        <div className="glass rounded-3xl p-6 sm:p-8 border border-[hsl(var(--border)/0.6)] bg-[hsl(var(--card))] shadow-sm space-y-6">
          <div className="flex items-start gap-3 pb-4 border-b border-[hsl(var(--border)/0.4)]">
            <div className="w-10 h-10 rounded-2xl bg-blue-500/10 flex items-center justify-center text-blue-600 dark:text-blue-400 shrink-0">
              <Users className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-xl font-extrabold text-[hsl(var(--foreground))] tracking-tight">Create a Community</h1>
              <p className="text-[hsl(var(--muted-foreground))] mt-1 text-xs leading-relaxed font-medium">
                Give your new community a name, description, and logo. You can customize settings later.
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
                <input type="checkbox" name="is_private" value="true" className="sr-only peer" />
                <div className="w-11 h-6 bg-[hsl(var(--border))] peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-blue-600"></div>
              </label>
            </div>

            <div className="pt-3">
              <button 
                type="submit"
                disabled={loading}
                className="w-full bg-blue-600 hover:bg-blue-700 text-white px-6 py-3 rounded-xl font-extrabold transition-all disabled:opacity-50 flex items-center justify-center gap-2 shadow-md hover:shadow-lg cursor-pointer"
              >
                {loading ? <Loader2 className="w-5 h-5 animate-spin" /> : 'Create Community'}
                {!loading && <ArrowRight className="w-5 h-5" />}
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  )
}
