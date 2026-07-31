'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { toast } from 'sonner'
import { cn } from '@/lib/utils'
import { Button, Field, Panel, TextArea, TextInput, Toggle } from '@/components/gvac/controls'
import { ConfirmDialog } from '@/components/gvac/confirm-dialog'
import { notifyPreferenceWindow, updateGvacSettings } from '@/actions/gvac-admin'
import { isWindowOpen } from '@/lib/gvac'
import type { GvacAdminStats, GvacSettings } from '@/types/gvac'
import { Megaphone, Save, Send } from 'lucide-react'

/** `<input type="datetime-local">` wants 'YYYY-MM-DDTHH:mm' in local time. */
function toLocalInput(value?: string | null): string {
  if (!value) return ''
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return ''
  const offset = date.getTimezoneOffset() * 60_000
  return new Date(date.getTime() - offset).toISOString().slice(0, 16)
}

export function AdminSettingsClient({
  settings,
  stats,
}: {
  settings: GvacSettings | null
  stats: GvacAdminStats
}) {
  const router = useRouter()

  const [term, setTerm] = useState(settings?.academic_term ?? 'Current Term')
  const [windowOpen, setWindowOpen] = useState(settings?.preference_window_open ?? false)
  const [opensAt, setOpensAt] = useState(toLocalInput(settings?.preference_opens_at))
  const [deadline, setDeadline] = useState(toLocalInput(settings?.preference_deadline))
  const [required, setRequired] = useState(settings?.required_preferences ?? 4)
  const [autoAllocation, setAutoAllocation] = useState(settings?.allow_auto_allocation ?? true)
  const [allowEdit, setAllowEdit] = useState(settings?.allow_preference_edit ?? true)
  const [announcement, setAnnouncement] = useState(settings?.announcement ?? '')

  const [saving, setSaving] = useState(false)
  const [confirmClose, setConfirmClose] = useState(false)

  const [broadcast, setBroadcast] = useState('')
  const [sending, setSending] = useState(false)

  const currentlyOpen = isWindowOpen(settings)

  const persist = async () => {
    setSaving(true)
    const result = await updateGvacSettings({
      academicTerm: term,
      preferenceWindowOpen: windowOpen,
      preferenceOpensAt: opensAt ? new Date(opensAt).toISOString() : null,
      preferenceDeadline: deadline ? new Date(deadline).toISOString() : null,
      requiredPreferences: required,
      allowAutoAllocation: autoAllocation,
      allowPreferenceEdit: allowEdit,
      announcement,
    })
    setSaving(false)
    setConfirmClose(false)

    if (!result.success) return toast.error(result.error)
    toast.success('GVAC settings saved')
    router.refresh()
  }

  const handleSave = () => {
    // Closing the window mid-term stops every student from submitting; make
    // that an explicit decision rather than an incidental toggle.
    if (currentlyOpen && !windowOpen) {
      setConfirmClose(true)
      return
    }
    persist()
  }

  const handleBroadcast = async () => {
    setSending(true)
    const result = await notifyPreferenceWindow(broadcast)
    setSending(false)

    if (!result.success) return toast.error(result.error)
    toast.success(`Notification sent to ${result.data.sent} students`)
    setBroadcast('')
  }

  return (
    <div className="space-y-4">
      {/* Live status */}
      <div
        className={cn(
          'glass rounded-2xl px-5 py-4 flex flex-wrap items-center justify-between gap-3 border-l-2',
          currentlyOpen ? 'border-l-emerald-500' : 'border-l-amber-500'
        )}
      >
        <div>
          <p className="text-sm font-bold">
            The preference window is currently {currentlyOpen ? 'open' : 'closed'}
          </p>
          <p className="text-xs text-[hsl(var(--muted-foreground))] mt-0.5">
            {stats.submissions} submissions · {stats.allocated} allocated · {stats.pending} awaiting allocation
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-start">
        <Panel title="Preference Window" description="Students can only submit while the window is open">
          <div className="space-y-3.5">
            <Field label="Academic term" required>
              <TextInput value={term} onChange={(e) => setTerm(e.target.value)} maxLength={80} />
            </Field>

            <div className="rounded-xl bg-[hsl(var(--muted)/0.4)] px-3.5 divide-y divide-[hsl(var(--border)/0.4)]">
              <Toggle
                checked={windowOpen}
                onChange={setWindowOpen}
                label="Preference window open"
                description="The master switch. Turning this off immediately stops all new submissions and edits."
              />
              <Toggle
                checked={allowEdit}
                onChange={setAllowEdit}
                label="Allow editing after submission"
                description="Students may reorder or swap courses until the deadline."
              />
              <Toggle
                checked={autoAllocation}
                onChange={setAutoAllocation}
                label="Enable auto-allocation tool"
                description="Shows the optional 'Auto Allocate Remaining' action on the requests queue. Manual allocation is unaffected."
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Field label="Window opens">
                <TextInput type="datetime-local" value={opensAt} onChange={(e) => setOpensAt(e.target.value)} />
              </Field>
              <Field label="Submission deadline" hint="Editing locks automatically at this time.">
                <TextInput type="datetime-local" value={deadline} onChange={(e) => setDeadline(e.target.value)} />
              </Field>
            </div>

            <Field
              label="Preferences required"
              required
              hint="Students must submit exactly this many ranked courses. The institutional default is 4."
            >
              <TextInput
                type="number"
                min={1}
                max={10}
                value={required}
                onChange={(e) => setRequired(Number(e.target.value))}
              />
            </Field>

            <Field label="Dashboard announcement" hint="Shown at the top of every student's GVAC dashboard.">
              <TextArea
                value={announcement}
                onChange={(e) => setAnnouncement(e.target.value)}
                rows={3}
                maxLength={500}
                placeholder="e.g. Preference window closes Friday 5 PM. Allocation results are published the following Monday."
              />
            </Field>

            <Button className="w-full" icon={Save} loading={saving} onClick={handleSave}>
              Save Settings
            </Button>
          </div>
        </Panel>

        <div className="space-y-4">
          <Panel
            title="Notify Students"
            description="Send a one-off GVAC notification to every student"
          >
            <div className="space-y-3">
              <Field label="Message" required>
                <TextArea
                  value={broadcast}
                  onChange={(e) => setBroadcast(e.target.value)}
                  rows={4}
                  maxLength={500}
                  placeholder="e.g. The GVAC preference window is now open. Submit your four ranked choices before Friday."
                />
              </Field>
              <Button
                className="w-full"
                variant="secondary"
                icon={Send}
                loading={sending}
                disabled={!broadcast.trim()}
                onClick={handleBroadcast}
              >
                Send Notification
              </Button>
              <p className="flex items-start gap-2 text-[11px] text-[hsl(var(--muted-foreground))] leading-relaxed">
                <Megaphone className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                Allocation, resource and certificate notifications are sent automatically — use this only for
                announcements the system does not already cover.
              </p>
            </div>
          </Panel>

          <Panel title="How Allocation Works" description="For reference">
            <ol className="space-y-2.5 text-xs text-[hsl(var(--muted-foreground))] leading-relaxed">
              {[
                'Students rank exactly the required number of courses while the window is open.',
                'When the window closes, the Preference Requests queue becomes the working list.',
                'Administrators allocate manually — the panel highlights the student’s highest preference that still has a seat.',
                'Any course can be allocated as an override, with a mandatory reason recorded against the student.',
                'Auto-allocation is optional and only touches students nobody has placed yet.',
              ].map((step, index) => (
                <li key={index} className="flex gap-2.5">
                  <span className="w-5 h-5 rounded-lg bg-blue-500/10 text-blue-500 text-[10px] font-black flex items-center justify-center shrink-0 mt-0.5">
                    {index + 1}
                  </span>
                  {step}
                </li>
              ))}
            </ol>
          </Panel>
        </div>
      </div>

      <ConfirmDialog
        open={confirmClose}
        title="Close the preference window?"
        description="Students will immediately lose the ability to submit or edit preferences. Anyone who has not submitted yet will be locked out of this round."
        confirmLabel="Close Window"
        tone="danger"
        loading={saving}
        onCancel={() => setConfirmClose(false)}
        onConfirm={persist}
      />
    </div>
  )
}
