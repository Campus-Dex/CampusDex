'use client'

import { useState, useRef, useEffect } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { X, ZoomIn, ZoomOut, RotateCw, Check, Loader2, Image as ImageIcon } from 'lucide-react'

interface AvatarCropModalProps {
  isOpen: boolean
  imageSrc: string | null
  onClose: () => void
  onCropComplete: (croppedBlob: Blob) => Promise<void>
  isUploading: boolean
}

export function AvatarCropModal({
  isOpen,
  imageSrc,
  onClose,
  onCropComplete,
  isUploading,
}: AvatarCropModalProps) {
  const [zoom, setZoom] = useState<number>(1)
  const [rotation, setRotation] = useState<number>(0)
  const [pan, setPan] = useState<{ x: number; y: number }>({ x: 0, y: 0 })
  const [isDragging, setIsDragging] = useState<boolean>(false)
  const [dragStart, setDragStart] = useState<{ x: number; y: number }>({ x: 0, y: 0 })

  const imageRef = useRef<HTMLImageElement>(null)
  const containerRef = useRef<HTMLDivElement>(null)

  // Reset state when a new image is loaded
  useEffect(() => {
    if (imageSrc) {
      setZoom(1)
      setRotation(0)
      setPan({ x: 0, y: 0 })
    }
  }, [imageSrc])

  if (!isOpen || !imageSrc) return null

  const handleMouseDown = (e: React.MouseEvent | React.TouchEvent) => {
    e.preventDefault()
    setIsDragging(true)
    const clientX = 'touches' in e ? e.touches[0].clientX : e.clientX
    const clientY = 'touches' in e ? e.touches[0].clientY : e.clientY
    setDragStart({ x: clientX - pan.x, y: clientY - pan.y })
  }

  const handleMouseMove = (e: React.MouseEvent | React.TouchEvent) => {
    if (!isDragging) return
    const clientX = 'touches' in e ? e.touches[0].clientX : e.clientX
    const clientY = 'touches' in e ? e.touches[0].clientY : e.clientY
    setPan({
      x: clientX - dragStart.x,
      y: clientY - dragStart.y,
    })
  }

  const handleMouseUp = () => {
    setIsDragging(false)
  }

  const handleRotate = () => {
    setRotation((prev) => (prev + 90) % 360)
  }

  const handleSave = async () => {
    if (!imageRef.current) return

    const img = imageRef.current
    const maskDiameter = 260 // UI Circle cutout is 260px
    const size = 600 // Output 600x600 px high-res profile photo

    const canvas = document.createElement('canvas')
    canvas.width = size
    canvas.height = size

    const ctx = canvas.getContext('2d')
    if (!ctx) return

    ctx.imageSmoothingEnabled = true
    ctx.imageSmoothingQuality = 'high'

    // Fill white background
    ctx.fillStyle = '#ffffff'
    ctx.fillRect(0, 0, size, size)

    // Get rendered screen bounds of the image element
    const rect = img.getBoundingClientRect()
    const displayedWidth = (rect.width > 0 ? rect.width : img.width) / (zoom || 1)
    const displayedHeight = (rect.height > 0 ? rect.height : img.height) / (zoom || 1)

    // Ratio between 260px UI mask cutout and 600px canvas output
    const scale = size / maskDiameter

    ctx.save()
    // Center origin of canvas
    ctx.translate(size / 2, size / 2)
    ctx.rotate((rotation * Math.PI) / 180)

    // Calculate exact canvas draw dimensions taking zoom into account
    const drawWidth = displayedWidth * zoom * scale
    const drawHeight = displayedHeight * zoom * scale
    const drawX = pan.x * scale - drawWidth / 2
    const drawY = pan.y * scale - drawHeight / 2

    ctx.drawImage(img, drawX, drawY, drawWidth, drawHeight)
    ctx.restore()

    canvas.toBlob(
      async (blob) => {
        if (blob) {
          await onCropComplete(blob)
        }
      },
      'image/jpeg',
      0.92
    )
  }

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 select-none">
        {/* Backdrop */}
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="absolute inset-0 bg-black/80 backdrop-blur-md"
          onClick={isUploading ? undefined : onClose}
        />

        {/* Modal Window */}
        <motion.div
          initial={{ scale: 0.9, opacity: 0, y: 20 }}
          animate={{ scale: 1, opacity: 1, y: 0 }}
          exit={{ scale: 0.9, opacity: 0, y: 20 }}
          transition={{ type: 'spring', damping: 25, stiffness: 300 }}
          className="relative w-full max-w-md bg-white text-neutral-900 rounded-3xl shadow-2xl border border-neutral-200/80 overflow-hidden flex flex-col z-10"
        >
          {/* Header */}
          <div className="flex items-center justify-between px-5 py-4 border-b border-neutral-100 bg-white">
            <h3 className="text-base font-bold text-neutral-900 flex items-center gap-2">
              <ImageIcon className="w-4 h-4 text-blue-600" />
              Edit Profile Picture
            </h3>
            <button
              onClick={onClose}
              disabled={isUploading}
              className="p-1.5 rounded-full hover:bg-neutral-100 text-neutral-400 hover:text-neutral-700 transition-colors disabled:opacity-50"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Interactive Crop Viewport */}
          <div
            ref={containerRef}
            className="relative w-full h-[320px] bg-neutral-900 overflow-hidden flex items-center justify-center cursor-grab active:cursor-grabbing touch-none"
            onMouseDown={handleMouseDown}
            onMouseMove={handleMouseMove}
            onMouseUp={handleMouseUp}
            onMouseLeave={handleMouseUp}
            onTouchStart={handleMouseDown}
            onTouchMove={handleMouseMove}
            onTouchEnd={handleMouseUp}
          >
            {/* Image layer */}
            <div
              className="absolute flex items-center justify-center transition-transform duration-75"
              style={{
                transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom}) rotate(${rotation}deg)`,
              }}
            >
              <img
                ref={imageRef}
                src={imageSrc}
                alt="Crop preview"
                className="max-w-[280px] max-h-[280px] object-contain pointer-events-none"
                draggable={false}
              />
            </div>

            {/* Instagram Circular Overlay Mask */}
            <div className="absolute inset-0 pointer-events-none flex items-center justify-center z-20">
              {/* Circular Cutout Window with outer dark shadow */}
              <div className="w-[260px] h-[260px] rounded-full border-2 border-white/90 shadow-[0_0_0_9999px_rgba(0,0,0,0.65)] relative">
                {/* Grid overlay lines */}
                <div className="w-full h-full rounded-full grid grid-cols-3 grid-rows-3 opacity-30 pointer-events-none">
                  <div className="border-r border-b border-white" />
                  <div className="border-r border-b border-white" />
                  <div className="border-b border-white" />
                  <div className="border-r border-b border-white" />
                  <div className="border-r border-b border-white" />
                  <div className="border-b border-white" />
                  <div className="border-r border-white" />
                  <div className="border-r border-white" />
                </div>
              </div>
            </div>

          </div>

          {/* Controls Bar */}
          <div className="p-5 space-y-4 bg-white border-t border-neutral-100">
            {/* Zoom Slider & Actions */}
            <div className="flex items-center gap-3">
              <ZoomOut className="w-4.5 h-4.5 text-neutral-700 shrink-0" />
              <input
                type="range"
                min="0.8"
                max="3.0"
                step="0.05"
                value={zoom}
                onChange={(e) => setZoom(parseFloat(e.target.value))}
                className="w-full h-2 bg-neutral-200 rounded-lg appearance-none cursor-pointer accent-blue-600"
              />
              <ZoomIn className="w-4.5 h-4.5 text-neutral-700 shrink-0" />

              <button
                type="button"
                onClick={handleRotate}
                className="ml-2 px-3 py-2 rounded-xl bg-neutral-100 border border-neutral-300 hover:bg-neutral-200 text-neutral-900 font-bold shadow-sm transition-all shrink-0 flex items-center gap-1.5 text-xs"
                title="Rotate 90°"
              >
                <RotateCw className="w-3.5 h-3.5 text-neutral-700" />
                <span>Rotate</span>
              </button>
            </div>

            {/* Footer Buttons */}
            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={onClose}
                disabled={isUploading}
                className="px-4.5 py-2.5 rounded-xl bg-neutral-100 hover:bg-neutral-200 text-neutral-700 font-semibold text-sm transition-all border border-neutral-200/80 disabled:opacity-50"
              >
                Cancel
              </button>

              <button
                type="button"
                onClick={handleSave}
                disabled={isUploading}
                className="px-5 py-2.5 rounded-xl gradient-primary text-white font-bold text-sm transition-all shadow-md hover:shadow-lg disabled:opacity-50 flex items-center gap-2"
              >
                {isUploading ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Uploading...</span>
                  </>
                ) : (
                  <>
                    <Check className="w-4 h-4" />
                    <span>Save Photo</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  )
}
