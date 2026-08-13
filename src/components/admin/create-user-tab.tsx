'use client'

import { useState } from 'react'
import { adminCreateUser } from '@/actions/admin'
import { UserPlus, Loader2, Copy, Check, RefreshCw, Info } from 'lucide-react'
import { toast } from 'sonner'
import { evaluatePasswordStrength } from '@/lib/password-validator'
import { PasswordStrengthMeter } from '@/components/ui/password-strength'

/** Guarantees one of each character class so the server validator always passes. */
export function generatePassword() {
  const upper = 'ABCDEFGHJKLMNPQRSTUVWXYZ'
  const lower = 'abcdefghijkmnopqrstuvwxyz'
  const digits = '23456789'
  const special = '!@#$%^&*'
  const all = upper + lower + digits + special
  const pick = (set: string) => set[Math.floor(Math.random() * set.length)]

  const chars = [pick(upper), pick(lower), pick(digits), pick(special)]
  while (chars.length < 12) chars.push(pick(all))
  return chars.sort(() => Math.random() - 0.5).join('')
}

interface CreatedAccount {
  email: string
  password: string
}

export function CreateUserTab() {
  const [loading, setLoading] = useState(false)
  const [password, setPassword] = useState('')
  const [created, setCreated] = useState<CreatedAccount | null>(null)
  const [copied, setCopied] = useState(false)

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const form = e.currentTarget
    const formData = new FormData(form)
    setLoading(true)
    try {
      const res = await adminCreateUser(formData)
      if (res?.error) {
        toast.error(res.error)
        return
      }
      setCreated({ email: res.email as string, password })
      setCopied(false)
      form.reset()
      setPassword('')
      toast.success('Account created. Share the credentials below.')
    } catch (err: any) {
      toast.error(err?.message || 'Failed to create the account.')
    } finally {
      setLoading(false)
    }
  }

  async function copyCredentials() {
    if (!created) return
    await navigator.clipboard.writeText(`Email: ${created.email}\nPassword: ${created.password}`)
    setCopied(true)
    toast.success('Credentials copied')
  }

  return (
    <div className="space-y-4">
      <div className="glass rounded-2xl p-4 flex items-start gap-3">
        <Info className="w-4 h-4 text-primary shrink-0 mt-0.5" />
        <p className="text-sm text-muted-foreground">
          Creates an account that is verified immediately, with no email sent. Use this when a
          student cannot receive the verification code. Note the password down before you submit —
          it is shown once and cannot be recovered afterwards.
        </p>
      </div>

      {created && (
        <div className="glass rounded-2xl p-4 border border-emerald-500/30">
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-sm font-bold text-emerald-500 mb-1">Account ready</p>
              <p className="text-sm break-all"><span className="text-muted-foreground">Email:</span> {created.email}</p>
              <p className="text-sm break-all font-mono"><span className="text-muted-foreground font-sans">Password:</span> {created.password}</p>
            </div>
            <button
              type="button"
              onClick={copyCredentials}
              className="shrink-0 inline-flex items-center gap-1.5 rounded-xl bg-primary/15 text-primary px-3 py-2 text-sm font-semibold hover:bg-primary/25 transition-colors"
            >
              {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
              {copied ? 'Copied' : 'Copy'}
            </button>
          </div>
        </div>
      )}

      <form onSubmit={onSubmit} className="glass rounded-2xl p-4 space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <Input name="fullName" label="Full Name" placeholder="Student's full name" required />
          <Input name="username" label="Username" placeholder="lowercase, no spaces" required />
          <Input name="email" label="Email Address" type="email" placeholder="student@college.edu" required />
          <Input name="mobileNumber" label="Mobile Number" type="tel" placeholder="10 digits" pattern="\d{10}" maxLength={10} />
          <Input name="department" label="Department" placeholder="Optional" />
          <div className="space-y-1">
            <label className="block text-xs font-semibold text-muted-foreground">Role</label>
            <select
              name="role"
              defaultValue="student"
              className="w-full rounded-xl bg-background border border-border px-3 py-2 text-sm"
            >
              <option value="student">Student</option>
              <option value="faculty">Faculty</option>
            </select>
          </div>
        </div>

        <div className="space-y-1">
          <label className="block text-xs font-semibold text-muted-foreground">Password</label>
          <div className="flex gap-2">
            <input
              name="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Type one or generate"
              required
              className="flex-1 rounded-xl bg-background border border-border px-3 py-2 text-sm font-mono"
            />
            <button
              type="button"
              onClick={() => setPassword(generatePassword())}
              className="inline-flex items-center gap-1.5 rounded-xl bg-muted px-3 py-2 text-sm font-semibold hover:bg-muted/70 transition-colors"
            >
              <RefreshCw className="w-4 h-4" /> Generate
            </button>
          </div>
          <PasswordStrengthMeter password={password} />
        </div>

        <button
          type="submit"
          disabled={loading || !evaluatePasswordStrength(password).isStrong}
          className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-primary text-primary-foreground py-2.5 text-sm font-bold disabled:opacity-50 disabled:cursor-not-allowed hover:opacity-90 transition-opacity"
        >
          {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <UserPlus className="w-4 h-4" />}
          Create Account
        </button>
      </form>
    </div>
  )
}

function Input({ label, ...rest }: { label: string } & React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <div className="space-y-1">
      <label className="block text-xs font-semibold text-muted-foreground">{label}</label>
      <input
        {...rest}
        onInput={(e) => {
          if (rest.name === 'username') e.currentTarget.value = e.currentTarget.value.toLowerCase()
        }}
        className="w-full rounded-xl bg-background border border-border px-3 py-2 text-sm"
      />
    </div>
  )
}
