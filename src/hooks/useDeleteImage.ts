'use client'

import { useState, useCallback } from 'react'
import { deleteImageKitFile } from '@/actions/imagekit-actions'

interface UseDeleteImageReturn {
  deleteImage: (fileId: string) => Promise<boolean>
  isDeleting: boolean
  error: string | null
}

export function useDeleteImage(): UseDeleteImageReturn {
  const [isDeleting, setIsDeleting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const deleteImage = useCallback(async (fileId: string): Promise<boolean> => {
    if (!fileId) return true // Nothing to delete

    setIsDeleting(true)
    setError(null)

    try {
      const result = await deleteImageKitFile(fileId)
      if (result.error) {
        setError(result.error)
        return false
      }
      return true
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Delete failed'
      setError(message)
      return false
    } finally {
      setIsDeleting(false)
    }
  }, [])

  return { deleteImage, isDeleting, error }
}
