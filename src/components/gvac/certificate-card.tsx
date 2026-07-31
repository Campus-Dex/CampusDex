'use client'

import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import type { GvacCertificate } from '@/types/gvac'
import { formatDuration, formatGvacDate } from '@/lib/gvac'
import { Award, Download, Printer, ShieldCheck, X } from 'lucide-react'

export function GvacCertificateCard({
  certificate,
  studentName,
}: {
  certificate: GvacCertificate
  studentName?: string
}) {
  const [open, setOpen] = useState(false)
  const [downloading, setDownloading] = useState(false)
  const [mounted, setMounted] = useState(false)

  useEffect(() => setMounted(true), [])

  const name = certificate.student?.full_name || studentName || 'Student'
  const rollNo = certificate.student?.roll_no ? `Roll No: ${certificate.student.roll_no}` : ''
  const dept = certificate.student?.department ?? ''
  const courseTitle = certificate.course?.title ?? 'GVAC Course'
  const courseCode = certificate.course?.code ?? 'GVAC'
  const dateStr = formatGvacDate(certificate.completion_date)

  const handleDownloadPng = () => {
    setDownloading(true)
    const svgElement = document.getElementById(`cert-svg-${certificate.id}`)
    if (!svgElement) {
      setDownloading(false)
      return
    }

    const svgData = new XMLSerializer().serializeToString(svgElement)
    const canvas = document.createElement('canvas')
    canvas.width = 2000
    canvas.height = 1400
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    const img = new Image()
    const svgBlob = new Blob([svgData], { type: 'image/svg+xml;charset=utf-8' })
    const url = URL.createObjectURL(svgBlob)

    img.onload = () => {
      ctx.drawImage(img, 0, 0, 2000, 1400)
      URL.revokeObjectURL(url)
      const a = document.createElement('a')
      a.download = `Certificate_${courseCode}_${name.replace(/\s+/g, '_')}.png`
      a.href = canvas.toDataURL('image/png')
      a.click()
      setDownloading(false)
    }
    img.src = url
  }

  const handlePrintPdf = () => {
    const svgElement = document.getElementById(`cert-svg-${certificate.id}`)
    if (!svgElement) return
    const svgData = new XMLSerializer().serializeToString(svgElement)

    const printWin = window.open('', '_blank', 'width=1100,height=800')
    if (!printWin) return

    printWin.document.write(`
      <!DOCTYPE html>
      <html>
        <head>
          <title>Certificate — ${courseTitle}</title>
          <style>
            @page { size: A4 landscape; margin: 0; }
            body { margin: 0; display: flex; items-center: center; justify-content: center; background: #fff; }
            svg { width: 100vw; height: 100vh; max-width: 100%; }
          </style>
        </head>
        <body>
          ${svgData}
          <script>
            window.onload = function() {
              window.print();
              setTimeout(function() { window.close(); }, 500);
            }
          </script>
        </body>
      </html>
    `)
    printWin.document.close()
  }

  return (
    <>
      <li className="glass rounded-2xl p-5 card-hover animate-fade-in flex flex-col justify-between">
        <div className="flex items-start gap-3.5">
          <span className="w-11 h-11 rounded-xl bg-gradient-to-br from-amber-400 to-amber-600 text-white flex items-center justify-center shrink-0 shadow-sm">
            <Award className="w-5 h-5" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-sm font-bold leading-snug">{courseTitle}</p>
            <p className="text-xs text-[hsl(var(--muted-foreground))] mt-0.5">
              {courseCode} · {formatDuration(certificate.course?.duration_weeks)}
            </p>
            <div className="flex items-center gap-1.5 mt-2 text-[11px] font-semibold text-emerald-500">
              <ShieldCheck className="w-3.5 h-3.5" />
              Completed {dateStr}
            </div>
          </div>
        </div>

        <div className="mt-4">
          {certificate.certificate_url ? (
            <a
              href={certificate.certificate_url}
              target="_blank"
              rel="noopener noreferrer"
              download
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-blue-500 text-white text-sm font-bold hover:bg-blue-600 transition-colors shadow-sm"
            >
              <Download className="w-4 h-4" />
              Download Certificate
            </a>
          ) : (
            <button
              type="button"
              onClick={() => setOpen(true)}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-blue-500 text-white text-sm font-bold hover:bg-blue-600 transition-colors shadow-sm"
            >
              <Download className="w-4 h-4" />
              Download Certificate
            </button>
          )}
        </div>
      </li>

      {/* Certificate Modal */}
      {mounted && open && createPortal(
        <div className="fixed inset-0 z-[999] flex items-center justify-center p-4 sm:p-6 bg-black/70 backdrop-blur-md animate-fade-in">
          <div className="glass-strong rounded-3xl w-full max-w-4xl max-h-[90vh] overflow-y-auto p-4 sm:p-6 shadow-2xl border border-[hsl(var(--border)/0.6)] space-y-4">
            {/* Header */}
            <div className="flex items-center justify-between pb-3 border-b border-[hsl(var(--border)/0.4)]">
              <div className="flex items-center gap-2">
                <Award className="w-5 h-5 text-amber-500" />
                <h3 className="text-base font-bold">Official GVAC Certificate</h3>
              </div>
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="p-1.5 rounded-full hover:bg-[hsl(var(--muted))] text-[hsl(var(--muted-foreground))]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* SVG Certificate Canvas Container */}
            <div className="w-full aspect-[1000/700] rounded-2xl overflow-hidden shadow-xl border border-slate-300 dark:border-slate-700 bg-white">
              <svg
                id={`cert-svg-${certificate.id}`}
                xmlns="http://www.w3.org/2000/svg"
                viewBox="0 0 1000 700"
                className="w-full h-full"
              >
                {/* Background & Outer Border */}
                <rect width="1000" height="700" fill="#fcfdfd" />
                <rect x="25" y="25" width="950" height="650" fill="#ffffff" stroke="#0f172a" strokeWidth="4" />
                <rect x="35" y="35" width="930" height="630" fill="none" stroke="#cbd5e1" strokeWidth="1.5" />
                <rect
                  x="45"
                  y="45"
                  width="910"
                  height="610"
                  fill="none"
                  stroke="#b45309"
                  strokeWidth="2"
                  strokeDasharray="10,5"
                />

                {/* Corner Ornaments */}
                <circle cx="55" cy="55" r="4" fill="#b45309" />
                <circle cx="945" cy="55" r="4" fill="#b45309" />
                <circle cx="55" cy="645" r="4" fill="#b45309" />
                <circle cx="945" cy="645" r="4" fill="#b45309" />

                {/* Title Section */}
                <text
                  x="500"
                  y="125"
                  fontFamily="Georgia, serif"
                  fontSize="32"
                  fontWeight="bold"
                  fill="#0f172a"
                  textAnchor="middle"
                  letterSpacing="4"
                >
                  CERTIFICATE OF COMPLETION
                </text>
                <text
                  x="500"
                  y="160"
                  fontFamily="system-ui, sans-serif"
                  fontSize="13"
                  fontWeight="600"
                  fill="#64748b"
                  textAnchor="middle"
                  letterSpacing="2"
                >
                  GATEWAY VALUE ADDED COURSES (GVAC)
                </text>
                <line x1="380" y1="185" x2="620" y2="185" stroke="#b45309" strokeWidth="2" />

                {/* Student Award Info */}
                <text
                  x="500"
                  y="240"
                  fontFamily="system-ui, sans-serif"
                  fontSize="15"
                  fill="#475569"
                  textAnchor="middle"
                >
                  This is proudly presented to
                </text>
                <text
                  x="500"
                  y="310"
                  fontFamily="Georgia, serif"
                  fontSize="36"
                  fontWeight="bold"
                  fill="#b45309"
                  textAnchor="middle"
                >
                  {name}
                </text>
                {[rollNo, dept].filter(Boolean).length > 0 && (
                  <text
                    x="500"
                    y="345"
                    fontFamily="system-ui, sans-serif"
                    fontSize="13"
                    fill="#64748b"
                    textAnchor="middle"
                  >
                    {[rollNo, dept].filter(Boolean).join(' · ')}
                  </text>
                )}

                {/* Course Completion Statement */}
                <text
                  x="500"
                  y="390"
                  fontFamily="system-ui, sans-serif"
                  fontSize="14"
                  fill="#475569"
                  textAnchor="middle"
                >
                  for successfully completing all requirements for the course
                </text>
                <text
                  x="500"
                  y="435"
                  fontFamily="Georgia, serif"
                  fontSize="24"
                  fontWeight="bold"
                  fill="#0f172a"
                  textAnchor="middle"
                >
                  {courseTitle} ({courseCode})
                </text>

                {/* Seal Badge Icon */}
                <g transform="translate(0, 10)">
                  <circle cx="500" cy="510" r="18" fill="#fef3c7" stroke="#b45309" strokeWidth="2" />
                  <path
                    d="M493 510 l5 5 l9 -9"
                    fill="none"
                    stroke="#b45309"
                    strokeWidth="2.5"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </g>

                {/* Signatures & Footer */}
                <line x1="180" y1="600" x2="380" y2="600" stroke="#94a3b8" strokeWidth="1.5" />
                <text
                  x="280"
                  y="622"
                  fontFamily="system-ui, sans-serif"
                  fontSize="12"
                  fontWeight="600"
                  fill="#475569"
                  textAnchor="middle"
                >
                  Faculty Coordinator
                </text>

                <text
                  x="500"
                  y="622"
                  fontFamily="system-ui, sans-serif"
                  fontSize="11"
                  fill="#94a3b8"
                  textAnchor="middle"
                >
                  Issued on {dateStr}
                </text>

                <line x1="620" y1="600" x2="820" y2="600" stroke="#94a3b8" strokeWidth="1.5" />
                <text
                  x="720"
                  y="622"
                  fontFamily="system-ui, sans-serif"
                  fontSize="12"
                  fontWeight="600"
                  fill="#475569"
                  textAnchor="middle"
                >
                  GVAC Registrar Office
                </text>

                <text
                  x="500"
                  y="648"
                  fontFamily="monospace"
                  fontSize="9"
                  fill="#cbd5e1"
                  textAnchor="middle"
                >
                  ID: {certificate.id}
                </text>
              </svg>
            </div>

            {/* Modal Actions */}
            <div className="flex flex-row items-center justify-end gap-3 pt-2 flex-nowrap">
              <button
                type="button"
                onClick={handlePrintPdf}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[hsl(var(--card))] border border-[hsl(var(--border))] text-sm font-semibold hover:bg-[hsl(var(--muted))] transition-colors"
              >
                <Printer className="w-4 h-4" />
                Print / Save PDF
              </button>
              <button
                type="button"
                onClick={handleDownloadPng}
                disabled={downloading}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-blue-500 text-white text-sm font-bold hover:bg-blue-600 transition-colors shadow-sm disabled:opacity-50"
              >
                <Download className="w-4 h-4" />
                {downloading ? 'Generating PNG…' : 'Download Image (PNG)'}
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}
    </>
  )
}
