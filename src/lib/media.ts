// Post media URL helpers. Kept out of media-lightbox.tsx because that file is
// 'use client' — every export of a client module becomes a client reference, so
// generateMetadata (server-side) could not call these from there.

export const isPdfUrl = (url: string) => url.split('?')[0].toLowerCase().endsWith('.pdf')

export const isVideoUrl = (url: string) =>
  /\.(mp4|webm|mov|m4v)$/.test(url.split('?')[0].toLowerCase())

/**
 * ImageKit rasterises one page of a document at this path. Pages past the end
 * return 400, which is how the lightbox discovers the page count.
 */
export const pdfThumbnailUrl = (url: string, page = 1, width = 1200) =>
  `${url.split('?')[0]}/ik-thumbnail.jpg?tr=w-${width},pg-${page}`

/** Still image for any post media: page 1 of a PDF, a video's first frame, or the image itself. */
export const mediaThumbnailUrl = (url: string, width = 800) =>
  isPdfUrl(url)
    ? pdfThumbnailUrl(url, 1, width)
    : isVideoUrl(url)
      ? `${url.split('?')[0]}/ik-thumbnail.jpg?tr=w-${width}`
      : url

// 1.91:1 link-preview cards, jpg, small enough for WhatsApp's ~600KB thumbnail
// ceiling. pdfThumbnailUrl already supplies `w-1200`, so the width lives outside
// these strings to keep it out of the transform chain twice.
//
// Documents crop to the top of page 1 rather than shrinking the whole A4 sheet
// into a letterbox: the letterboxed version renders as an illegible grey blob in
// a chat preview, while the top band keeps the letterhead and subject readable.
const OG_FIT_DOCUMENT = 'h-630,cm-extract,fo-top,f-jpg,q-70'
const OG_FIT_IMAGE = 'h-630,cm-pad_resize,f-jpg,q-70'

/** og:image for a post, or undefined for text-only/poll posts (title+description card). */
export function postOgImage(mediaUrls?: string[] | null) {
  const media = mediaUrls?.[0]
  if (!media) return undefined
  if (isPdfUrl(media)) return `${pdfThumbnailUrl(media)},${OG_FIT_DOCUMENT}`
  if (isVideoUrl(media)) return `${mediaThumbnailUrl(media, 1200)},${OG_FIT_IMAGE}`
  return `${media.split('?')[0]}?tr=w-1200,${OG_FIT_IMAGE}`
}
