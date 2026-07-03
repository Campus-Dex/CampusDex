'use client'

import { useState, useRef, useCallback } from 'react'
import { Upload as UploadIcon, X, FileText, CheckCircle2, AlertCircle, Loader2, RotateCcw, ImageIcon } from 'lucide-react'
import { toast } from 'sonner'
import { useUpload } from '@/hooks/useUpload'
import { cn } from '@/lib/utils'
import type { ImageKitUploadResult, UploadState } from '@/types/database'

// ─── Upload Component Props ─────────────────────────────────────────

interface UploadProps {
  folder: string
  onComplete?: (result: ImageKitUploadResult) => void
  onMultiComplete?: (results: ImageKitUploadResult[]) => void
  multiple?: boolean
  maxFiles?: number
  className?: string
  compact?: boolean
  accept?: string
  label?: string
  description?: string
}

// ─── Allowed Files ──────────────────────────────────────────────────

const ACCEPT_STRING = 'image/jpeg,image/jpg,image/png,image/webp,image/gif,image/svg+xml,application/pdf'

export function Upload({
  folder,
  onComplete,
  onMultiComplete,
  multiple = false,
  maxFiles = 5,
  className,
  compact = false,
  accept = ACCEPT_STRING,
  label,
  description,
}: UploadProps) {
  const [files, setFiles] = useState<UploadState[]>([])
  const [isDragging, setIsDragging] = useState(false)
  const fileInputRef = useRef<HTMLInputElement>(null)
  const { upload, isUploading } = useUpload({ folder })

  // ─── File Selection ─────────────────────────────────────────

  const addFiles = useCallback((newFiles: FileList | File[]) => {
    const fileArray = Array.from(newFiles)
    const remaining = multiple ? maxFiles - files.length : 1

    if (fileArray.length > remaining) {
      toast.error(`Maximum ${maxFiles} files allowed`)
    }

    const toAdd = fileArray.slice(0, remaining).map((file): UploadState => ({
      file,
      preview: file.type.startsWith('image/') ? URL.createObjectURL(file) : undefined,
      progress: 0,
      status: 'pending',
    }))

    if (!multiple) {
      // Single mode: replace existing
      files.forEach(f => { if (f.preview) URL.revokeObjectURL(f.preview) })
      setFiles(toAdd)
    } else {
      setFiles(prev => [...prev, ...toAdd])
    }
  }, [files, maxFiles, multiple])

  const removeFile = useCallback((index: number) => {
    setFiles(prev => {
      const removed = prev[index]
      if (removed.preview) URL.revokeObjectURL(removed.preview)
      return prev.filter((_, i) => i !== index)
    })
  }, [])

  // ─── Upload All ─────────────────────────────────────────────

  const uploadAll = useCallback(async () => {
    const pendingFiles = files.filter(f => f.status === 'pending' || f.status === 'error')
    if (pendingFiles.length === 0) return

    const results: ImageKitUploadResult[] = []

    for (let i = 0; i < files.length; i++) {
      const fileState = files[i]
      if (fileState.status !== 'pending' && fileState.status !== 'error') continue

      setFiles(prev => prev.map((f, idx) => idx === i ? { ...f, status: 'uploading' as const, progress: 0 } : f))

      const result = await upload(fileState.file)

      if (result) {
        setFiles(prev => prev.map((f, idx) => idx === i ? { ...f, status: 'success' as const, progress: 100, result } : f))
        results.push(result)
        if (!multiple) onComplete?.(result)
      } else {
        setFiles(prev => prev.map((f, idx) => idx === i ? { ...f, status: 'error' as const, error: 'Upload failed' } : f))
      }
    }

    if (multiple && results.length > 0) {
      onMultiComplete?.(results)
    }

    if (results.length === pendingFiles.length) {
      toast.success(`${results.length} file${results.length > 1 ? 's' : ''} uploaded successfully`)
    } else if (results.length > 0) {
      toast.warning(`${results.length}/${pendingFiles.length} files uploaded`)
    }
  }, [files, upload, multiple, onComplete, onMultiComplete])

  // Auto-upload in single mode
  const handleAutoUpload = useCallback(async (fileState: UploadState) => {
    setFiles([{ ...fileState, status: 'uploading', progress: 0 }])
    const result = await upload(fileState.file)
    if (result) {
      setFiles([{ ...fileState, status: 'success', progress: 100, result }])
      onComplete?.(result)
    } else {
      setFiles([{ ...fileState, status: 'error', error: 'Upload failed' }])
    }
  }, [upload, onComplete])

  // ─── Drag & Drop ────────────────────────────────────────────

  const handleDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault()
    setIsDragging(false)
    if (e.dataTransfer.files.length > 0) {
      addFiles(e.dataTransfer.files)
    }
  }, [addFiles])

  const handleDragOver = useCallback((e: React.DragEvent) => {
    e.preventDefault()
    setIsDragging(true)
  }, [])

  const handleDragLeave = useCallback((e: React.DragEvent) => {
    e.preventDefault()
    setIsDragging(false)
  }, [])

  const handleFileInput = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files) {
      addFiles(e.target.files)
    }
    if (fileInputRef.current) fileInputRef.current.value = ''
  }, [addFiles])

  // ─── Render ─────────────────────────────────────────────────

  const hasFiles = files.length > 0
  const hasPendingFiles = files.some(f => f.status === 'pending' || f.status === 'error')
  const allDone = files.length > 0 && files.every(f => f.status === 'success')

  if (compact && !hasFiles) {
    return (
      <>
        <input ref={fileInputRef} type="file" accept={accept} multiple={multiple} onChange={handleFileInput} className="hidden" />
        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-xl
            bg-[hsl(var(--muted))] hover:bg-[hsl(var(--muted))]/80 text-[hsl(var(--foreground))]
            transition-all duration-200 hover:scale-[1.02] active:scale-95"
        >
          <UploadIcon className="w-4 h-4" />
          {label || 'Upload'}
        </button>
      </>
    )
  }

  return (
    <div className={cn('space-y-3', className)}>
      {/* Drop Zone */}
      {(!hasFiles || multiple) && (
        <div
          onDrop={handleDrop}
          onDragOver={handleDragOver}
          onDragLeave={handleDragLeave}
          onClick={() => fileInputRef.current?.click()}
          className={cn(
            'relative flex flex-col items-center justify-center gap-3 p-8 rounded-2xl border-2 border-dashed cursor-pointer',
            'transition-all duration-300 ease-out group',
            isDragging
              ? 'border-blue-500 bg-blue-500/10 scale-[1.01]'
              : 'border-[hsl(var(--border))] hover:border-blue-400/50 hover:bg-[hsl(var(--muted))]/50',
            compact && 'p-4'
          )}
        >
          <input
            ref={fileInputRef}
            type="file"
            accept={accept}
            multiple={multiple}
            onChange={handleFileInput}
            className="hidden"
          />

          <div className={cn(
            'w-12 h-12 rounded-2xl flex items-center justify-center transition-all duration-300',
            isDragging ? 'bg-blue-500/20 text-blue-500 scale-110' : 'bg-[hsl(var(--muted))] text-[hsl(var(--muted-foreground))] group-hover:text-blue-500 group-hover:bg-blue-500/10',
            compact && 'w-10 h-10'
          )}>
            <UploadIcon className={cn('w-5 h-5', compact && 'w-4 h-4')} />
          </div>

          <div className="text-center">
            <p className={cn('text-sm font-semibold', compact && 'text-xs')}>
              {isDragging ? 'Drop files here' : (label || 'Drag & drop or click to upload')}
            </p>
            <p className="text-xs text-[hsl(var(--muted-foreground))] mt-1">
              {description || 'JPG, PNG, WEBP, GIF, SVG, PDF • Max 10MB'}
            </p>
          </div>
        </div>
      )}

      {/* File Preview Grid */}
      {hasFiles && (
        <div className="space-y-2">
          {files.map((fileState, i) => (
            <div
              key={`${fileState.file.name}-${i}`}
              className={cn(
                'flex items-center gap-3 p-3 rounded-xl border transition-all duration-200',
                'bg-[hsl(var(--card))] border-[hsl(var(--border))]',
                fileState.status === 'success' && 'border-emerald-500/30 bg-emerald-500/5',
                fileState.status === 'error' && 'border-red-500/30 bg-red-500/5',
                fileState.status === 'uploading' && 'border-blue-500/30'
              )}
            >
              {/* Preview Thumbnail */}
              <div className="w-10 h-10 rounded-lg overflow-hidden shrink-0 bg-[hsl(var(--muted))] flex items-center justify-center">
                {fileState.preview ? (
                  <img src={fileState.preview} alt="" className="w-full h-full object-cover" />
                ) : (
                  <FileText className="w-5 h-5 text-[hsl(var(--muted-foreground))]" />
                )}
              </div>

              {/* File Info & Progress */}
              <div className="flex-1 min-w-0">
                <p className="text-sm font-medium truncate">{fileState.file.name}</p>
                <p className="text-xs text-[hsl(var(--muted-foreground))]">
                  {(fileState.file.size / 1024 / 1024).toFixed(2)} MB
                </p>

                {/* Progress Bar */}
                {fileState.status === 'uploading' && (
                  <div className="mt-1.5 h-1.5 w-full bg-[hsl(var(--muted))] rounded-full overflow-hidden">
                    <div
                      className="h-full bg-blue-500 rounded-full transition-all duration-300 ease-out"
                      style={{ width: `${fileState.progress}%` }}
                    />
                  </div>
                )}
              </div>

              {/* Status Icons */}
              <div className="shrink-0 flex items-center gap-1">
                {fileState.status === 'uploading' && (
                  <Loader2 className="w-4 h-4 text-blue-500 animate-spin" />
                )}
                {fileState.status === 'success' && (
                  <CheckCircle2 className="w-4 h-4 text-emerald-500" />
                )}
                {fileState.status === 'error' && (
                  <>
                    <AlertCircle className="w-4 h-4 text-red-500" />
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation()
                        setFiles(prev => prev.map((f, idx) => idx === i ? { ...f, status: 'pending' as const, error: undefined } : f))
                      }}
                      className="p-1 hover:bg-[hsl(var(--muted))] rounded-md transition-colors"
                      title="Retry"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                    </button>
                  </>
                )}
                {(fileState.status === 'pending' || fileState.status === 'error') && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation()
                      removeFile(i)
                    }}
                    className="p-1 hover:bg-[hsl(var(--muted))] rounded-md transition-colors text-[hsl(var(--muted-foreground))] hover:text-[hsl(var(--foreground))]"
                    title="Remove"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>
          ))}

          {/* Upload Button */}
          {hasPendingFiles && (
            <button
              type="button"
              onClick={uploadAll}
              disabled={isUploading}
              className={cn(
                'w-full py-2.5 px-4 rounded-xl font-semibold text-sm transition-all duration-200',
                'bg-blue-600 hover:bg-blue-700 text-white',
                'disabled:opacity-50 disabled:cursor-not-allowed',
                'hover:scale-[1.01] active:scale-[0.99]'
              )}
            >
              {isUploading ? (
                <span className="flex items-center justify-center gap-2">
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Uploading...
                </span>
              ) : (
                `Upload ${files.filter(f => f.status === 'pending' || f.status === 'error').length} file${files.filter(f => f.status === 'pending' || f.status === 'error').length > 1 ? 's' : ''}`
              )}
            </button>
          )}

          {/* All Done */}
          {allDone && (
            <p className="text-center text-xs text-emerald-500 font-medium py-1">
              ✓ All files uploaded successfully
            </p>
          )}
        </div>
      )}
    </div>
  )
}
