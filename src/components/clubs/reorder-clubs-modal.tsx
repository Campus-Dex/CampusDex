'use client'

import { useState, useEffect } from 'react'
import { Modal } from '@/components/ui/modal'
import { updateClubsOrder } from '@/actions/clubs'
import { ArrowUpDown, ChevronUp, ChevronDown, Save, Loader2, GripVertical, Check } from 'lucide-react'
import { toast } from 'sonner'
import { cn, getInitials } from '@/lib/utils'

export function ReorderClubsModal({ 
  clubs, 
  onSaveSuccess 
}: { 
  clubs: any[], 
  onSaveSuccess: () => void 
}) {
  const [isOpen, setIsOpen] = useState(false)
  const [items, setItems] = useState<any[]>([])
  const [saving, setSaving] = useState(false)
  const [draggedIndex, setDraggedIndex] = useState<number | null>(null)
  const [dragOverIndex, setDragOverIndex] = useState<number | null>(null)

  useEffect(() => {
    if (isOpen) {
      // Initialize ordered items with 1-based display order
      setItems(clubs.map((c, index) => ({
        ...c,
        display_order: c.display_order ?? (index + 1)
      })))
    }
  }, [isOpen, clubs])

  const moveItem = (index: number, direction: 'up' | 'down') => {
    if (direction === 'up' && index === 0) return
    if (direction === 'down' && index === items.length - 1) return

    const newItems = [...items]
    const targetIndex = direction === 'up' ? index - 1 : index + 1
    
    // Swap items
    const temp = newItems[index]
    newItems[index] = newItems[targetIndex]
    newItems[targetIndex] = temp

    // Re-assign display_order indices
    newItems.forEach((item, idx) => {
      item.display_order = idx + 1
    })

    setItems(newItems)
  }

  const handlePositionChange = (index: number, newPositionStr: string) => {
    const newPosition = parseInt(newPositionStr, 10)
    if (isNaN(newPosition) || newPosition < 1 || newPosition > items.length) return

    const newItems = [...items]
    const [movedItem] = newItems.splice(index, 1)
    newItems.splice(newPosition - 1, 0, movedItem)

    newItems.forEach((item, idx) => {
      item.display_order = idx + 1
    })

    setItems(newItems)
  }

  const handleDragStart = (e: React.DragEvent, index: number) => {
    setDraggedIndex(index)
    e.dataTransfer.effectAllowed = 'move'
    e.dataTransfer.setData('text/plain', index.toString())
  }

  const handleDragOver = (e: React.DragEvent, index: number) => {
    e.preventDefault()
    e.dataTransfer.dropEffect = 'move'
    if (dragOverIndex !== index) {
      setDragOverIndex(index)
    }
  }

  const handleDrop = (e: React.DragEvent, dropIndex: number) => {
    e.preventDefault()
    if (draggedIndex === null || draggedIndex === dropIndex) return

    const newItems = [...items]
    const [movedItem] = newItems.splice(draggedIndex, 1)
    newItems.splice(dropIndex, 0, movedItem)

    newItems.forEach((item, idx) => {
      item.display_order = idx + 1
    })

    setItems(newItems)
    setDraggedIndex(null)
    setDragOverIndex(null)
  }

  const handleDragEnd = () => {
    setDraggedIndex(null)
    setDragOverIndex(null)
  }

  const handleSave = async () => {
    setSaving(true)
    const payload = items.map((item, idx) => ({
      id: item.id,
      display_order: idx + 1
    }))

    const res = await updateClubsOrder(payload)
    setSaving(false)

    if (res.error) {
      toast.error(res.error)
    } else {
      toast.success('Club positions updated successfully!')
      setIsOpen(false)
      onSaveSuccess()
    }
  }

  return (
    <>
      <button
        onClick={() => setIsOpen(true)}
        className="px-3.5 py-2.5 rounded-xl bg-blue-500/10 hover:bg-blue-500/20 text-blue-600 dark:text-blue-400 border border-blue-500/20 text-xs sm:text-sm font-extrabold transition-all flex items-center gap-1.5 cursor-pointer shadow-sm"
        title="Reorder Club Positions"
      >
        <ArrowUpDown className="w-4 h-4 stroke-[2.5]" />
        <span className="hidden sm:inline">Set Positions</span>
      </button>

      <Modal
        isOpen={isOpen}
        onClose={() => setIsOpen(false)}
        title="Position Clubs & Cells"
        maxWidth="max-w-lg"
      >
        <div className="space-y-4">
          <p className="text-xs text-[hsl(var(--muted-foreground))] font-medium leading-relaxed">
            <span className="font-bold text-blue-600 dark:text-blue-400">Drag & drop rows</span> or use position controls to manually rank clubs. Click <span className="font-bold text-[hsl(var(--foreground))]">Save Positions</span> when finished.
          </p>

          <div className="space-y-2 max-h-[55vh] overflow-y-auto pr-1 scrollbar-none">
            {items.map((club, index) => (
              <div 
                key={club.id}
                draggable
                onDragStart={(e) => handleDragStart(e, index)}
                onDragOver={(e) => handleDragOver(e, index)}
                onDrop={(e) => handleDrop(e, index)}
                onDragEnd={handleDragEnd}
                className={cn(
                  "flex items-center justify-between p-3 rounded-2xl bg-[hsl(var(--muted)/0.25)] border border-[hsl(var(--border)/0.5)] hover:bg-[hsl(var(--muted)/0.4)] transition-all group cursor-grab active:cursor-grabbing select-none",
                  draggedIndex === index && "opacity-40 scale-[0.98] border-blue-500/50 bg-blue-500/5",
                  dragOverIndex === index && draggedIndex !== index && "border-2 border-blue-500 bg-blue-500/10 shadow-md scale-[1.01]"
                )}
              >
                <div className="flex items-center gap-2.5 min-w-0 flex-1">
                  <GripVertical className="w-4.5 h-4.5 text-[hsl(var(--muted-foreground))] group-hover:text-blue-500 shrink-0 cursor-grab active:cursor-grabbing" />

                  <div className="w-6 text-center text-xs font-black text-blue-600 dark:text-blue-400 shrink-0">
                    #{index + 1}
                  </div>

                  <div className="w-10 h-10 rounded-xl overflow-hidden shrink-0 shadow-sm border border-[hsl(var(--border)/0.5)]">
                    {club.logo_url ? (
                      <img src={club.logo_url} alt="" className="w-full h-full object-cover pointer-events-none" />
                    ) : (
                      <div className="w-full h-full bg-blue-500/20 text-blue-500 flex items-center justify-center font-bold text-xs">
                        {getInitials(club.name)}
                      </div>
                    )}
                  </div>

                  <div className="min-w-0 flex-1">
                    <h5 className="font-extrabold text-xs text-[hsl(var(--foreground))] truncate">{club.name}</h5>
                    <span className="text-[10px] text-[hsl(var(--muted-foreground))] font-medium">
                      {club.category || 'General'} · {club.registered_count || club.member_count || 0} members
                    </span>
                  </div>
                </div>

                {/* Controls */}
                <div className="flex items-center gap-1.5 shrink-0 ml-2">
                  <input
                    type="number"
                    min={1}
                    max={items.length}
                    value={index + 1}
                    onChange={(e) => handlePositionChange(index, e.target.value)}
                    className="w-11 text-center py-1 bg-[hsl(var(--background))] border border-[hsl(var(--border)/0.8)] rounded-lg text-xs font-bold text-[hsl(var(--foreground))] focus:outline-none focus:ring-1 focus:ring-blue-500"
                    title="Change Position Rank"
                  />

                  <div className="flex flex-col gap-0.5">
                    <button
                      onClick={() => moveItem(index, 'up')}
                      disabled={index === 0}
                      className="p-1 rounded-md bg-[hsl(var(--background))] hover:bg-blue-500/10 text-[hsl(var(--muted-foreground))] hover:text-blue-500 disabled:opacity-30 disabled:pointer-events-none transition-colors"
                      title="Move Up"
                    >
                      <ChevronUp className="w-3.5 h-3.5" />
                    </button>
                    <button
                      onClick={() => moveItem(index, 'down')}
                      disabled={index === items.length - 1}
                      className="p-1 rounded-md bg-[hsl(var(--background))] hover:bg-blue-500/10 text-[hsl(var(--muted-foreground))] hover:text-blue-500 disabled:opacity-30 disabled:pointer-events-none transition-colors"
                      title="Move Down"
                    >
                      <ChevronDown className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>

          <div className="pt-3 flex justify-end gap-2 border-t border-[hsl(var(--border)/0.4)]">
            <button
              onClick={() => setIsOpen(false)}
              className="px-4 py-2 rounded-xl text-xs font-bold text-[hsl(var(--muted-foreground))] hover:bg-[hsl(var(--muted))] transition-colors cursor-pointer"
            >
              Cancel
            </button>
            <button
              onClick={handleSave}
              disabled={saving}
              className="px-5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-extrabold transition-all shadow-md flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
            >
              {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
              <span>Save Positions</span>
            </button>
          </div>
        </div>
      </Modal>
    </>
  )
}
