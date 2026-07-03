'use client'

import { useState, useCallback, useMemo } from 'react'
import { cn } from '@/lib/utils'

// ─── OptimizedImage Component ───────────────────────────────────────
// Wraps standard <img> with ImageKit URL transformations,
// lazy loading, blur placeholders, and error fallback.

const IMAGEKIT_ENDPOINT = process.env.NEXT_PUBLIC_IMAGEKIT_URL_ENDPOINT || ''
const FALLBACK_IMAGE = '/icon-512x512.png'

interface TransformOptions {
  width?: number
  height?: number
  quality?: number
  format?: 'auto' | 'webp' | 'avif' | 'jpg' | 'png'
  crop?: 'maintain_ratio' | 'force' | 'at_least' | 'at_max'
  focus?: 'auto' | 'center' | 'face'
}

function buildUrl(url: string, transforms: TransformOptions): string {
  if (!url || !IMAGEKIT_ENDPOINT || !url.startsWith(IMAGEKIT_ENDPOINT)) {
    return url
  }

  const parts: string[] = []
  if (transforms.width) parts.push(`w-${transforms.width}`)
  if (transforms.height) parts.push(`h-${transforms.height}`)
  if (transforms.quality) parts.push(`q-${transforms.quality}`)
  if (transforms.format) parts.push(`f-${transforms.format}`)
  if (transforms.crop) parts.push(`c-${transforms.crop}`)
  if (transforms.focus) parts.push(`fo-${transforms.focus}`)

  // Defaults
  if (!transforms.format) parts.push('f-auto')
  if (!transforms.quality) parts.push('q-80')

  if (parts.length === 0) return url

  const path = url.replace(IMAGEKIT_ENDPOINT, '')
  return `${IMAGEKIT_ENDPOINT}/tr:${parts.join(',')}${path}`
}

interface OptimizedImageProps {
  src: string
  alt: string
  width?: number
  height?: number
  className?: string
  quality?: number
  priority?: boolean
  fallback?: string
  responsive?: boolean
  sizes?: string
  onLoad?: () => void
  onClick?: () => void
  style?: React.CSSProperties
}

export function OptimizedImage({
  src,
  alt,
  width,
  height,
  className,
  quality = 80,
  priority = false,
  fallback = FALLBACK_IMAGE,
  responsive = false,
  sizes,
  onLoad,
  onClick,
  style,
}: OptimizedImageProps) {
  const [hasError, setHasError] = useState(false)
  const [isLoaded, setIsLoaded] = useState(false)

  const isImageKit = src && IMAGEKIT_ENDPOINT && src.startsWith(IMAGEKIT_ENDPOINT)

  // Build optimized URL
  const optimizedSrc = useMemo(() => {
    if (!isImageKit || hasError) return hasError ? fallback : src
    return buildUrl(src, {
      width,
      height,
      quality,
      format: 'auto',
      crop: width && height ? 'maintain_ratio' : undefined,
    })
  }, [src, width, height, quality, isImageKit, hasError, fallback])

  // Build blur placeholder
  const blurSrc = useMemo(() => {
    if (!isImageKit) return undefined
    return buildUrl(src, { width: 40, quality: 20 }) + ',bl-30'
  }, [src, isImageKit])

  // Build responsive srcSet
  const srcSet = useMemo(() => {
    if (!isImageKit || !responsive) return undefined
    const widths = [320, 640, 960, 1280, 1920]
    return widths
      .map(w => `${buildUrl(src, { width: w, quality, format: 'auto' })} ${w}w`)
      .join(', ')
  }, [src, quality, isImageKit, responsive])

  const handleError = useCallback(() => {
    if (!hasError) {
      setHasError(true)
    }
  }, [hasError])

  const handleLoad = useCallback(() => {
    setIsLoaded(true)
    onLoad?.()
  }, [onLoad])

  return (
    <div className={cn('relative overflow-hidden', className)} style={style} onClick={onClick}>
      {/* Blur placeholder */}
      {blurSrc && !isLoaded && !priority && (
        <img
          src={blurSrc}
          alt=""
          aria-hidden="true"
          className="absolute inset-0 w-full h-full object-cover scale-110 blur-lg"
          style={{ filter: 'blur(20px)', transform: 'scale(1.1)' }}
        />
      )}

      {/* Main image */}
      <img
        src={optimizedSrc}
        alt={alt}
        width={width}
        height={height}
        loading={priority ? 'eager' : 'lazy'}
        decoding={priority ? 'sync' : 'async'}
        srcSet={srcSet}
        sizes={sizes || (responsive ? '(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw' : undefined)}
        onError={handleError}
        onLoad={handleLoad}
        className={cn(
          'transition-opacity duration-500',
          isLoaded ? 'opacity-100' : 'opacity-0',
          // If no blur placeholder, show immediately
          (!blurSrc || priority) && 'opacity-100',
          'w-full h-full object-cover'
        )}
      />
    </div>
  )
}
