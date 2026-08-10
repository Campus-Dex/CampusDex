export interface PasswordRule {
  id: string
  label: string
  test: (pw: string) => boolean
}

export const PASSWORD_RULES: PasswordRule[] = [
  {
    id: 'length',
    label: 'At least 8 characters long',
    test: (pw) => pw.length >= 8,
  },
  {
    id: 'uppercase',
    label: 'At least one uppercase letter (A-Z)',
    test: (pw) => /[A-Z]/.test(pw),
  },
  {
    id: 'lowercase',
    label: 'At least one lowercase letter (a-z)',
    test: (pw) => /[a-z]/.test(pw),
  },
  {
    id: 'number',
    label: 'At least one number (0-9)',
    test: (pw) => /[0-9]/.test(pw),
  },
  {
    id: 'special',
    label: 'At least one special character (!@#$%^&*)',
    test: (pw) => /[!@#$%^&*()_+\-=\[\]{};':"\\|,.<>\/?]/.test(pw),
  },
]

export interface PasswordScoreResult {
  score: number // 0 to 5
  isStrong: boolean
  label: 'Too Weak' | 'Weak' | 'Fair' | 'Good' | 'Strong'
  color: string
  bgColor: string
  passedRules: string[]
  failedRules: string[]
}

export function evaluatePasswordStrength(password: string): PasswordScoreResult {
  if (!password) {
    return {
      score: 0,
      isStrong: false,
      label: 'Too Weak',
      color: 'text-red-500',
      bgColor: 'bg-red-500',
      passedRules: [],
      failedRules: PASSWORD_RULES.map((r) => r.id),
    }
  }

  const passedRules: string[] = []
  const failedRules: string[] = []

  PASSWORD_RULES.forEach((rule) => {
    if (rule.test(password)) {
      passedRules.push(rule.id)
    } else {
      failedRules.push(rule.id)
    }
  })

  const score = passedRules.length
  const isStrong = score === PASSWORD_RULES.length

  let label: 'Too Weak' | 'Weak' | 'Fair' | 'Good' | 'Strong' = 'Too Weak'
  let color = 'text-red-500'
  let bgColor = 'bg-red-500'

  if (score === 5) {
    label = 'Strong'
    color = 'text-emerald-500'
    bgColor = 'bg-emerald-500'
  } else if (score === 4) {
    label = 'Good'
    color = 'text-lime-500'
    bgColor = 'bg-lime-500'
  } else if (score === 3) {
    label = 'Fair'
    color = 'text-amber-500'
    bgColor = 'bg-amber-500'
  } else if (score >= 1) {
    label = 'Weak'
    color = 'text-orange-500'
    bgColor = 'bg-orange-500'
  }

  return {
    score,
    isStrong,
    label,
    color,
    bgColor,
    passedRules,
    failedRules,
  }
}

export function validatePasswordSecurity(password: string): string | null {
  const result = evaluatePasswordStrength(password)
  if (!result.isStrong) {
    if (!password || password.length < 8) {
      return 'Password must be at least 8 characters long.'
    }
    if (!/[A-Z]/.test(password)) {
      return 'Password must contain at least one uppercase letter (A-Z).'
    }
    if (!/[a-z]/.test(password)) {
      return 'Password must contain at least one lowercase letter (a-z).'
    }
    if (!/[0-9]/.test(password)) {
      return 'Password must contain at least one number (0-9).'
    }
    if (!/[!@#$%^&*()_+\-=\[\]{};':"\\|,.<>\/?]/.test(password)) {
      return 'Password must contain at least one special character (!@#$%^&*...).'
    }
    return 'Password is not strong enough. Please satisfy all security requirements.'
  }
  return null
}
