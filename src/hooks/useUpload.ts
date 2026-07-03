'use client'

import { useState, useCallback } from 'react'
import type { ImageKitUploadResult, UploadProgress } from '@/types/database'

// ─── Allowed Types & Constants ──────────────────────────────────────

const ALLOWED_EXTENSIONS = ['jpg', 'jpeg', 'png', 'webp', 'gif', 'svg', 'pdf']
const ALLOWED_MIME_TYPES = [
  'image/jpeg', 'image/jpg', 'image/png', 'image/webp',
  'image/gif', 'image/svg+xml', 'application/pdf',
]
const MAX_FILE_SIZE = 10 * 1024 * 1024 // 10 MB

// ─── Client-Side Validation ─────────────────────────────────────────

function validateFile(file: File): string | null {
  const ext = file.name.split('.').pop()?.toLowerCase()
  if (!ext || !ALLOWED_EXTENSIONS.includes(ext)) {
    return `Unsupported file type (.${ext}). Allowed: ${ALLOWED_EXTENSIONS.join(', ')}`
  }
  if (!ALLOWED_MIME_TYPES.includes(file.type)) {
    return `Unsupported file format (${file.type}). Only images and PDFs are supported.`
  }
  if (file.size > MAX_FILE_SIZE) {
    return `File too large (${(file.size / 1024 / 1024).toFixed(1)}MB). Maximum: 10MB`
  }
  return null
}

// ─── useUpload Hook ─────────────────────────────────────────────────

interface UseUploadOptions {
  folder: string
  onSuccess?: (result: ImageKitUploadResult) => void
  onError?: (error: string) => void
}

interface UseUploadReturn {
  upload: (file: File, customFileName?: string) => Promise<ImageKitUploadResult | null>
  progress: UploadProgress
  isUploading: boolean
  error: string | null
  result: ImageKitUploadResult | null
  reset: () => void
}

export function useUpload({ folder, onSuccess, onError }: UseUploadOptions): UseUploadReturn {
  const [progress, setProgress] = useState<UploadProgress>({ loaded: 0, total: 0, percentage: 0 })
  const [isUploading, setIsUploading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [result, setResult] = useState<ImageKitUploadResult | null>(null)

  const reset = useCallback(() => {
    setProgress({ loaded: 0, total: 0, percentage: 0 })
    setIsUploading(false)
    setError(null)
    setResult(null)
  }, [])

  const upload = useCallback(async (file: File, customFileName?: string): Promise<ImageKitUploadResult | null> => {
    // Validate client-side
    const validationError = validateFile(file)
    if (validationError) {
      setError(validationError)
      onError?.(validationError)
      return null
    }

    setIsUploading(true)
    setError(null)
    setProgress({ loaded: 0, total: file.size, percentage: 0 })

    try {
      // Step 1: Get auth params from our secure endpoint
      const authRes = await fetch('/api/imagekit-auth')
      if (!authRes.ok) {
        throw new Error('Failed to authenticate upload. Please sign in again.')
      }
      const authParams = await authRes.json()

      // Step 2: Upload directly to ImageKit using their Upload API
      const formData = new FormData()
      formData.append('file', file)
      formData.append('fileName', customFileName || file.name)
      formData.append('folder', `/CampusDex/${folder}`)
      formData.append('publicKey', process.env.NEXT_PUBLIC_IMAGEKIT_PUBLIC_KEY || '')
      formData.append('signature', authParams.signature)
      formData.append('expire', String(authParams.expire))
      formData.append('token', authParams.token)
      formData.append('useUniqueFileName', 'true')

      const xhr = new XMLHttpRequest()
      
      const uploadResult = await new Promise<ImageKitUploadResult>((resolve, reject) => {
        xhr.upload.addEventListener('progress', (e) => {
          if (e.lengthComputable) {
            const percentage = Math.round((e.loaded / e.total) * 100)
            setProgress({ loaded: e.loaded, total: e.total, percentage })
          }
        })

        xhr.addEventListener('load', () => {
          if (xhr.status >= 200 && xhr.status < 300) {
            const data = JSON.parse(xhr.responseText)
            resolve({
              url: data.url,
              fileId: data.fileId,
              name: data.name,
              filePath: data.filePath,
              size: data.size,
              width: data.width || undefined,
              height: data.height || undefined,
              thumbnailUrl: data.thumbnailUrl || undefined,
            })
          } else {
            const errorData = JSON.parse(xhr.responseText || '{}')
            reject(new Error(errorData.message || `Upload failed with status ${xhr.status}`))
          }
        })

        xhr.addEventListener('error', () => reject(new Error('Network error during upload')))
        xhr.addEventListener('timeout', () => reject(new Error('Upload timed out')))
        xhr.addEventListener('abort', () => reject(new Error('Upload was cancelled')))

        xhr.timeout = 120000 // 2 minute timeout
        xhr.open('POST', 'https://upload.imagekit.io/api/v2/files/upload')
        xhr.send(formData)
      })

      setResult(uploadResult)
      setProgress({ loaded: file.size, total: file.size, percentage: 100 })
      onSuccess?.(uploadResult)
      return uploadResult
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Upload failed'
      setError(message)
      onError?.(message)
      return null
    } finally {
      setIsUploading(false)
    }
  }, [folder, onSuccess, onError])

  return { upload, progress, isUploading, error, result, reset }
}
