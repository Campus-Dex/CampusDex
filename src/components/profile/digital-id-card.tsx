import { useState } from 'react'
import { QRCodeSVG } from 'qrcode.react'
import type { Profile } from '@/types/database'
import { getInitials, capitalizeFirstLetter } from '@/lib/utils'
import { RefreshCw } from 'lucide-react'
import { getShortDepartment } from '@/lib/constants'

interface DigitalIDCardProps {
  profile: Profile
}

function getShortCollege(college?: string) {
  if (!college) return 'GE'
  const upper = college.toUpperCase()
  if (upper.includes('BMIET') || upper.includes('BHAGWAN MAHAVIR')) return 'BMIET'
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

function getCourseDisplay(course?: string | null, domain?: string | null) {
  if (!course) return 'N/A'
  if (!domain) return course
  const cleanDomain = domain.trim().toUpperCase()
  if (course.toUpperCase().includes(cleanDomain)) {
    return course
  }
  return `${course} (${cleanDomain})`
}

export function DigitalIDCard({ profile }: DigitalIDCardProps) {
  const [isFlipped, setIsFlipped] = useState(false)

  const qrData = JSON.stringify({
    type: 'CAMPUS_ID',
    id: profile.id,
    roll_no: profile.roll_no,
    name: profile.full_name,
    role: profile.role,
    college: getShortCollege(profile.college),
    domain: profile.domain
  })

  const isClubLeader = profile.role === 'club_leader'
  const isStudent = profile.role === 'student' || isClubLeader || (!profile.role && !profile.designation)
  const isFaculty = profile.role === 'faculty'
  const isSystemAdmin = profile.role === 'admin' || profile.role === 'superadmin'

  const roleLabel = isSystemAdmin 
    ? 'ADMINISTRATOR' 
    : isFaculty 
      ? 'FACULTY' 
      : isClubLeader
        ? 'CLUB LEADER'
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
            WebkitTransformStyle: 'preserve-3d',
            transform: isFlipped ? 'rotateY(180deg)' : 'rotateY(0deg)',
            WebkitTransform: isFlipped ? 'rotateY(180deg)' : 'rotateY(0deg)',
            transition: 'transform 0.8s cubic-bezier(0.4, 0, 0.2, 1)',
            WebkitTransition: '-webkit-transform 0.8s cubic-bezier(0.4, 0, 0.2, 1)'
          }}
        >
          {/* FRONT SIDE */}
          <div 
            className="absolute inset-0 w-full h-full rounded-[2rem] overflow-hidden shadow-2xl bg-[#fcfcfc] flex flex-col justify-between"
            style={{ 
              backfaceVisibility: 'hidden',
              WebkitBackfaceVisibility: 'hidden',
              transform: 'translate3d(0, 0, 0)',
              WebkitTransform: 'translate3d(0, 0, 0)'
            }}
          >
            {/* Black Header (Diagonal Cut) */}
            <div 
              className="bg-[#0c0c0c] w-full h-[210px] pt-4 flex flex-col items-center relative"
              style={{ clipPath: 'polygon(0 0, 100% 0, 100% 100%, 0 55%)' }}
            >
              <span className="text-[#FF5500] font-black text-[2rem] tracking-wider leading-none">GATEWAY</span>
              <span className="text-white font-extrabold text-sm tracking-[0.25em] mt-0.5 leading-none">EDUCATION</span>
              <span className="text-neutral-400 text-[9px] font-bold tracking-widest mt-1.5 uppercase">Delhi-NCR, Sonipat</span>
            </div>

            {/* Profile Photo (overlapping header/body) */}
            <div 
              className="absolute top-[96px] left-0 right-0 mx-auto w-[130px] h-[130px] rounded-[1.35rem] bg-white p-1 shadow-2xl border border-neutral-200/80 z-10"
              style={{ 
                backfaceVisibility: 'hidden',
                WebkitBackfaceVisibility: 'hidden'
              }}
            >
              <div className="relative w-full h-full rounded-[1.1rem] bg-neutral-100 overflow-hidden">
                {profile.avatar_url ? (
                  <img 
                    src={profile.avatar_url} 
                    alt={profile.full_name} 
                    className="w-full h-full object-cover object-top block"
                  />
                ) : (
                  <div className="w-full h-full flex items-center justify-center bg-gradient-to-br from-neutral-200 to-neutral-300 text-neutral-600 font-bold text-2xl">
                    {getInitials(profile.full_name)}
                  </div>
                )}
              </div>
            </div>

            {/* Card Body Details */}
            <div className="flex flex-col items-center px-6 pt-[44px] pb-4 flex-grow justify-center">
              {/* Role Label */}
              <span className="text-[#FF5500] font-extrabold text-[10px] tracking-[0.2em] uppercase mb-1">
                {roleLabel}
              </span>

              {/* Member Name */}
              <h2 className="text-lg font-black text-[#0c0c0c] tracking-wide uppercase text-center mb-3.5 min-h-[24px] leading-tight px-1">
                {profile.full_name}
              </h2>

              {/* Information Fields */}
              <div className="w-full space-y-2 text-xs text-neutral-700">
                {isStudent ? (
                  <>
                    <div className="flex justify-between items-center border-b border-neutral-200/60 pb-1">
                      <span className="text-neutral-600 font-bold">Roll No</span>
                      <span className="font-bold text-[#0c0c0c] tracking-wide">{profile.roll_no || 'N/A'}</span>
                    </div>
                    <div className="flex justify-between items-center border-b border-neutral-200/60 pb-1">
                      <span className="text-neutral-600 font-bold">Course</span>
                      <span className="font-bold text-[#0c0c0c] truncate max-w-[140px]" title={getCourseDisplay(profile.course, profile.domain)}>
                        {getCourseDisplay(profile.course, profile.domain)}
                      </span>
                    </div>
                    <div className="flex justify-between items-center border-b border-neutral-200/60 pb-1">
                      <span className="text-neutral-600 font-bold">Batch</span>
                      <span className="font-bold text-[#0c0c0c]">{profile.batch || 'N/A'}</span>
                    </div>
                  </>
                ) : (
                  <>
                    {!(profile.designation || '').toLowerCase().includes('director') && (
                      <div className="flex justify-between items-center border-b border-neutral-200/60 pb-1">
                        <span className="text-neutral-600 font-bold">Department</span>
                        <span className="font-bold text-[#0c0c0c] truncate max-w-[140px]" title={profile.department}>
                          {getShortDepartment(profile.department)}
                        </span>
                      </div>
                    )}
                    {profile.designation && (
                      <div className="flex justify-between items-center border-b border-neutral-200/60 pb-1">
                        <span className="text-neutral-600 font-bold">Designation</span>
                        <span className="font-bold text-[#0c0c0c] truncate max-w-[140px]" title={profile.designation}>
                          {capitalizeFirstLetter(profile.designation)}
                        </span>
                      </div>
                    )}
                  </>
                )}
                <div className="flex justify-between items-center border-b border-neutral-200/60 pb-1">
                  <span className="text-neutral-600 font-bold">College</span>
                  <span className="font-bold text-[#FF5500] uppercase font-extrabold">{getShortCollege(profile.college)}</span>
                </div>
                <div className="flex justify-between items-center border-b border-neutral-200/60 pb-1">
                  <span className="text-neutral-600 font-bold">Phone No</span>
                  <span className="font-bold text-[#0c0c0c]">{profile.phone || 'N/A'}</span>
                </div>
              </div>
            </div>

            {/* Orange Footer (Angled shape) */}
            <div 
              className="bg-[#FF5500] w-full h-[58px] relative"
              style={{ clipPath: 'polygon(0 0, 35% 0, 48% 60%, 100% 60%, 100% 100%, 0 100%)' }}
            />
          </div>

          {/* BACK SIDE */}
          <div 
            className="absolute inset-0 w-full h-full rounded-[2rem] overflow-hidden shadow-2xl bg-[#ffffff] flex flex-col justify-between select-none"
            style={{ 
              backfaceVisibility: 'hidden',
              WebkitBackfaceVisibility: 'hidden',
              transform: 'rotateY(180deg) translate3d(0, 0, 0)',
              WebkitTransform: 'rotateY(180deg) translate3d(0, 0, 0)'
            }}
          >
            {/* Black Header (Straight / Horizontal) */}
            <div className="bg-[#0c0c0c] w-full h-[130px] pt-6 flex flex-col items-center justify-center relative shrink-0">
              <span className="text-[#FF5500] font-black text-[2rem] tracking-wider leading-none">GATEWAY</span>
              <span className="text-white font-extrabold text-sm tracking-[0.25em] mt-1 leading-none">EDUCATION</span>
              <span className="text-neutral-400 text-[9px] font-bold tracking-widest mt-2 uppercase">Delhi-NCR, Sonipat</span>
            </div>

            {/* Subtle Tech Grid Background */}
            <div className="absolute inset-0 bg-[linear-gradient(to_right,#80808007_1px,transparent_1px),linear-gradient(to_bottom,#80808007_1px,transparent_1px)] bg-[size:16px_20px] pointer-events-none opacity-60 z-0" />
            <div className="absolute top-[200px] left-0 right-0 mx-auto w-48 h-48 bg-gradient-to-r from-orange-500/5 to-transparent blur-3xl rounded-full pointer-events-none z-0" />

            {/* Faint Security Watermark Logo in Background */}
            <div 
              className="absolute top-[260px] left-1/2 -translate-x-1/2 -translate-y-1/2 text-neutral-900/[0.03] dark:text-white/[0.02] font-black text-3xl select-none pointer-events-none -rotate-12 tracking-[0.2em] text-center leading-relaxed whitespace-nowrap z-0"
              style={{ 
                backfaceVisibility: 'hidden',
                WebkitBackfaceVisibility: 'hidden'
              }}
            >
              GATEWAY<br />EDUCATION
            </div>

            {/* Back Card Body */}
            <div 
              className="flex flex-col items-center justify-center flex-grow px-6 pt-[10px] pb-3 relative z-10"
              style={{ 
                backfaceVisibility: 'hidden',
                WebkitBackfaceVisibility: 'hidden'
              }}
            >
              
              {/* QR Code Container */}
              <div className="bg-white p-3 rounded-2xl mx-auto w-fit shadow-lg border border-neutral-100/60 mb-5 flex items-center justify-center">
                <QRCodeSVG 
                  value={qrData}
                  size={120}
                  level="H"
                  includeMargin={false}
                  fgColor="#0c0c0c"
                />
              </div>

              {/* Verification Info */}
              <div className="text-center space-y-2 px-2 mb-2 w-full">
                <p className="font-extrabold text-neutral-800 text-[11px] tracking-wider uppercase">Scan for Verification</p>
              </div>
            </div>

            {/* Flat Orange Footer (Empty as requested) */}
            <div className="bg-[#FF5500] w-full h-[55px] shrink-0" />
          </div>
        </div>
      </div>

    </div>
  )
}
