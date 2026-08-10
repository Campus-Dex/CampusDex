'use client'

import React from 'react'
import { Check, X, ShieldAlert, ShieldCheck } from 'lucide-react'
import { evaluatePasswordStrength, PASSWORD_RULES } from '@/lib/password-validator'

interface PasswordStrengthMeterProps {
  password: string
  showRules?: boolean
  className?: string
}

export function PasswordStrengthMeter({
  password,
  showRules = true,
  className = '',
}: PasswordStrengthMeterProps) {
  const result = evaluatePasswordStrength(password)

  if (!password) {
    return null
  }

  return (
    <div className={`space-y-2 pt-0.5 text-left ${className}`}>
      {/* Strength Bar & Label Header */}
      <div className="space-y-1">
        <div className="flex items-center justify-between text-[11px]">
          <span className="font-semibold text-gray-500 dark:text-gray-400 flex items-center gap-1">
            {result.isStrong ? (
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-500" />
            ) : (
              <ShieldAlert className="w-3.5 h-3.5 text-amber-500" />
            )}
            Password Strength:
          </span>
          <span className={`font-extrabold ${result.color}`}>
            {result.label}
          </span>
        </div>

        {/* 5-segment Progress Bar */}
        <div className="grid grid-cols-5 gap-1">
          {[1, 2, 3, 4, 5].map((step) => {
            const isFilled = step <= result.score
            return (
              <div
                key={step}
                className={`h-1.5 rounded-full transition-all duration-300 ${
                  isFilled ? result.bgColor : 'bg-gray-200 dark:bg-gray-700/50'
                }`}
              />
            )
          })}
        </div>
      </div>

      {/* Security Range Checklist */}
      {showRules && (
        <div className="p-2.5 rounded-xl bg-gray-50 dark:bg-gray-800/40 border border-gray-150 dark:border-gray-700/50 space-y-1.5 text-xs">
          <p className="text-[10px] font-extrabold tracking-wider text-gray-400 uppercase">
            Required Security Range:
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-2 gap-y-1">
            {PASSWORD_RULES.map((rule) => {
              const passed = result.passedRules.includes(rule.id)
              return (
                <div
                  key={rule.id}
                  className={`flex items-center gap-1.5 text-[11px] transition-colors ${
                    passed
                      ? 'text-emerald-600 dark:text-emerald-400 font-semibold'
                      : 'text-gray-400 dark:text-gray-500'
                  }`}
                >
                  {passed ? (
                    <div className="w-3.5 h-3.5 rounded-full bg-emerald-500/15 text-emerald-500 flex items-center justify-center shrink-0">
                      <Check className="w-2.5 h-2.5 stroke-[3]" />
                    </div>
                  ) : (
                    <div className="w-3.5 h-3.5 rounded-full bg-gray-200 dark:bg-gray-700 text-gray-400 flex items-center justify-center shrink-0">
                      <X className="w-2.5 h-2.5 stroke-[2.5]" />
                    </div>
                  )}
                  <span className="truncate">{rule.label}</span>
                </div>
              )
            })}
          </div>

          {!result.isStrong && (
            <p className="text-[10px] text-amber-600 dark:text-amber-400 font-medium pt-1 border-t border-gray-200/60 dark:border-gray-700/40 mt-1">
              ⚠️ Password must be "Strong" to create account.
            </p>
          )}
        </div>
      )}
    </div>
  )
}
