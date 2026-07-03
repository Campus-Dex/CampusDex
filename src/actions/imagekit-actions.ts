'use server'

import { createClient } from '@/lib/supabase/server'
import { serverUpload, deleteFile, type ImageKitUploadResult } from '@/lib/imagekit'

// ─── Allowed MIME Types ─────────────────────────────────────────────

const ALLOWED_IMAGE_TYPES = [
  'image/jpeg', 'image/jpg', 'image/png', 'image/webp',
  'image/gif', 'image/svg+xml',
]

const ALLOWED_DOCUMENT_TYPES = ['application/pdf']

const ALLOWED_TYPES = [...ALLOWED_IMAGE_TYPES, ...ALLOWED_DOCUMENT_TYPES]

const MAX_FILE_SIZE = 10 * 1024 * 1024 // 10 MB

// ─── Validation ─────────────────────────────────────────────────────

function validateFile(file: File): string | null {
  if (!ALLOWED_TYPES.includes(file.type)) {
    return `Unsupported file type: ${file.type}. Allowed: JPG, PNG, WEBP, GIF, SVG, PDF`
  }
  if (file.size > MAX_FILE_SIZE) {
    return `File too large: ${(file.size / 1024 / 1024).toFixed(1)}MB. Maximum: 10MB`
  }
  // Validate extension matches MIME type (prevents spoofed uploads)
  const ext = file.name.split('.').pop()?.toLowerCase()
  const validExtensions = ['jpg', 'jpeg', 'png', 'webp', 'gif', 'svg', 'pdf']
  if (!ext || !validExtensions.includes(ext)) {
    return `Unsupported file extension: .${ext}`
  }
  return null
}

// ─── Server-Side Upload (from Server Actions) ───────────────────────

export async function uploadToImageKit(
  file: File | Buffer,
  folder: string,
  fileName?: string
): Promise<{ data?: ImageKitUploadResult; error?: string }> {
  // Auth check
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return { error: 'Not authenticated' }

  try {
    let buffer: Buffer
    let finalFileName: string

    if (file instanceof File) {
      // Validate file
      const validationError = validateFile(file)
      if (validationError) return { error: validationError }

      const arrayBuffer = await file.arrayBuffer()
      buffer = Buffer.from(arrayBuffer)
      finalFileName = fileName || file.name
    } else {
      buffer = file
      finalFileName = fileName || `upload_${Date.now()}`
    }

    const result = await serverUpload({
      file: buffer,
      fileName: finalFileName,
      folder,
    })

    return { data: result }
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Upload failed'
    console.error('ImageKit upload error:', error)
    return { error: message }
  }
}

// ─── Server-Side Upload from Base64 ─────────────────────────────────

export async function uploadBase64ToImageKit(
  base64: string,
  folder: string,
  fileName: string,
  contentType?: string
): Promise<{ data?: ImageKitUploadResult; error?: string }> {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return { error: 'Not authenticated' }

  try {
    const buffer = Buffer.from(base64, 'base64')

    if (buffer.length > MAX_FILE_SIZE) {
      return { error: `File too large: ${(buffer.length / 1024 / 1024).toFixed(1)}MB. Maximum: 10MB` }
    }

    const result = await serverUpload({
      file: buffer,
      fileName,
      folder,
    })

    return { data: result }
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Upload failed'
    console.error('ImageKit base64 upload error:', error)
    return { error: message }
  }
}

// ─── Server-Side Upload from Buffer (no auth check — for API routes) ─

export async function uploadBufferToImageKit(
  buffer: Buffer,
  folder: string,
  fileName: string
): Promise<{ data?: ImageKitUploadResult; error?: string }> {
  try {
    if (buffer.length > MAX_FILE_SIZE) {
      return { error: `File too large: ${(buffer.length / 1024 / 1024).toFixed(1)}MB. Maximum: 10MB` }
    }

    const result = await serverUpload({
      file: buffer,
      fileName,
      folder,
    })

    return { data: result }
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Upload failed'
    console.error('ImageKit buffer upload error:', error)
    return { error: message }
  }
}

// ─── Delete File ────────────────────────────────────────────────────

export async function deleteImageKitFile(fileId: string): Promise<{ success?: boolean; error?: string }> {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return { error: 'Not authenticated' }

  try {
    await deleteFile(fileId)
    return { success: true }
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Delete failed'
    console.error('ImageKit delete error:', error)
    return { error: message }
  }
}
