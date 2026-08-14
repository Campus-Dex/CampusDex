'use client'

import { useState } from 'react'
import { createEvent } from '@/actions/events'
import { Plus, X, CalendarDays, AlignLeft, MapPin, Loader2, Users, Image as ImageIcon, User, ChevronDown, ArrowLeft, GraduationCap } from 'lucide-react'
import { toast } from 'sonner'
import { useRouter } from 'next/navigation'
import Link from 'next/link'

interface CreateEventViewProps {
  clubs: { id: string, name: string }[]
}

export function CreateEventView({ clubs }: CreateEventViewProps) {
  const [loading, setLoading] = useState(false)
  const [bannerPreview, setBannerPreview] = useState<string | null>(null)
  const [isTeamEvent, setIsTeamEvent] = useState(false)
  const [selectedClubId, setSelectedClubId] = useState('')
  const [isClubOnly, setIsClubOnly] = useState(false)
  const [isFacultyOnly, setIsFacultyOnly] = useState(false)
  const [isCheckinOnly, setIsCheckinOnly] = useState(false)
  const router = useRouter()

  async function handleSubmit(formData: FormData) {
    setLoading(true)

    // Parse local datetime strings to ISO UTC strings based on user's timezone
    const startDateStr = formData.get('start_date') as string
    const endDateStr = formData.get('end_date') as string
    if (startDateStr) formData.set('start_date', new Date(startDateStr).toISOString())
    if (endDateStr) formData.set('end_date', new Date(endDateStr).toISOString())

    const result = await createEvent(formData)
    setLoading(false)

    if (result?.error) {
      toast.error(result.error)
    } else {
      toast.success('Event created successfully! 🎉')
      router.push('/events')
      router.refresh()
    }
  }

  function handleImageChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    if (file) {
      if (file.size > 5 * 1024 * 1024) {
        toast.error('Image must be less than 5MB')
        return
      }
      const reader = new FileReader()
      reader.onloadend = () => {
        setBannerPreview(reader.result as string)
      }
      reader.readAsDataURL(file)
    }
  }

  return (
    <div className="max-w-2xl mx-auto animate-fade-in space-y-6">
      {/* Back Button and Title */}
      <div className="flex items-center gap-3">
        <Link 
          href="/events" 
          className="p-2 text-[hsl(var(--muted-foreground))] hover:text-[hsl(var(--foreground))] hover:bg-[hsl(var(--muted)/0.5)] rounded-xl transition-all border border-[hsl(var(--border)/0.3)] shadow-sm"
        >
          <ArrowLeft className="w-4 h-4" />
        </Link>
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Create a New Event</h1>
          <p className="text-xs text-[hsl(var(--muted-foreground))] mt-0.5">Publish a new event on campus</p>
        </div>
      </div>

      {/* Form Card */}
      <div className="glass rounded-3xl p-6 sm:p-8 border border-[hsl(var(--border)/0.5)] shadow-lg">
        <form action={handleSubmit} className="space-y-5" id="create-event-form">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium mb-1.5 text-[hsl(var(--muted-foreground))]">Event Title</label>
              <div className="relative">
                <CalendarDays className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[hsl(var(--muted-foreground))]" />
                <input
                  name="title"
                  required
                  placeholder="e.g. Hackathon 2026"
                  className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-[hsl(var(--muted))] border border-transparent focus:border-[hsl(var(--ring)/0.5)] focus:ring-2 focus:ring-[hsl(var(--ring)/0.5)] outline-none transition-all text-sm"
                />
              </div>
            </div>
            <div>
              <label className="block text-sm font-medium mb-1.5 text-[hsl(var(--muted-foreground))]">Event Category</label>
              <div className="relative">
                <select
                  name="category"
                  required
                  defaultValue="competitive"
                  className="w-full pl-4 pr-10 py-2.5 rounded-xl bg-[hsl(var(--muted))] border border-transparent focus:border-[hsl(var(--ring)/0.5)] focus:ring-2 focus:ring-[hsl(var(--ring)/0.5)] outline-none transition-all appearance-none text-sm"
                >
                  <option value="competitive">Competitive</option>
                  <option value="workshop">Workshop</option>
                  <option value="seminar">Seminar</option>
                </select>
                <ChevronDown className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[hsl(var(--muted-foreground))] pointer-events-none" />
              </div>
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium mb-1.5 text-[hsl(var(--muted-foreground))]">Event Banner (Optional)</label>
            <div className="relative border-2 border-dashed border-[hsl(var(--border))] rounded-xl p-4 flex flex-col items-center justify-center text-center hover:bg-[hsl(var(--muted)/0.5)] transition-colors cursor-pointer overflow-hidden" onClick={() => document.getElementById('banner-upload')?.click()}>
              {bannerPreview ? (
                <div className="relative w-full aspect-video rounded-lg overflow-hidden group">
                  <img src={bannerPreview} alt="Preview" className="w-full h-full object-cover" />
                  <div className="absolute inset-0 bg-black/50 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
                    <span className="text-white text-sm font-medium">Click to change</span>
                  </div>
                </div>
              ) : (
                <div className="py-6">
                  <ImageIcon className="w-8 h-8 mx-auto text-[hsl(var(--muted-foreground))] mb-2" />
                  <span className="text-sm font-medium text-[hsl(var(--foreground))]">Upload Banner Image</span>
                  <p className="text-xs text-[hsl(var(--muted-foreground))] mt-1">Portrait or Landscape (Max 5MB)</p>
                </div>
              )}
              <input
                id="banner-upload"
                type="file"
                name="banner"
                accept="image/*"
                className="hidden"
                onChange={handleImageChange}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium mb-1.5 text-[hsl(var(--muted-foreground))]">Start Date & Time</label>
              <input
                type="datetime-local"
                name="start_date"
                required
                className="w-full px-4 py-2.5 rounded-xl bg-[hsl(var(--muted))] border border-transparent focus:border-[hsl(var(--ring)/0.5)] focus:ring-2 focus:ring-[hsl(var(--ring)/0.5)] outline-none transition-all text-sm"
              />
            </div>
            <div>
              <label className="block text-sm font-medium mb-1.5 text-[hsl(var(--muted-foreground))]">End Date & Time</label>
              <input
                type="datetime-local"
                name="end_date"
                required
                className="w-full px-4 py-2.5 rounded-xl bg-[hsl(var(--muted))] border border-transparent focus:border-[hsl(var(--ring)/0.5)] focus:ring-2 focus:ring-[hsl(var(--ring)/0.5)] outline-none transition-all text-sm"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium mb-1.5 text-[hsl(var(--muted-foreground))]">Location</label>
              <div className="relative">
                <MapPin className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[hsl(var(--muted-foreground))]" />
                <input
                  name="location"
                  required
                  placeholder="e.g. Main Auditorium"
                  className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-[hsl(var(--muted))] border border-transparent focus:border-[hsl(var(--ring)/0.5)] focus:ring-2 focus:ring-[hsl(var(--ring)/0.5)] outline-none transition-all text-sm"
                />
              </div>
            </div>
            <div>
              <label className="block text-sm font-medium mb-1.5 text-[hsl(var(--muted-foreground))]">Organized By</label>
              <div className="relative">
                <User className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[hsl(var(--muted-foreground))]" />
                <input
                  name="organizer_name"
                  required
                  placeholder="e.g. Tech Club, John Doe"
                  className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-[hsl(var(--muted))] border border-transparent focus:border-[hsl(var(--ring)/0.5)] focus:ring-2 focus:ring-[hsl(var(--ring)/0.5)] outline-none transition-all text-sm"
                />
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium mb-1.5 text-[hsl(var(--muted-foreground))]">Capacity (Optional)</label>
              <div className="relative">
                <Users className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[hsl(var(--muted-foreground))]" />
                <input
                  name="max_attendees"
                  type="number"
                  min="1"
                  placeholder="Unlimited"
                  className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-[hsl(var(--muted))] border border-transparent focus:border-[hsl(var(--ring)/0.5)] focus:ring-2 focus:ring-[hsl(var(--ring)/0.5)] outline-none transition-all text-sm"
                />
              </div>
            </div>
            <div>
              <label className="block text-sm font-medium mb-1.5 text-[hsl(var(--muted-foreground))]">Host Club (Optional)</label>
              <div className="relative">
                <select
                  name="club_id"
                  value={selectedClubId}
                  onChange={(e) => setSelectedClubId(e.target.value)}
                  className="w-full pl-4 pr-10 py-2.5 rounded-xl bg-[hsl(var(--muted))] border border-transparent focus:border-[hsl(var(--ring)/0.5)] focus:ring-2 focus:ring-[hsl(var(--ring)/0.5)] outline-none transition-all appearance-none text-sm"
                >
                  <option value="">None (Independent Event)</option>
                  {clubs.map(c => (
                    <option key={c.id} value={c.id}>{c.name}</option>
                  ))}
                </select>
                <ChevronDown className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[hsl(var(--muted-foreground))] pointer-events-none" />
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium mb-1.5 text-[hsl(var(--muted-foreground))]">Faculty Coordinators (Optional)</label>
              <div className="relative">
                <User className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[hsl(var(--muted-foreground))]" />
                <input
                  name="faculty_coordinators"
                  placeholder="e.g. Dr. Smith, Prof. Johnson (comma separated)"
                  className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-[hsl(var(--muted))] border border-transparent focus:border-[hsl(var(--ring)/0.5)] focus:ring-2 focus:ring-[hsl(var(--ring)/0.5)] outline-none transition-all text-sm"
                />
              </div>
            </div>
            <div>
              <label className="block text-sm font-medium mb-1.5 text-[hsl(var(--muted-foreground))]">Student Coordinators (Optional)</label>
              <div className="relative">
                <User className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[hsl(var(--muted-foreground))]" />
                <input
                  name="student_coordinators"
                  placeholder="e.g. Alice, Bob (comma separated)"
                  className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-[hsl(var(--muted))] border border-transparent focus:border-[hsl(var(--ring)/0.5)] focus:ring-2 focus:ring-[hsl(var(--ring)/0.5)] outline-none transition-all text-sm"
                />
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium mb-1.5 text-[hsl(var(--muted-foreground))]">Faculty Coordinator Emails (Optional)</label>
              <div className="relative">
                <User className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[hsl(var(--muted-foreground))]" />
                <input
                  name="faculty_coordinators_emails"
                  placeholder="e.g. smith@univ.edu (comma separated)"
                  className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-[hsl(var(--muted))] border border-transparent focus:border-[hsl(var(--ring)/0.5)] focus:ring-2 focus:ring-[hsl(var(--ring)/0.5)] outline-none transition-all text-sm"
                />
              </div>
            </div>
            <div>
              <label className="block text-sm font-medium mb-1.5 text-[hsl(var(--muted-foreground))]">Student Coordinator Emails (Optional)</label>
              <div className="relative">
                <User className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[hsl(var(--muted-foreground))]" />
                <input
                  name="student_coordinators_emails"
                  placeholder="e.g. alice@univ.edu (comma separated)"
                  className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-[hsl(var(--muted))] border border-transparent focus:border-[hsl(var(--ring)/0.5)] focus:ring-2 focus:ring-[hsl(var(--ring)/0.5)] outline-none transition-all text-sm"
                />
              </div>
            </div>
          </div>

          <div className="flex items-center gap-6 pt-2 flex-wrap">
            <div className="flex items-center gap-3">
              <input
                type="checkbox"
                id="create_community"
                name="create_community"
                defaultChecked={true}
                className="w-4 h-4 rounded border-[hsl(var(--border))] text-emerald-600 focus:ring-emerald-500/20 bg-[hsl(var(--muted))]"
              />
              <label htmlFor="create_community" className="text-sm font-medium text-[hsl(var(--foreground))] select-none cursor-pointer flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-emerald-500"></span>
                <span>Create Community for this Event</span>
              </label>
            </div>

            <div className="flex items-center gap-3">
              <input
                type="checkbox"
                id="is_team_event"
                name="is_team_event"
                checked={isTeamEvent}
                onChange={(e) => setIsTeamEvent(e.target.checked)}
                className="w-4 h-4 rounded border-[hsl(var(--border))] text-blue-500 focus:ring-blue-500/20 bg-[hsl(var(--muted))]"
              />
              <label htmlFor="is_team_event" className="text-sm font-medium text-[hsl(var(--foreground))] select-none cursor-pointer">
                This is a Team Event
              </label>
            </div>
            
            <div className="flex items-center gap-3">
              <input
                type="checkbox"
                id="require_daily_attendance"
                name="require_daily_attendance"
                className="w-4 h-4 rounded border-[hsl(var(--border))] text-blue-500 focus:ring-blue-500/20 bg-[hsl(var(--muted))]"
              />
              <label htmlFor="require_daily_attendance" className="text-sm font-medium text-[hsl(var(--foreground))] select-none cursor-pointer">
                Require Daily Attendance (Check-in/out)
              </label>
            </div>

            <div className="flex items-center gap-3">
              <input
                type="checkbox"
                id="checkin_only"
                name="checkin_only"
                checked={isCheckinOnly}
                onChange={(e) => setIsCheckinOnly(e.target.checked)}
                className="w-4 h-4 rounded border-[hsl(var(--border))] text-emerald-500 focus:ring-emerald-500/20 bg-[hsl(var(--muted))]"
              />
              <label htmlFor="checkin_only" className="text-sm font-medium text-[hsl(var(--foreground))] select-none cursor-pointer">
                Check-in Only (No Check-out Required)
              </label>
            </div>

            <div className="flex items-center gap-3">
              <input
                type="checkbox"
                id="is_faculty_only"
                name="is_faculty_only"
                checked={isFacultyOnly}
                onChange={(e) => setIsFacultyOnly(e.target.checked)}
                className="w-4 h-4 rounded border-[hsl(var(--border))] text-purple-600 focus:ring-purple-500/20 bg-[hsl(var(--muted))]"
              />
              <label htmlFor="is_faculty_only" className="text-sm font-medium text-[hsl(var(--foreground))] select-none cursor-pointer flex items-center gap-1.5">
                <GraduationCap className="w-4 h-4 text-purple-500" /> Faculty Only Event
              </label>
            </div>

            {selectedClubId && (
              <div className="flex items-center gap-3">
                <input
                  type="checkbox"
                  id="is_club_only"
                  name="is_club_only"
                  checked={isClubOnly}
                  onChange={(e) => setIsClubOnly(e.target.checked)}
                  className="w-4 h-4 rounded border-[hsl(var(--border))] text-blue-500 focus:ring-blue-500/20 bg-[hsl(var(--muted))]"
                />
                <label htmlFor="is_club_only" className="text-sm font-medium text-[hsl(var(--foreground))] select-none cursor-pointer">
                  Club Members Only
                </label>
              </div>
            )}
          </div>

          {isTeamEvent && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 p-4 rounded-xl bg-[hsl(var(--muted)/0.5)] border border-[hsl(var(--border))]">
              <div>
                <label className="block text-sm font-medium mb-1.5 text-[hsl(var(--muted-foreground))]">Min Team Size</label>
                <div className="relative">
                  <Users className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[hsl(var(--muted-foreground))]" />
                  <input
                    name="min_team_size"
                    type="number"
                    min="1"
                    defaultValue="1"
                    required
                    className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-[hsl(var(--background))] border border-[hsl(var(--border))] focus:border-[hsl(var(--ring)/0.5)] focus:ring-2 focus:ring-[hsl(var(--ring)/0.5)] outline-none transition-all text-sm"
                  />
                </div>
              </div>
              <div>
                <label className="block text-sm font-medium mb-1.5 text-[hsl(var(--muted-foreground))]">Max Team Size</label>
                <div className="relative">
                  <Users className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[hsl(var(--muted-foreground))]" />
                  <input
                    name="max_team_size"
                    type="number"
                    min="1"
                    placeholder="Unlimited"
                    className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-[hsl(var(--background))] border border-[hsl(var(--border))] focus:border-[hsl(var(--ring)/0.5)] focus:ring-2 focus:ring-[hsl(var(--ring)/0.5)] outline-none transition-all text-sm"
                  />
                </div>
              </div>
            </div>
          )}

          <div>
            <label className="block text-sm font-medium mb-1.5 text-[hsl(var(--muted-foreground))]">Description</label>
            <div className="relative">
              <AlignLeft className="absolute left-3 top-3 w-4 h-4 text-[hsl(var(--muted-foreground))]" />
              <textarea
                name="description"
                required
                rows={4}
                placeholder="What is your event about?"
                className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-[hsl(var(--muted))] border border-transparent focus:border-[hsl(var(--ring)/0.5)] focus:ring-2 focus:ring-[hsl(var(--ring)/0.5)] outline-none transition-all resize-none text-sm"
              />
            </div>
          </div>

          <div className="pt-4 flex justify-end gap-3 border-t border-[hsl(var(--border))] mt-4">
            <Link
              href="/events"
              className="px-5 py-2.5 rounded-xl font-medium text-sm bg-[hsl(var(--muted))] hover:bg-[hsl(var(--muted)/0.8)] transition-colors flex items-center justify-center"
            >
              Cancel
            </Link>
            <button
              type="submit"
              disabled={loading}
              className="px-5 py-2.5 rounded-xl font-medium text-sm bg-blue-500 hover:bg-blue-600 text-white transition-colors flex items-center gap-2"
            >
              {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
