import { ImageKit } from '@imagekit/nodejs'

// ─── Server-Only ImageKit Instance ──────────────────────────────────
// Lazy-initialized to avoid build-time errors when env vars aren't set.

let _imagekit: ImageKit | null = null

function getImageKit(): ImageKit {
  if (!_imagekit) {
    _imagekit = new ImageKit({
      privateKey: (process.env.IMAGEKIT_PRIVATE_KEY || '').trim(),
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
  const fileData = Buffer.isBuffer(options.file)
    ? options.file.toString('base64')
    : options.file

  const response = await ik.files.upload({
    file: fileData,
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
