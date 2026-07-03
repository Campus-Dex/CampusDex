import { ImageKit } from '@imagekit/nodejs'

// ─── Server-Only ImageKit Instance ──────────────────────────────────
// This file must NEVER be imported from client components.
// The private key is only available server-side.
// Lazy-initialized to avoid build-time errors when env vars aren't set.

let _imagekit: ImageKit | null = null

function getImageKit(): ImageKit {
  if (!_imagekit) {
    _imagekit = new ImageKit({
      publicKey: (process.env.IMAGEKIT_PUBLIC_KEY || '').trim(),
      privateKey: (process.env.IMAGEKIT_PRIVATE_KEY || '').trim(),
      urlEndpoint: (process.env.IMAGEKIT_URL_ENDPOINT || '').trim(),
    })
  }
  return _imagekit
}

// ─── Auth Params (for client-side uploads) ──────────────────────────

export function getAuthParams() {
  return getImageKit().helper.getAuthenticationParameters()
}

// ─── Server-Side Upload ─────────────────────────────────────────────

interface ServerUploadOptions {
  file: Buffer | string // Buffer for binary, base64 string, or URL
  fileName: string
  folder: string
  tags?: string[]
  useUniqueFileName?: boolean
}

export interface ImageKitUploadResult {
  url: string
  fileId: string
  name: string
  filePath: string
  size: number
  width?: number
  height?: number
  thumbnailUrl?: string
}

export async function serverUpload(options: ServerUploadOptions): Promise<ImageKitUploadResult> {
  const ik = getImageKit()
  const response = await ik.files.upload({
    file: options.file,
    fileName: options.fileName,
    folder: `/CampusDex/${options.folder}`,
    tags: options.tags,
    useUniqueFileName: options.useUniqueFileName ?? true,
  })

  return {
    url: response.url!,
    fileId: response.fileId!,
    name: response.name!,
    filePath: response.filePath!,
    size: response.size!,
    width: response.width ?? undefined,
    height: response.height ?? undefined,
    thumbnailUrl: response.thumbnailUrl ?? undefined,
  }
}

// ─── Delete ─────────────────────────────────────────────────────────

export async function deleteFile(fileId: string): Promise<void> {
  if (!fileId) return
  try {
    await getImageKit().files.delete(fileId)
  } catch (error: unknown) {
    // Silently handle "file not found" — it may already be deleted
    const errMsg = error instanceof Error ? error.message : String(error)
    if (!errMsg.includes('not found')) {
      console.error('ImageKit delete error:', error)
      throw error
    }
  }
}

// ─── Optimized URL Builder ──────────────────────────────────────────

interface TransformOptions {
  width?: number
  height?: number
  quality?: number
  blur?: number
  format?: 'auto' | 'webp' | 'avif' | 'jpg' | 'png'
  crop?: 'maintain_ratio' | 'force' | 'at_least' | 'at_max'
  focus?: 'auto' | 'center' | 'face'
}

export function getOptimizedUrl(url: string, transforms?: TransformOptions): string {
  // If not an ImageKit URL, return as-is
  const endpoint = process.env.IMAGEKIT_URL_ENDPOINT || ''
  if (!url || !endpoint || !url.startsWith(endpoint)) {
    return url
  }

  const parts: string[] = []
  if (transforms?.width) parts.push(`w-${transforms.width}`)
  if (transforms?.height) parts.push(`h-${transforms.height}`)
  if (transforms?.quality) parts.push(`q-${transforms.quality}`)
  if (transforms?.blur) parts.push(`bl-${transforms.blur}`)
  if (transforms?.format) parts.push(`f-${transforms.format}`)
  if (transforms?.crop) parts.push(`c-${transforms.crop}`)
  if (transforms?.focus) parts.push(`fo-${transforms.focus}`)

  // Default optimizations
  if (!transforms?.format) parts.push('f-auto')
  if (!transforms?.quality) parts.push('q-80')

  if (parts.length === 0) return url

  // Insert transformation string into URL: endpoint/tr:transforms/path
  const path = url.replace(endpoint, '')
  return `${endpoint}/tr:${parts.join(',')}${path}`
}

// ─── Blur Placeholder URL ───────────────────────────────────────────

export function getBlurPlaceholderUrl(url: string): string {
  return getOptimizedUrl(url, { width: 40, quality: 20, blur: 30 })
}
