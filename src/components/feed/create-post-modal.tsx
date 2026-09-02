'use client'

import { useState, useRef, useEffect } from 'react'
import { createPortal } from 'react-dom'
import { X, Image as ImageIcon, FileText, Loader2, Send, BarChart3 } from 'lucide-react'
import { toast } from 'sonner'
import { createPost } from '@/actions/posts'
import { searchUsersForMentions } from '@/actions/search'
import { useUpload } from '@/hooks/useUpload'
import type { PostWithAuthor } from '@/types/database'
import { cn, getInitials } from '@/lib/utils'

interface CreatePostModalProps {
  isOpen: boolean
  onClose: () => void
  onPostCreated: (post: PostWithAuthor) => void
}

export function CreatePostModal({ isOpen, onClose, onPostCreated }: CreatePostModalProps) {
  const [content, setContent] = useState('')
  const wordCount = content.trim() ? content.trim().split(/\s+/).filter(Boolean).length : 0
  const category = 'general'
  const [loading, setLoading] = useState(false)
  
  const [file, setFile] = useState<File | null>(null)
  const [previewUrl, setPreviewUrl] = useState<string | null>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)

  // Poll creation states
  const [isPollActive, setIsPollActive] = useState(false)
  const [pollOptions, setPollOptions] = useState(['', ''])

  // Mentions states
  const [mentionsList, setMentionsList] = useState<Array<{ fullName: string, rollNo: string }>>([])
  const [showMentions, setShowMentions] = useState(false)
  const [mentionSearchQuery, setMentionSearchQuery] = useState('')
  const [mentionTriggerIndex, setMentionTriggerIndex] = useState<number | null>(null)
  const [mentionsUsers, setMentionsUsers] = useState<any[]>([])
  const [activeSuggestionIdx, setActiveSuggestionIdx] = useState(0)

  const textareaRef = useRef<HTMLTextAreaElement>(null)
  const overlayRef = useRef<HTMLDivElement>(null)

  // Fetch mentions suggestions
  useEffect(() => {
    if (showMentions) {
      searchUsersForMentions(mentionSearchQuery).then(res => {
        if (res.users) {
          setMentionsUsers(res.users)
          setActiveSuggestionIdx(0)
        }
      })
    } else {
      setMentionsUsers([])
    }
  }, [mentionSearchQuery, showMentions])

  if (!isOpen) return null

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const selected = e.target.files?.[0]
    if (!selected) return

    const isVideo = selected.type.startsWith('video/')
    const isValidType = selected.type.startsWith('image/') || isVideo || selected.type === 'application/pdf'
    if (!isValidType) {
      toast.error('Only images, videos and PDF documents are supported')
      return
    }

    const maxMb = isVideo ? 50 : 10
    if (selected.size > maxMb * 1024 * 1024) {
      toast.error(`File size must be under ${maxMb}MB`)
      return
    }

    setFile(selected)

    if (selected.type.startsWith('image/') || isVideo) {
      const url = URL.createObjectURL(selected)
      setPreviewUrl(url)
    } else {
      setPreviewUrl(null) // For PDF, we just show the filename
    }
  }

  const handleRemoveFile = () => {
    setFile(null)
    setPreviewUrl(null)
    if (fileInputRef.current) fileInputRef.current.value = ''
  }

  const handleTextChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    const val = e.target.value
    setContent(val)
    
    const cursor = e.target.selectionStart
    const lastAt = val.lastIndexOf('@', cursor - 1)
    
    if (lastAt !== -1) {
      const textBetween = val.substring(lastAt + 1, cursor)
      const hasSpace = textBetween.includes(' ') || textBetween.includes('\n')
      const isPrecededByWhitespace = lastAt === 0 || /\s/.test(val[lastAt - 1])
      
      if (!hasSpace && isPrecededByWhitespace) {
        setMentionSearchQuery(textBetween)
        setMentionTriggerIndex(lastAt)
        setShowMentions(true)
        return
      }
    }
    setShowMentions(false)
    setMentionTriggerIndex(null)
  }

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (showMentions && mentionsUsers.length > 0) {
      if (e.key === 'ArrowDown') {
        e.preventDefault()
        setActiveSuggestionIdx(prev => (prev + 1) % mentionsUsers.length)
      } else if (e.key === 'ArrowUp') {
        e.preventDefault()
        setActiveSuggestionIdx(prev => (prev - 1 + mentionsUsers.length) % mentionsUsers.length)
      } else if (e.key === 'Enter') {
        e.preventDefault()
        selectUser(mentionsUsers[activeSuggestionIdx])
      } else if (e.key === 'Escape') {
        e.preventDefault()
        setShowMentions(false)
        setMentionTriggerIndex(null)
      }
    }
  }

  const handleScroll = (e: React.UIEvent<HTMLTextAreaElement>) => {
    if (overlayRef.current) {
      overlayRef.current.scrollTop = e.currentTarget.scrollTop
    }
  }

  const selectUser = (user: any) => {
    if (mentionTriggerIndex === null) return
    
    const beforeTrigger = content.substring(0, mentionTriggerIndex)
    const afterCursor = content.substring(textareaRef.current?.selectionStart || content.length)
    
    const newContent = `${beforeTrigger}@${user.full_name} ${afterCursor}`
    setContent(newContent)
    
    setMentionsList(prev => {
      if (prev.some(m => m.rollNo === user.roll_no)) return prev
      return [...prev, { fullName: user.full_name, rollNo: user.roll_no }]
    })
    
    setShowMentions(false)
    setMentionTriggerIndex(null)
    
    setTimeout(() => {
      if (textareaRef.current) {
        textareaRef.current.focus()
        const cursorPosition = mentionTriggerIndex + user.full_name.length + 2
        textareaRef.current.setSelectionRange(cursorPosition, cursorPosition)
      }
    }, 0)
  }

  const renderOverlayContent = (txt: string) => {
    if (!txt) return null
    let escaped = txt
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')

    const sortedMentions = [...mentionsList].sort((a, b) => b.fullName.length - a.fullName.length)
    for (const mention of sortedMentions) {
      const tag = `@${mention.fullName}`
      const escapedTag = tag.replace(/[-\/\\^$*+?.()|[\]{}]/g, '\\$&')
      const regex = new RegExp(escapedTag, 'g')
      escaped = escaped.replace(regex, `<strong class="font-bold text-blue-500 dark:text-blue-400">@${mention.fullName}</strong>`)
    }

    return <div dangerouslySetInnerHTML={{ __html: escaped }} />
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!content.trim() && !file) {
      toast.error('Please add some content or an attachment')
      return
    }
    if (loading) return

    setLoading(true)

    try {
      let mediaUrls: string[] = []

      // 1. Upload File if exists via ImageKit
      if (file) {
        const authRes = await fetch('/api/imagekit-auth')
        if (!authRes.ok) {
          toast.error('Failed to authenticate upload')
          setLoading(false)
          return
        }
        const authParams = await authRes.json()
        console.log('Client authParams:', authParams)

        const uploadFormData = new FormData()
        uploadFormData.append('file', file)
        uploadFormData.append('fileName', file.name)
        uploadFormData.append('folder', '/CampusDex/posts')
        uploadFormData.append('publicKey', authParams.publicKey)
        uploadFormData.append('signature', authParams.signature)
        uploadFormData.append('expire', String(authParams.expire))
        uploadFormData.append('token', authParams.token)
        uploadFormData.append('useUniqueFileName', 'true')

        const uploadRes = await fetch('https://upload.imagekit.io/api/v1/files/upload', {
          method: 'POST',
          body: uploadFormData,
        })

        if (!uploadRes.ok) {
          let errorMsg = 'Failed to upload file'
          try {
            const errorData = await uploadRes.json()
            console.error('ImageKit upload error response:', errorData)
            errorMsg = errorData.message || errorMsg
          } catch (e) {
            console.error('ImageKit upload failed with status:', uploadRes.status)
          }
          toast.error(errorMsg)
          setLoading(false)
          return
        }

        const uploadData = await uploadRes.json()
        mediaUrls.push(uploadData.url)
      }

      // 2. Compile content and replace @names with internal mentions markdown
      let submittedContent = content
      const sortedMentions = [...mentionsList].sort((a, b) => b.fullName.length - a.fullName.length)
      for (const mention of sortedMentions) {
        const tag = `@${mention.fullName}`
        submittedContent = submittedContent.replaceAll(tag, `@[${mention.fullName}](mention:${mention.rollNo})`)
      }

      const formData = new FormData()
      formData.set('content', submittedContent)
      formData.set('category', category)
      formData.set('mediaUrls', JSON.stringify(mediaUrls))

      if (isPollActive) {
        const nonEmptyOptions = pollOptions.filter(o => o.trim() !== '')
        if (nonEmptyOptions.length < 2) {
          toast.error('Polls must have at least 2 options')
          setLoading(false)
          return
        }
        formData.set('pollOptions', JSON.stringify(nonEmptyOptions))
      }

      const result = await createPost(formData) as any

      if (result.error) {
        toast.error(result.error)
      } else if (result.data) {
        onPostCreated(result.data as PostWithAuthor)
        toast.success('Post created! +10 XP 🎉')
        onClose()
        // Reset state
        setContent('')
        setMentionsList([])
        setIsPollActive(false)
        setPollOptions(['', ''])
        handleRemoveFile()
      }
    } catch (err: any) {
      console.error(err)
      toast.error('An unexpected error occurred')
    } finally {
      setLoading(false)
    }
  }

  return createPortal(
    <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 sm:p-6 animate-fade-in">
      <div className="absolute inset-0 bg-black/40 backdrop-blur-sm" onClick={onClose} />
      
      <div className="relative w-full max-w-lg bg-[hsl(var(--card))] rounded-2xl shadow-2xl flex flex-col overflow-hidden animate-scale-in border border-[hsl(var(--border)/0.5)]">
        <div className="flex items-center justify-between p-4 border-b border-[hsl(var(--border)/0.5)]">
          <h2 className="text-xl font-bold text-[hsl(var(--foreground))]">Create Post</h2>
          <button 
            onClick={onClose}
            className="p-2 text-[hsl(var(--muted-foreground))] hover:text-[hsl(var(--foreground))] hover:bg-[hsl(var(--muted))] rounded-full transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex flex-col flex-1 max-h-[80vh]">
          <div className="p-4 overflow-y-auto space-y-4">

            <div className="relative">
              <div className="relative w-full rounded-xl bg-[hsl(var(--muted))] border border-transparent focus-within:ring-2 focus-within:ring-[hsl(var(--ring)/0.5)] transition-all overflow-hidden h-36">
                <div
                  ref={overlayRef}
                  className="absolute inset-0 p-4 w-full h-full pointer-events-none whitespace-pre-wrap break-words text-[hsl(var(--foreground))] overflow-y-auto select-none text-left font-sans text-base leading-relaxed tracking-normal"
                >
                  {renderOverlayContent(content)}
                </div>

                <textarea
                  ref={textareaRef}
                  value={content}
                  onChange={handleTextChange}
                  onKeyDown={handleKeyDown}
                  onScroll={handleScroll}
                  placeholder="What's happening on campus?"
                  className="absolute inset-0 p-4 w-full h-full bg-transparent text-transparent placeholder:text-[hsl(var(--muted-foreground)/0.5)] focus:outline-none resize-none caret-[hsl(var(--foreground))] font-sans text-base leading-relaxed tracking-normal"
                />
              </div>

              {showMentions && mentionsUsers.length > 0 && (
                <div className="mt-2 bg-[hsl(var(--card))] border border-[hsl(var(--border)/0.5)] rounded-xl p-1.5 shadow-sm animate-fade-in">
                  <div className="text-[10px] font-extrabold uppercase tracking-wider text-[hsl(var(--muted-foreground))] px-2.5 py-1">
                    Suggestions
                  </div>
                  <div className="max-h-36 overflow-y-auto space-y-0.5">
                    {mentionsUsers.map((u, idx) => (
                      <button
                        key={u.id}
                        type="button"
                        onClick={() => selectUser(u)}
                        className={cn(
                          "w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-lg text-left transition-colors text-xs",
                          idx === activeSuggestionIdx ? "bg-[hsl(var(--primary)/0.1)] text-[hsl(var(--primary))]" : "hover:bg-[hsl(var(--muted))] text-[hsl(var(--foreground))]"
                        )}
                      >
                        <div className="w-6 h-6 rounded-full gradient-primary flex items-center justify-center text-white text-[10px] font-bold shrink-0">
                          {u.avatar_url ? (
                            <img src={u.avatar_url} alt="" className="w-full h-full rounded-full object-cover" />
                          ) : (
                            getInitials(u.full_name)
                          )}
                        </div>
                        <div className="flex-1 min-w-0">
                          <p className="font-bold truncate leading-none">{u.full_name}</p>
                          <p className="text-[10px] text-[hsl(var(--muted-foreground))] truncate mt-0.5">@{u.username || u.roll_no}</p>
                        </div>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Poll Creation Section */}
            {isPollActive && (
              <div className="p-4 rounded-xl border border-[hsl(var(--border)/0.5)] bg-[hsl(var(--muted)/0.3)] space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold uppercase tracking-wider text-[hsl(var(--muted-foreground))]">Poll Options</span>
                  <button
                    type="button"
                    onClick={() => {
                      setIsPollActive(false)
                      setPollOptions(['', ''])
                    }}
                    className="text-xs text-red-500 hover:text-red-600 transition-colors"
                  >
                    Remove Poll
                  </button>
                </div>
                
                <div className="space-y-2">
                  {pollOptions.map((opt, idx) => (
                    <div key={idx} className="flex items-center gap-2">
                      <input
                        type="text"
                        value={opt}
                        onChange={(e) => {
                          const newOpts = [...pollOptions]
                          newOpts[idx] = e.target.value
                          setPollOptions(newOpts)
                        }}
                        placeholder={`Option ${idx + 1}`}
                        maxLength={50}
                        className="flex-1 px-3 py-2 rounded-lg bg-[hsl(var(--background))] border border-[hsl(var(--border)/0.5)] text-sm text-[hsl(var(--foreground))] focus:outline-none focus:ring-1 focus:ring-[hsl(var(--primary))] transition-all"
                      />
                      {pollOptions.length > 2 && (
                        <button
                          type="button"
                          onClick={() => {
                            const newOpts = pollOptions.filter((_, i) => i !== idx)
                            setPollOptions(newOpts)
                          }}
                          className="p-2 text-red-500 hover:bg-red-500/10 rounded-lg transition-colors"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  ))}
                </div>

                {pollOptions.length < 5 && (
                  <button
                    type="button"
                    onClick={() => setPollOptions([...pollOptions, ''])}
                    className="text-xs text-[hsl(var(--primary))] hover:underline font-medium transition-all"
                  >
                    + Add option
                  </button>
                )}
              </div>
            )}

            {/* Preview Section */}
            {file && (
              <div className="relative inline-block border border-[hsl(var(--border)/0.5)] rounded-xl overflow-hidden bg-[hsl(var(--muted))]">
                <button
                  type="button"
                  onClick={handleRemoveFile}
                  className="absolute top-2 right-2 p-1.5 bg-black/60 text-white rounded-full hover:bg-black/80 backdrop-blur-md transition-colors z-10"
                >
                  <X className="w-4 h-4" />
                </button>
                
                {previewUrl && file.type.startsWith('video/') ? (
                  <video src={previewUrl} controls playsInline className="max-h-64 rounded-xl" />
                ) : previewUrl ? (
                  <img src={previewUrl} alt="Preview" className="max-h-64 object-contain rounded-xl" />
                ) : (
                  <div className="flex items-center gap-3 p-4 px-6 text-[hsl(var(--muted-foreground))]">
                    <FileText className="w-8 h-8 text-rose-500" />
                    <div>
                      <p className="text-sm font-medium text-[hsl(var(--foreground))]">{file.name}</p>
                      <p className="text-xs text-[hsl(var(--muted-foreground))]">{(file.size / 1024 / 1024).toFixed(2)} MB PDF</p>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>

          <div className="p-4 border-t border-[hsl(var(--border)/0.5)] bg-[hsl(var(--muted)/0.3)] flex items-center justify-between">
            <div className="flex items-center gap-2">
              <input 
                type="file" 
                ref={fileInputRef} 
                onChange={handleFileChange} 
                accept="image/*,video/*,application/pdf" 
                className="hidden" 
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="p-2.5 rounded-full text-[hsl(var(--muted-foreground))] hover:text-[hsl(var(--primary))] hover:bg-[hsl(var(--primary)/0.1)] transition-all tooltip-trigger"
                title="Attach Image, Video or PDF"
              >
                <ImageIcon className="w-5 h-5" />
              </button>

              <button
                type="button"
                onClick={() => {
                  setIsPollActive(!isPollActive)
                }}
                className={cn(
                  "p-2.5 rounded-full transition-all tooltip-trigger",
                  isPollActive 
                    ? "text-[hsl(var(--primary))] bg-[hsl(var(--primary)/0.1)]" 
                    : "text-[hsl(var(--muted-foreground))] hover:text-[hsl(var(--primary))] hover:bg-[hsl(var(--primary)/0.1)]"
                )}
                title="Create Poll"
              >
                <BarChart3 className="w-5 h-5" />
              </button>
            </div>

            <div className="flex items-center gap-4">
              <span className={cn(
                "text-xs font-semibold transition-all",
                wordCount > 1000 ? "text-red-500 font-bold animate-pulse" : "text-[hsl(var(--muted-foreground)/0.7)]"
              )}>
                {wordCount} / 1000 words
              </span>

              <button
                type="submit"
                disabled={(!content.trim() && !file && !isPollActive) || loading || wordCount > 1000}
                className="px-6 py-2.5 rounded-full gradient-primary text-white text-sm font-bold hover:shadow-lg hover:shadow-[hsl(var(--primary)/0.3)] transition-all disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2"
              >
                {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
                Post
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>,
    document.body
  )
}
