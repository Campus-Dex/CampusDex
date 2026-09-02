import { describe, it, expect } from 'vitest'
import { clampZoom, MIN_ZOOM, MAX_ZOOM } from '@/components/ui/media-lightbox'
import { isPdfUrl, isVideoUrl, mediaThumbnailUrl, pdfThumbnailUrl, postOgImage } from '@/lib/media'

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

describe('pdfThumbnailUrl', () => {
  it('appends ImageKit page-1 rendering and drops any existing query', () => {
    expect(pdfThumbnailUrl('https://ik.imagekit.io/x/notice.pdf?tr=w-100')).toBe(
      'https://ik.imagekit.io/x/notice.pdf/ik-thumbnail.jpg?tr=w-1200,pg-1'
    )
    expect(pdfThumbnailUrl('https://ik.imagekit.io/x/notice.pdf', 3, 800)).toBe(
      'https://ik.imagekit.io/x/notice.pdf/ik-thumbnail.jpg?tr=w-800,pg-3'
    )
  })
})

describe('postOgImage', () => {
  it('has no thumbnail for text-only and poll posts', () => {
    expect(postOgImage(undefined)).toBeUndefined()
    expect(postOgImage([])).toBeUndefined()
  })

  it('fits an image post to a 1.91:1 jpg card', () => {
    expect(postOgImage(['https://ik.imagekit.io/x/photo.png'])).toBe(
      'https://ik.imagekit.io/x/photo.png?tr=w-1200,h-630,cm-pad_resize,f-jpg,q-70'
    )
  })

  it('crops to the top of page 1 for a pdf post, without repeating the width', () => {
    const url = postOgImage(['https://ik.imagekit.io/x/notice.pdf'])!
    expect(url).toBe(
      'https://ik.imagekit.io/x/notice.pdf/ik-thumbnail.jpg?tr=w-1200,pg-1,h-630,cm-extract,fo-top,f-jpg,q-70'
    )
    expect(url.match(/w-1200/g)).toHaveLength(1)
  })
})

describe('video media', () => {
  it('detects videos regardless of case and query string', () => {
    expect(isVideoUrl('https://cdn.test/a/Clip.MP4?tr=w-800')).toBe(true)
    expect(isVideoUrl('https://cdn.test/a/clip.webm')).toBe(true)
    expect(isVideoUrl('https://cdn.test/mp4/photo.jpg')).toBe(false)
  })

  it('thumbnails a video first frame, a pdf page 1, and passes images through', () => {
    expect(mediaThumbnailUrl('https://ik.imagekit.io/x/clip.mp4')).toBe(
      'https://ik.imagekit.io/x/clip.mp4/ik-thumbnail.jpg?tr=w-800'
    )
    expect(mediaThumbnailUrl('https://ik.imagekit.io/x/notice.pdf')).toBe(
      'https://ik.imagekit.io/x/notice.pdf/ik-thumbnail.jpg?tr=w-800,pg-1'
    )
    expect(mediaThumbnailUrl('https://ik.imagekit.io/x/photo.jpg')).toBe('https://ik.imagekit.io/x/photo.jpg')
  })

  it('uses the poster frame for a video og:image', () => {
    expect(postOgImage(['https://ik.imagekit.io/x/clip.mp4'])).toBe(
      'https://ik.imagekit.io/x/clip.mp4/ik-thumbnail.jpg?tr=w-1200,h-630,cm-pad_resize,f-jpg,q-70'
    )
  })
})
