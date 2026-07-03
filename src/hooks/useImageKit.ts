'use client'

import { useMemo } from 'react'

// ─── ImageKit URL Utilities (Client-Side) ───────────────────────────

const IMAGEKIT_ENDPOINT = process.env.NEXT_PUBLIC_IMAGEKIT_URL_ENDPOINT || ''

interface TransformOptions {
  width?: number
  height?: number
  quality?: number
  blur?: number
  format?: 'auto' | 'webp' | 'avif' | 'jpg' | 'png'
  crop?: 'maintain_ratio' | 'force' | 'at_least' | 'at_max'
  focus?: 'auto' | 'center' | 'face'
}

function buildTransformUrl(url: string, transforms?: TransformOptions): string {
  if (!url || !IMAGEKIT_ENDPOINT || !url.startsWith(IMAGEKIT_ENDPOINT)) {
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

  const path = url.replace(IMAGEKIT_ENDPOINT, '')
  return `${IMAGEKIT_ENDPOINT}/tr:${parts.join(',')}${path}`
}

export function useImageKit() {
  const helpers = useMemo(() => ({
    /**
     * Generate an optimized ImageKit URL with transformations
     */
    getOptimizedUrl: (url: string, transforms?: TransformOptions): string => {
      return buildTransformUrl(url, transforms)
    },

    /**
     * Generate a tiny blurred placeholder for progressive loading
     */
    getBlurPlaceholder: (url: string): string => {
      return buildTransformUrl(url, { width: 40, quality: 20, blur: 30 })
    },

    /**
     * Generate a thumbnail URL
     */
    getThumbnail: (url: string, size = 200): string => {
      return buildTransformUrl(url, { width: size, height: size, crop: 'maintain_ratio', focus: 'auto' })
    },

    /**
     * Generate a responsive srcSet string for an image
     */
    getSrcSet: (url: string, widths: number[] = [320, 640, 960, 1280, 1920]): string => {
      return widths
        .map(w => `${buildTransformUrl(url, { width: w })} ${w}w`)
        .join(', ')
    },

    /**
     * Check if a URL is an ImageKit URL
     */
    isImageKitUrl: (url: string): boolean => {
      return Boolean(url && IMAGEKIT_ENDPOINT && url.startsWith(IMAGEKIT_ENDPOINT))
    },
  }), [])

  return helpers
}

// Also export standalone functions for non-hook contexts
export const getOptimizedUrl = (url: string, transforms?: TransformOptions): string => buildTransformUrl(url, transforms)
export const getBlurPlaceholder = (url: string): string => buildTransformUrl(url, { width: 40, quality: 20, blur: 30 })
