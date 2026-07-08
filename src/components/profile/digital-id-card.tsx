import { useState } from 'react'
import { QRCodeSVG } from 'qrcode.react'
import type { Profile } from '@/types/database'
import { getInitials } from '@/lib/utils'
import { RefreshCw } from 'lucide-react'

interface DigitalIDCardProps {
  profile: Profile
}

function getShortCollege(college?: string) {
  if (!college) return 'GE'
  const upper = college.toUpperCase()
  if (upper.includes('ENGINEERING') || upper.includes('GIET')) return 'GIET'
  if (upper.includes('HOTEL') || upper.includes('GIHM')) return 'GIHM'
  if (upper.includes('PHARMACY') || upper.includes('GIP') || upper.includes('GCP')) return 'GCP'
  if (upper.includes('ARCHITECTURE') || upper.includes('GCAD') || upper.includes('GSA')) return 'GCAD'
  if (upper.includes('EDUCATION') || upper.includes('CAMPUS')) return 'GE'
  
  // General acronym extractor
  const acronym = college
    .split(/[\s,&]+/)
    .map(word => word[0])
    .filter(char => char && /[a-zA-Z]/.test(char))
    .join('')
    .toUpperCase()
  return acronym.length <= 5 ? acronym : acronym.substring(0, 4)
}

