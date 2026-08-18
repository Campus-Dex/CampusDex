// Post media URL helpers. Kept out of media-lightbox.tsx because that file is
// 'use client' — every export of a client module becomes a client reference, so
// generateMetadata (server-side) could not call these from there.

export const isPdfUrl = (url: string) => url.split('?')[0].toLowerCase().endsWith('.pdf')

/**
 * ImageKit rasterises one page of a document at this path. Pages past the end
 * return 400, which is how the lightbox discovers the page count.
 */
export const pdfThumbnailUrl = (url: string, page = 1, width = 1200) =>
  `${url.split('?')[0]}/ik-thumbnail.jpg?tr=w-${width},pg-${page}`

// 1.91:1 link-preview card, jpg, small enough for WhatsApp's ~600KB thumbnail
// ceiling. pdfThumbnailUrl already supplies `w-1200`, so the width lives outside
// OG_FIT to keep it out of the transform chain twice.
const OG_FIT = 'h-630,cm-pad_resize,f-jpg,q-70'

/** og:image for a post, or undefined for text-only/poll posts (title+description card). */
export function postOgImage(mediaUrls?: string[] | null) {
  const media = mediaUrls?.[0]
  if (!media) return undefined
  return isPdfUrl(media)
    ? `${pdfThumbnailUrl(media)},${OG_FIT}`
    : `${media.split('?')[0]}?tr=w-1200,${OG_FIT}`
}
