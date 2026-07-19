'use client'

import { useState, useEffect } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import {
  Award, Upload, ExternalLink, CheckCircle2, Clock, XCircle,
  Search, Filter, Sparkles, Loader2, X, FileText, Plus
} from 'lucide-react'
import { getMyCertificates, getUserCertificates, uploadCertificate, deleteCertificate } from '@/actions/certificate-repo'
import { extractAndSaveSkills } from '@/actions/ai'
import { CERTIFICATE_PLATFORMS } from '@/lib/constants'
import { Modal } from '@/components/ui/modal'
import { cn } from '@/lib/utils'

export function CertificatesTab({ userId, isOwnProfile }: { userId: string; isOwnProfile: boolean }) {
  const [certificates, setCertificates] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const [showUploadModal, setShowUploadModal] = useState(false)
  const [searchQuery, setSearchQuery] = useState('')
  const [filterPlatform, setFilterPlatform] = useState<string>('all')
  const [extractingSkills, setExtractingSkills] = useState<string | null>(null)

  useEffect(() => { loadCerts() }, [])

  async function loadCerts() {
    try {
      const data = isOwnProfile ? await getMyCertificates() : await getUserCertificates(userId)
      setCertificates(data)
    } catch (e) {
      console.error('Failed to load certificates:', e)
    } finally {
      setLoading(false)
    }
  }

  async function handleExtractSkills(certId: string) {
    setExtractingSkills(certId)
    try {
      const skills = await extractAndSaveSkills(certId)
      // Refresh certificates
      await loadCerts()
    } catch (e) {
      console.error('Failed to extract skills:', e)
    } finally {
      setExtractingSkills(null)
    }
  }

  async function handleDelete(certId: string) {
    if (!confirm('Delete this certificate?')) return
    try {
      await deleteCertificate(certId)
      setCertificates(prev => prev.filter(c => c.id !== certId))
    } catch (e) {
      console.error('Failed to delete:', e)
    }
  }

  const filteredCerts = certificates.filter(c => {
    const matchesSearch = c.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
      c.issuer.toLowerCase().includes(searchQuery.toLowerCase())
    const matchesPlatform = filterPlatform === 'all' || c.platform === filterPlatform
    return matchesSearch && matchesPlatform
  })

  return (
    <div className="space-y-6 animate-fade-in">

      {isOwnProfile && (
        <div className="flex items-center gap-3 mb-6 w-full">
          <div className="relative flex-1">
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-[hsl(var(--muted-foreground))]" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search certificates..."
              className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-[hsl(var(--border))] bg-[hsl(var(--background))] text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/50"
            />
          </div>
          
          <button
            onClick={() => setShowUploadModal(true)}
            className="flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-gradient-to-r from-blue-600 to-blue-500 text-white text-sm font-bold hover:opacity-90 transition-opacity shrink-0 shadow-md hover:shadow-lg active:scale-95"
          >
            <Plus className="w-4 h-4" />
            Upload
          </button>
        </div>
      )}

      {/* Certificates Grid */}
      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="h-48 rounded-2xl bg-[hsl(var(--muted))] animate-pulse" />
          ))}
        </div>
      ) : filteredCerts.length === 0 ? (
        <div className="text-center py-16 bg-[hsl(var(--card))] rounded-3xl border border-[hsl(var(--border))] border-dashed">
          <Award className="w-12 h-12 text-[hsl(var(--muted-foreground))] mx-auto mb-4" />
          <h3 className="font-semibold text-[hsl(var(--foreground))] mb-2">No certificates yet</h3>
          <p className="text-sm text-[hsl(var(--muted-foreground))] mb-4 max-w-md mx-auto">
            {isOwnProfile ? "Upload your certifications from platforms like Google, AWS, Coursera, and more to boost your profile visibility." : "This user hasn't added any certificates yet."}
          </p>
          {isOwnProfile && (
            <button
              onClick={() => setShowUploadModal(true)}
              className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-blue-600 to-blue-500 text-white text-sm font-medium shadow-md hover:shadow-lg active:scale-95 transition-all"
            >
              Upload Your First Certificate
            </button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filteredCerts.map((cert, i) => {
            const platform = CERTIFICATE_PLATFORMS.find(p => p.value === cert.platform)
            return (
              <motion.div
                key={cert.id}
                initial={{ y: 20, opacity: 0 }}
                animate={{ y: 0, opacity: 1 }}
                transition={{ delay: i * 0.03 }}
                className="group p-5 rounded-2xl border border-[hsl(var(--border))] bg-[hsl(var(--card))] hover:shadow-md transition-shadow relative overflow-hidden flex flex-col justify-between"
              >
                {/* Decorative background element */}
                <div className="absolute top-0 right-0 p-10 bg-gradient-to-bl from-blue-500/5 to-transparent rounded-bl-full pointer-events-none" />
                
                <div>
                  <div className="flex items-start justify-between gap-4 mb-3 relative z-10">
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2 mb-2">
                        <span className="text-xl">{platform?.icon || '📄'}</span>
                      </div>
                      <h3 className="font-semibold text-sm text-[hsl(var(--foreground))] mb-1 line-clamp-2 leading-snug">
                        {cert.title}
                      </h3>
                      <p className="text-xs text-[hsl(var(--muted-foreground))] mb-3">
                        {cert.issuer} • {platform?.label || 'Other'}
                      </p>
                    </div>

                    {cert.certificate_file_url && (
                      <a
                        href={cert.certificate_file_url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="w-16 h-16 rounded-xl overflow-hidden border border-[hsl(var(--border))] hover:border-blue-500/50 hover:shadow-sm transition-all shrink-0 bg-[hsl(var(--muted))] flex items-center justify-center group/preview"
                      >
                        {cert.certificate_file_url.toLowerCase().endsWith('.pdf') ? (
                          <div className="flex flex-col items-center justify-center text-blue-500">
                            <FileText className="w-6 h-6 group-hover/preview:scale-110 transition-transform" />
                            <span className="text-[8px] font-black uppercase mt-0.5">PDF</span>
                          </div>
                        ) : (
                          <img
                            src={cert.certificate_file_url}
                            alt="Certificate Preview"
                            className="w-full h-full object-cover group-hover/preview:scale-105 transition-transform"
                          />
                        )}
                      </a>
                    )}
                  </div>

                  {cert.certificate_skills && cert.certificate_skills.length > 0 && (
                    <div className="flex flex-wrap gap-1 mb-4 relative z-10">
                      {cert.certificate_skills.map((s: any) => (
                        <span key={s.skill_name} className="px-2 py-0.5 rounded-md bg-[hsl(var(--muted))] text-[10px] font-medium text-[hsl(var(--muted-foreground))]">
                          {s.skill_name} {s.proficiency_level ? `(${s.proficiency_level})` : ''}
                        </span>
                      ))}
                    </div>
                  )}
                </div>

                <div className="flex items-center gap-2 pt-3 border-t border-[hsl(var(--border)/0.5)] relative z-10 mt-auto">
                  {cert.credential_url && (
                    <a
                      href={cert.credential_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="p-1.5 rounded-lg hover:bg-[hsl(var(--muted))] text-[hsl(var(--muted-foreground))] hover:text-[hsl(var(--foreground))] transition-colors"
                      title="Credential URL"
                    >
                      <ExternalLink className="w-4 h-4" />
                    </a>
                  )}
                  {cert.certificate_file_url && (
                    <a
                      href={cert.certificate_file_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="p-1.5 rounded-lg hover:bg-[hsl(var(--muted))] text-[hsl(var(--muted-foreground))] hover:text-[hsl(var(--foreground))] transition-colors"
                      title="View Certificate File"
                    >
                      <FileText className="w-4 h-4" />
                    </a>
                  )}
                  {isOwnProfile && cert.verification_status === 'verified' && (!cert.certificate_skills || cert.certificate_skills.length === 0) && (
                    <button
                      onClick={() => handleExtractSkills(cert.id)}
                      disabled={extractingSkills === cert.id}
                      className="flex items-center gap-1 px-3 py-1.5 rounded-xl bg-blue-500/10 hover:bg-blue-500/20 text-blue-600 dark:text-blue-400 text-xs font-semibold transition-all disabled:opacity-50"
                    >
                      <Sparkles className="w-3 h-3" />
                      {extractingSkills === cert.id ? 'Extracting...' : 'Extract Skills'}
                    </button>
                  )}
                  {isOwnProfile && (
                    <button
                      onClick={() => handleDelete(cert.id)}
                      className="ml-auto p-1.5 rounded-lg opacity-0 group-hover:opacity-100 hover:bg-red-500/10 text-[hsl(var(--muted-foreground))] hover:text-red-500 transition-all"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </motion.div>
            )
          })}
        </div>
      )}

      {/* Upload Modal */}
      <UploadCertificateModal
        isOpen={showUploadModal}
        onClose={() => setShowUploadModal(false)}
        onUploaded={loadCerts}
      />
    </div>
  )
}

function UploadCertificateModal({ isOpen, onClose, onUploaded }: {
  isOpen: boolean; onClose: () => void; onUploaded: () => void
}) {
  const [formData, setFormData] = useState({
    title: '',
    credential_url: '',
  })
  const [submitting, setSubmitting] = useState(false)
  const [fileBase64, setFileBase64] = useState<string | null>(null)
  const [fileName, setFileName] = useState<string>('')
  const [fileType, setFileType] = useState<string>('')
  const [previewUrl, setPreviewUrl] = useState<string | null>(null)

  function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    if (!file) return

    setFileName(file.name)
    setFileType(file.type)

    // Create preview only for images
    if (file.type.startsWith('image/')) {
      const url = URL.createObjectURL(file)
      setPreviewUrl(url)
    } else {
      setPreviewUrl(null)
    }

    // Convert to base64
    const reader = new FileReader()
    reader.onloadend = () => {
      const base64String = reader.result as string
      // Remove data:image/jpeg;base64, or data:application/pdf;base64, part
      const base64Data = base64String.split(',')[1]
      setFileBase64(base64Data)
    }
    reader.readAsDataURL(file)
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!formData.title) return

    setSubmitting(true)
    try {
      const extension = fileType === 'application/pdf' ? 'pdf' : 'jpg'
      const customFileName = `${Date.now()}.${extension}`
      await uploadCertificate({
        title: formData.title,
        issuer: 'External',
        platform: 'other',
        credential_url: formData.credential_url || undefined,
      }, fileBase64 || undefined, customFileName)
      onUploaded()
      onClose()
      setFormData({ title: '', credential_url: '' })
      setFileBase64(null)
      setFileName('')
      setFileType('')
      setPreviewUrl(null)
    } catch (e) {
      console.error('Failed to upload:', e)
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <Modal isOpen={isOpen} onClose={onClose} title="Upload Certificate">
      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label className="block text-sm font-medium text-[hsl(var(--foreground))] mb-1.5">Certificate PDF or Image</label>
          <div className="flex items-center gap-4">
            <label className="flex-1 border-2 border-dashed border-[hsl(var(--border))] rounded-xl p-4 flex flex-col items-center justify-center cursor-pointer hover:bg-[hsl(var(--muted)/0.5)] transition-colors">
              <Upload className="w-6 h-6 text-[hsl(var(--muted-foreground))] mb-2" />
              <span className="text-xs text-[hsl(var(--muted-foreground))] font-medium">
                {fileName ? fileName : 'Click to upload file'}
              </span>
              <span className="text-[10px] text-[hsl(var(--muted-foreground))] mt-1">PDF, PNG, JPG, or WEBP up to 5MB</span>
              <input type="file" accept="image/jpeg,image/png,image/webp,application/pdf" className="hidden" onChange={handleFileChange} />
            </label>
            {previewUrl ? (
              <div className="w-24 h-24 rounded-xl overflow-hidden border border-[hsl(var(--border))] shrink-0">
                <img src={previewUrl} alt="Preview" className="w-full h-full object-cover" />
              </div>
            ) : fileType === 'application/pdf' ? (
              <div className="w-24 h-24 rounded-xl bg-blue-500/10 text-blue-500 flex flex-col items-center justify-center shrink-0 border border-blue-500/20">
                <FileText className="w-8 h-8" />
                <span className="text-[9px] font-black uppercase mt-1">PDF</span>
              </div>
            ) : null}
          </div>
        </div>
        <div>
          <label className="block text-sm font-medium text-[hsl(var(--foreground))] mb-1.5">Certificate Title *</label>
          <input
            type="text" required value={formData.title}
            onChange={(e) => setFormData({ ...formData, title: e.target.value })}
            placeholder="e.g., Google Data Analytics Professional Certificate"
            className="w-full px-4 py-2.5 rounded-xl border border-[hsl(var(--border))] bg-[hsl(var(--background))] text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/50"
          />
        </div>
        <div>
          <label className="block text-sm font-medium text-[hsl(var(--foreground))] mb-1.5">Credential URL</label>
          <input
            type="url" value={formData.credential_url}
            onChange={(e) => setFormData({ ...formData, credential_url: e.target.value })}
            placeholder="https://www.coursera.org/verify/..."
            className="w-full px-4 py-2.5 rounded-xl border border-[hsl(var(--border))] bg-[hsl(var(--background))] text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/50"
          />
        </div>
        <div className="flex justify-end gap-3 pt-2 border-t border-[hsl(var(--border))] mt-4">
          <button type="button" onClick={onClose} className="px-4 py-2 rounded-xl text-sm font-medium text-[hsl(var(--muted-foreground))] hover:bg-[hsl(var(--muted))] transition-colors">
            Cancel
          </button>
          <button
            type="submit" disabled={submitting}
            className="px-5 py-2 rounded-xl bg-gradient-to-r from-blue-600 to-blue-500 text-white text-sm font-medium shadow-md hover:shadow-lg transition-all active:scale-95 disabled:opacity-50"
          >
            {submitting ? <Loader2 className="w-4 h-4 animate-spin inline-block mr-2" /> : null}
            {submitting ? 'Uploading...' : 'Upload Certificate'}
          </button>
        </div>
      </form>
    </Modal>
  )
}