export function DigitalIDCard({ profile }: DigitalIDCardProps) {
  const [isFlipped, setIsFlipped] = useState(false)

  const qrData = JSON.stringify({
    type: 'CAMPUS_ID',
    id: profile.id,
    roll_no: profile.roll_no,
    name: profile.full_name,
    role: profile.role,
    college: getShortCollege(profile.college)
  })

  const isStudent = profile.role === 'student' || (!profile.role && !profile.designation)
  const isFaculty = profile.role === 'faculty'
  const isSystemAdmin = profile.role === 'admin' || profile.role === 'superadmin'

  const roleLabel = isSystemAdmin 
    ? 'ADMINISTRATOR' 
    : isFaculty 
      ? 'FACULTY MEMBER' 
      : 'STUDENT'

  return (
    <div className="flex flex-col items-center p-2 sm:p-4">
      {/* The ID Card Container with 3D Flip */}
      <div 
        className="relative w-full max-w-[320px] h-[500px] cursor-pointer select-none group"
        onClick={() => setIsFlipped(!isFlipped)}
        style={{ perspective: '1000px' }}
      >
        <div 
          className="relative w-full h-full"
          style={{ 
            transformStyle: 'preserve-3d', 
            transform: isFlipped ? 'rotateY(180deg)' : 'rotateY(0deg)',
            transition: 'transform 0.8s cubic-bezier(0.4, 0, 0.2, 1)'
          }}
        >
          {/* FRONT SIDE */}
          <div 
            className="absolute inset-0 w-full h-full rounded-[2rem] overflow-hidden shadow-2xl border border-neutral-200/70 bg-[#fcfcfc] flex flex-col justify-between"
            style={{ backfaceVisibility: 'hidden' }}
          >
            {/* Black Header (Diagonal Cut) */}
            <div 
              className="bg-[#0c0c0c] w-full h-[160px] pt-6 flex flex-col items-center relative"
              style={{ clipPath: 'polygon(0 0, 100% 0, 100% 75%, 0 100%)' }}
            >
              <span className="text-[#FF5500] font-black text-[2rem] tracking-wider leading-none">GATEWAY</span>
              <span className="text-white font-extrabold text-sm tracking-[0.25em] mt-1 leading-none">EDUCATION</span>
              <span className="text-neutral-400 text-[9px] font-bold tracking-widest mt-2 uppercase">Delhi-NCR, Sonipat</span>
            </div>

            {/* Profile Photo (overlapping header/body) */}
            <div className="absolute top-[105px] left-1/2 -translate-x-1/2 w-[110px] h-[135px] bg-white border border-neutral-300 p-1.5 shadow-md z-10">
              <div className="relative w-full h-full bg-neutral-100 overflow-hidden">
                {profile.avatar_url ? (
                  <img 
                    src={profile.avatar_url} 
                    alt={profile.full_name} 
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <div className="w-full h-full flex items-center justify-center bg-gradient-to-br from-neutral-200 to-neutral-300 text-neutral-600 font-bold text-2xl">
                    {getInitials(profile.full_name)}
                  </div>
                )}
              </div>
            </div>

            {/* Card Body Details */}
            <div className="flex flex-col items-center px-6 pt-[90px] pb-4 flex-grow justify-center">
              {/* Role Label */}
              <span className="text-[#FF5500] font-extrabold text-[10px] tracking-[0.2em] uppercase mb-1">
                {roleLabel}
              </span>

              {/* Member Name */}
              <h2 className="text-lg font-black text-neutral-850 tracking-wide uppercase text-center mb-3.5 min-h-[24px] leading-tight px-1">
                {profile.full_name}
              </h2>

              {/* Information Fields */}
              <div className="w-full space-y-2 text-xs text-neutral-700">
                {isStudent ? (
                  <>
                    <div className="flex justify-between items-center border-b border-neutral-200/60 pb-1">
                      <span className="text-neutral-400 font-medium">Roll No</span>
                      <span className="font-bold text-neutral-900 tracking-wide">{profile.roll_no || 'N/A'}</span>
                    </div>
                    <div className="flex justify-between items-center border-b border-neutral-200/60 pb-1">
                      <span className="text-neutral-400 font-medium">Course</span>
                      <span className="font-bold text-neutral-900 truncate max-w-[140px]" title={profile.course}>
                        {profile.course || 'N/A'}
                      </span>
                    </div>
                    <div className="flex justify-between items-center border-b border-neutral-200/60 pb-1">
                      <span className="text-neutral-400 font-medium">Batch</span>
                      <span className="font-bold text-neutral-900">{profile.batch || 'N/A'}</span>
                    </div>
                  </>
                ) : (
                  <>
                    <div className="flex justify-between items-center border-b border-neutral-200/60 pb-1">
                      <span className="text-neutral-400 font-medium">Department</span>
                      <span className="font-bold text-neutral-900 truncate max-w-[140px]" title={profile.department}>
                        {profile.department || 'N/A'}
                      </span>
                    </div>
                    {profile.designation && (
                      <div className="flex justify-between items-center border-b border-neutral-200/60 pb-1">
                        <span className="text-neutral-400 font-medium">Designation</span>
                        <span className="font-bold text-neutral-900 truncate max-w-[140px]" title={profile.designation}>
                          {profile.designation}
                        </span>
                      </div>
                    )}
                  </>
                )}
                <div className="flex justify-between items-center border-b border-neutral-200/60 pb-1">
                  <span className="text-neutral-400 font-medium">College</span>
                  <span className="font-bold text-[#FF5500] uppercase font-extrabold">{getShortCollege(profile.college)}</span>
                </div>
                <div className="flex justify-between items-center border-b border-neutral-200/60 pb-1">
                  <span className="text-neutral-400 font-medium">Phone No</span>
                  <span className="font-bold text-neutral-900">{profile.phone || 'N/A'}</span>
                </div>
              </div>
            </div>

            {/* Orange Footer (Angled shape) */}
            <div 
              className="bg-[#FF5500] w-full h-[45px] relative"
              style={{ clipPath: 'polygon(0 0, 55% 0, 65% 60%, 100% 60%, 100% 100%, 0 100%)' }}
            />
          </div>

          {/* BACK SIDE */}
          <div 
            className="absolute inset-0 w-full h-full rounded-[2rem] overflow-hidden shadow-2xl border border-neutral-200/70 bg-[#ffffff] flex flex-col justify-between select-none"
            style={{ backfaceVisibility: 'hidden', transform: 'rotateY(180deg)' }}
          >
            {/* Black Header (Diagonal Cut) */}
            <div 
              className="bg-[#0c0c0c] w-full h-[160px] pt-6 pl-6 flex flex-col items-start relative z-0 shrink-0"
              style={{ clipPath: 'polygon(0 0, 82% 0, 0 100%)' }}
            >
              <span className="text-[#FF5500] font-black text-[1.75rem] tracking-wider leading-none">GATEWAY</span>
              <span className="text-white font-extrabold text-xs tracking-[0.25em] mt-1 leading-none">EDUCATION</span>
              <span className="text-neutral-400 text-[8px] font-bold tracking-widest mt-1.5 uppercase">Delhi-NCR, Sonipat</span>
            </div>

            {/* Top Right Orange Triangle Accent */}
            <div 
              className="absolute top-0 left-0 w-full h-[160px] bg-[#FF5500] pointer-events-none z-10"
              style={{ clipPath: 'polygon(84% 0, 100% 0, 100% 140px)' }}
            />

            {/* Embedded styles for scan animation */}
            <style dangerouslySetInnerHTML={{__html: `
              @keyframes scan-line {
                0%, 100% { top: 10px; }
                50% { top: 130px; }
              }
              .laser-line {
                animation: scan-line 3s ease-in-out infinite;
              }
            `}} />

            {/* Subtle Tech Grid Background */}
            <div className="absolute inset-0 bg-[linear-gradient(to_right,#80808007_1px,transparent_1px),linear-gradient(to_bottom,#80808007_1px,transparent_1px)] bg-[size:16px_20px] pointer-events-none opacity-60 z-0" />
            <div className="absolute top-[200px] left-1/2 -translate-x-1/2 w-48 h-48 bg-gradient-to-r from-orange-500/5 to-transparent blur-3xl rounded-full pointer-events-none z-0" />

            {/* Faint Security Watermark Logo in Background */}
            <div className="absolute top-[250px] left-1/2 -translate-x-1/2 -translate-y-1/2 text-neutral-900/[0.03] dark:text-white/[0.02] font-black text-3xl select-none pointer-events-none -rotate-12 tracking-[0.2em] text-center leading-relaxed whitespace-nowrap z-0">
              GATEWAY<br />EDUCATION
            </div>

            {/* Back Card Body */}
            <div className="flex flex-col items-center justify-center flex-grow px-6 pt-[20px] pb-3 relative z-10">
              
              {/* Scan target container */}
              <div className="relative p-3 mb-3 select-none">
                {/* Corner Brackets */}
                <div className="absolute top-0 left-0 w-4 h-4 border-t-2 border-l-2 border-[#FF5500] rounded-tl-md" />
                <div className="absolute top-0 right-0 w-4 h-4 border-t-2 border-r-2 border-[#FF5500] rounded-tr-md" />
                <div className="absolute bottom-0 left-0 w-4 h-4 border-b-2 border-l-2 border-[#FF5500] rounded-bl-md" />
                <div className="absolute bottom-0 right-0 w-4 h-4 border-b-2 border-r-2 border-[#FF5500] rounded-br-md" />

                {/* QR Code Wrapper */}
                <div className="bg-white p-2.5 rounded-xl shadow-lg border border-neutral-100/60 relative overflow-hidden flex items-center justify-center">
                  {/* Animated laser line */}
                  <div className="absolute left-2.5 right-2.5 h-[2px] bg-red-500/80 shadow-[0_0_8px_#ef4444] laser-line pointer-events-none" />
                  
                  <QRCodeSVG 
                    value={qrData}
                    size={120}
                    level="H"
                    includeMargin={false}
                    fgColor="#0c0c0c"
                  />
                </div>
              </div>

              {/* Verification Info */}
              <div className="text-center space-y-1.5 px-2 mb-2 w-full">
                <p className="font-extrabold text-neutral-800 text-[10px] tracking-wider uppercase">Scan for Verification</p>
                
                <div className="flex items-center gap-1.5 justify-center py-0.5 px-2.5 rounded-full bg-neutral-100 border border-neutral-200/50 w-fit mx-auto">
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-ping"></span>
                  <span className="text-[8px] font-bold text-neutral-600 tracking-wider uppercase">Active Member</span>
                </div>

                {/* Simulated Security Barcode */}
                <div className="flex items-end justify-center gap-[1px] h-5 opacity-30 mt-3.5 mb-1.5 select-none pointer-events-none">
                  {[2, 1, 3, 1, 4, 1, 2, 3, 1, 2, 4, 1, 1, 3, 2, 1, 4, 1, 2, 3, 1, 4, 2].map((w, idx) => (
                    <div key={idx} className="bg-neutral-900 dark:bg-white h-full" style={{ width: `${w}px` }} />
                  ))}
                </div>

                <div className="text-center text-[8px] text-neutral-400 font-mono tracking-widest uppercase leading-none">
                  ID: {profile.id.substring(0, 8).toUpperCase()}-{getShortCollege(profile.college)}
                </div>
              </div>

              {/* Flip prompt */}
              <div className="flex items-center justify-center gap-1.5 text-neutral-400 hover:text-neutral-600 text-xs font-semibold mt-1 transition-colors">
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Tap to flip card</span>
              </div>
            </div>

            {/* Flat Orange Footer (Empty as requested) */}
            <div className="bg-[#FF5500] w-full h-[55px] shrink-0" />
          </div>
        </div>
      </div>

      {/* Helper text below card */}
      <p className="mt-4 text-xs text-[hsl(var(--muted-foreground))] flex items-center gap-1.5">
        <RefreshCw className="w-3 h-3 animate-spin [animation-duration:12s] text-[#FF5500]" />
        <span>Tap the ID card to flip and view QR verification code</span>
      </p>
    </div>
  )
}
