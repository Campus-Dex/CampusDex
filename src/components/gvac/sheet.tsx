'use client'

import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { AnimatePresence, motion } from 'framer-motion'
import { X } from 'lucide-react'
import { cn } from '@/lib/utils'

interface SheetProps {
  open: boolean
  onClose: () => void
  title: string
  description?: string
  children: React.ReactNode
  footer?: React.ReactNode
  width?: string
}

/**
 * Right-hand side panel — the allocation workflow's home. A modal would hide
 * the queue the admin is working through; a sheet keeps it in the periphery.
 *
 * On mobile it becomes a bottom sheet, because a 480px drawer on a 390px
 * screen is just a modal with extra steps.
 */
export function Sheet({ open, onClose, title, description, children, footer, width = 'sm:max-w-[480px]' }: SheetProps) {
  const [mounted, setMounted] = useState(false)

  useEffect(() => setMounted(true), [])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    if (open) window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, onClose])

  useEffect(() => {
    if (open) document.body.style.overflow = 'hidden'
    else document.body.style.overflow = 'unset'
    return () => {
      document.body.style.overflow = 'unset'
    }
  }, [open])

  if (!mounted) return null

  return createPortal(
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-[60]" role="dialog" aria-modal="true" aria-label={title}>
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="absolute inset-0 bg-black/50 backdrop-blur-sm"
          />

          <motion.aside
            initial={{ x: '100%', y: 0, opacity: 0.6 }}
            animate={{ x: 0, y: 0, opacity: 1 }}
            exit={{ x: '100%', opacity: 0.4 }}
            transition={{ type: 'spring', stiffness: 320, damping: 34 }}
            className={cn(
              'absolute right-0 top-0 h-full w-full glass-strong border-l border-[hsl(var(--border)/0.5)]',
              'flex flex-col shadow-2xl sm:rounded-l-3xl overflow-hidden',
              width
            )}
          >
            <header className="flex items-start justify-between gap-3 px-5 py-4 border-b border-[hsl(var(--border)/0.5)] shrink-0">
              <div className="min-w-0">
                <h2 className="text-base font-bold tracking-tight truncate">{title}</h2>
                {description && (
                  <p className="text-xs text-[hsl(var(--muted-foreground))] mt-0.5 truncate">{description}</p>
                )}
              </div>
              <button
                onClick={onClose}
                aria-label="Close panel"
                className="p-1.5 rounded-full hover:bg-[hsl(var(--muted))] text-[hsl(var(--muted-foreground))] hover:text-[hsl(var(--foreground))] transition-colors shrink-0"
              >
                <X className="w-5 h-5" />
              </button>
            </header>

            <div className="flex-1 overflow-y-auto px-5 py-4 space-y-5">{children}</div>

            {footer && (
              <footer className="px-5 py-4 border-t border-[hsl(var(--border)/0.5)] shrink-0 bg-[hsl(var(--card)/0.6)]">
                {footer}
              </footer>
            )}
          </motion.aside>
        </div>
      )}
    </AnimatePresence>,
    document.body
  )
}
