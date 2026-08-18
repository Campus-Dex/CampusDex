import { describe, it, expect } from 'vitest'
import { clampZoom, isPdfUrl, MIN_ZOOM, MAX_ZOOM } from '@/components/ui/media-lightbox'

describe('clampZoom', () => {
  it('never goes below fit-to-screen or above the cap', () => {
    expect(clampZoom(0.2)).toBe(MIN_ZOOM)
    expect(clampZoom(99)).toBe(MAX_ZOOM)
  })

  it('keeps values in range and rounds pinch noise', () => {
    expect(clampZoom(2.5)).toBe(2.5)
    expect(clampZoom(1.23456)).toBe(1.23)
  })
})

describe('isPdfUrl', () => {
  it('detects pdfs regardless of case and query string', () => {
    expect(isPdfUrl('https://cdn.test/a/Report.PDF?tr=w-800')).toBe(true)
    expect(isPdfUrl('https://cdn.test/a/photo.jpg')).toBe(false)
    expect(isPdfUrl('https://cdn.test/pdf/photo.png')).toBe(false)
  })
})
