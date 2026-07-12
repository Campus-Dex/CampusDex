'use client'

import React, { useRef, useState, useCallback, useEffect } from 'react'
import { motion, useScroll, useTransform, useMotionValue, useSpring } from 'framer-motion'
import { useRouter } from 'next/navigation'
import {
  Users, Calendar, Award, ArrowRight, Zap, Star, Shield, 
  ChevronDown, Sun, Moon, CheckCircle2, Trophy, Sparkles, BookOpen, Wallet, Play,
  GraduationCap, Heart, TrendingUp, Mail, Briefcase, Lock, ChevronRight, MessageSquare
} from 'lucide-react'
import Image from 'next/image'

/* THEME HOOK */
function useTheme() {
  const [dark, setDark] = useState(false)
  return { dark, toggle: () => setDark(d => !d) }
}

/* 3-D CARD TILT HOOK */
function useTilt(factor = 12) {
  const x = useMotionValue(0)
  const y = useMotionValue(0)
  const rotX = useSpring(useTransform(y, [-0.5, 0.5], [factor, -factor]), { stiffness: 160, damping: 26 })
  const rotY = useSpring(useTransform(x, [-0.5, 0.5], [-factor, factor]), { stiffness: 160, damping: 26 })
  
  const onMove = useCallback((e: React.MouseEvent) => {
    const r = e.currentTarget.getBoundingClientRect()
    x.set((e.clientX - r.left) / r.width - 0.5)
    y.set((e.clientY - r.top) / r.height - 0.5)
  }, [x, y])
  
  const onLeave = useCallback(() => { 
    x.set(0)
    y.set(0) 
  }, [x, y])
  
  return { rotX, rotY, onMove, onLeave }
}

/* REVEAL WRAPPER */
function Reveal({ children, delay = 0, className = '' }: any) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 40 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: '-60px' }}
      transition={{ duration: 0.75, delay, ease: [0.22, 1, 0.36, 1] }}
      className={className}
    >
      {children}
    </motion.div>
  )
}



/* MARQUEE */
const TICKER_WORDS = ['Smart Academics', 'XP Leaderboard', 'QR Check-ins', 'Club Forums', 'Campus Feed', 'Achievement Badges', 'Department Rankings', 'Engagement Analytics', 'Participation Streaks', 'Digital Wallet']

function Marquee({ dark }: { dark: boolean }) {
  const items = [...TICKER_WORDS, ...TICKER_WORDS]
  const border = dark ? 'border-white/5' : 'border-gray-200'
  const text = dark ? 'text-white/20' : 'text-gray-600'
  const dot = dark ? 'text-blue-500' : 'text-blue-400'
  
  return (
    <div className={`overflow-hidden border-y py-5 select-none ${border}`}>
      <motion.div
        animate={{ x: ['0%', '-50%'] }}
        transition={{ duration: 36, repeat: Infinity, ease: 'linear' }}
        className="flex gap-10 whitespace-nowrap"
      >
        {items.map((w, i) => (
          <span key={i} className={`flex items-center gap-4 text-[11px] font-black uppercase tracking-[0.25em] ${text}`}>
            <Star size={9} className={`${dot} shrink-0`} fill="currentColor" />
            {w}
          </span>
        ))}
      </motion.div>
    </div>
  )
}


/* MAIN LANDING VIEW */
export function LandingView() {
  const router = useRouter()
  const { dark, toggle } = useTheme()
  const heroRef = useRef(null)
  
  const { scrollYProgress } = useScroll({ target: heroRef, offset: ['start start', 'end start'] })
  const heroY = useTransform(scrollYProgress, [0, 1], ['0%', '22%'])
  const heroO = useTransform(scrollYProgress, [0, 0.65], [1, 0])

  const mx = useMotionValue(0.5)
  const my = useMotionValue(0.5)
  const blobX = useSpring(useTransform(mx, [0, 1], ['-8%', '8%']), { stiffness: 35, damping: 20 })
  const blobY = useSpring(useTransform(my, [0, 1], ['-8%', '8%']), { stiffness: 35, damping: 20 })
  
  const handleMouse = (e: React.MouseEvent) => {
    mx.set(e.clientX / window.innerWidth)
    my.set(e.clientY / window.innerHeight)
  }

  const bg = dark ? 'bg-[#07070a] text-white' : 'bg-[#f8f8fc] text-gray-900'
  const navBg = dark ? 'bg-[#07070a]/85 border-white/[0.05]' : 'bg-white/90 border-gray-200/80'

  const steps = [
    {
      number: '01',
      title: 'Join Campus Portal',
      body: 'Enter your college email domain to instantly connect with your private university ecosystem.',
      icon: Mail,
      numBg: 'bg-blue-500 text-white',
      iconBg: 'bg-blue-50 dark:bg-blue-950/40 text-blue-500 dark:text-blue-400'
    },
    {
      number: '02',
      title: 'Discover & Join Clubs',
      body: 'Explore active clubs on campus, coordinate with teams, and participate in discussions.',
      icon: Users,
      numBg: 'bg-indigo-500 text-white',
      iconBg: 'bg-indigo-50 dark:bg-indigo-950/40 text-indigo-500 dark:text-indigo-400'
    },
    {
      number: '03',
      title: 'Attend Campus Events',
      body: 'Register for events, get alerts, and scan your personal QR code at venues to check in.',
      icon: Calendar,
      numBg: 'bg-emerald-500 text-white',
      iconBg: 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-500 dark:text-emerald-400'
    },
    {
      number: '04',
      title: 'Explore Opportunities',
      body: 'Find internships, hackathons, projects, and collaborations to grow your skills.',
      icon: Briefcase,
      numBg: 'bg-amber-500 text-white',
      iconBg: 'bg-amber-50 dark:bg-amber-950/40 text-amber-500 dark:text-amber-400'
    },
    {
      number: '05',
      title: 'Earn Achievements',
      body: 'Level up your status, gain XP, and unlock rare digital badges for your contributions.',
      icon: Award,
      numBg: 'bg-rose-500 text-white',
      iconBg: 'bg-rose-50 dark:bg-rose-950/40 text-rose-500 dark:text-rose-400'
    },
    {
      number: '06',
      title: 'Build Your Profile',
      body: 'Showcase your involvement, activity stats, streaks, and department rankings.',
      icon: TrendingUp,
      numBg: 'bg-blue-600 text-white',
      iconBg: 'bg-blue-50 dark:bg-blue-950/40 text-blue-600 dark:text-blue-400'
    },
  ]

  return (
    <div className={`min-h-screen overflow-x-hidden font-sans antialiased transition-colors duration-500 ${bg}`} onMouseMove={handleMouse}>

      {/* FLOATING NAVBAR */}
      <div className="fixed top-6 inset-x-0 z-[100] flex justify-center px-4 sm:px-6 pointer-events-none">
        <nav className={`pointer-events-auto flex items-center justify-between px-6 sm:px-8 h-[60px] w-full max-w-7xl rounded-full border backdrop-blur-xl transition-all duration-500 shadow-xl hover:shadow-2xl hover:border-blue-500/20 ${dark ? 'bg-[#12121a]/80 border-white/10 shadow-black/50' : 'bg-white/80 border-gray-200 shadow-blue-500/5'}`}>
          {/* Logo */}
          <motion.div initial={{ opacity: 0, x: -20 }} animate={{ opacity: 1, x: 0 }} transition={{ duration: 0.7 }} className="flex items-center gap-3 select-none">
            <span className={`text-xl font-extrabold tracking-tight ${dark ? 'text-white' : 'text-gray-900'}`}>
              Campus<span className="text-blue-500">Dex</span>
            </span>
          </motion.div>

          {/* Centre links */}
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.1 }} className={`hidden md:flex items-center gap-8 text-sm font-semibold ${dark ? 'text-white/40' : 'text-gray-500'}`}>
            {['How it works', 'Community'].map(l => (
              <a key={l} href={l === 'How it works' ? '#how' : '#'} className={`hover:${dark ? 'text-white' : 'text-gray-900'} transition-colors duration-200`}>{l}</a>
            ))}
          </motion.div>

          {/* Right side */}
          <motion.div initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }} transition={{ duration: 0.7 }} className="flex items-center gap-4">
            <button onClick={() => router.push('/portal')} className={`hidden sm:block text-sm font-semibold transition-colors ${dark ? 'text-white/40 hover:text-white' : 'text-gray-500 hover:text-gray-900'}`}>Sign In</button>
            <button onClick={() => router.push('/portal')} className="flex items-center gap-1.5 bg-blue-600 hover:bg-blue-500 text-white text-sm font-bold px-5 py-2 rounded-full transition-all duration-300 shadow-md shadow-blue-500/25 hover:shadow-blue-500/40 group">
              Get Started <ArrowRight size={14} className="group-hover:translate-x-0.5 transition-transform" />
            </button>
          </motion.div>
        </nav>
      </div>

      <section ref={heroRef} className="relative pt-[12vh] pb-40 md:pt-[22vh] md:pb-48 lg:pb-36 overflow-hidden bg-white dark:bg-[#07070a]">
        {/* Clean background to blend the illustration */}
        <div aria-hidden className={`pointer-events-none absolute inset-0 ${dark ? 'bg-[#07070a]' : 'bg-white'}`} />

        <div className="relative z-10 w-full max-w-none mx-auto px-5 sm:px-8 lg:px-16 xl:px-20">
          <div className="grid xl:grid-cols-12 gap-10 xl:gap-16 items-center">
            {/* Left: Text */}
            <div className="space-y-4 xl:space-y-7 text-left max-w-xl mx-auto md:mx-0 xl:col-span-5 -translate-x-4 sm:-translate-x-8 xl:translate-x-18 order-1 xl:order-1 relative z-10">

              {/* Headline */}
              <Reveal delay={0.08}>
                <h1 className={`text-[clamp(2.75rem,7vw,3.5rem)] xl:text-[5.2rem] font-black leading-[1.1] xl:leading-[1.05] tracking-tight ${dark ? 'text-white' : 'text-[#0f172a]'}`}>
                  Your Campus.<br/>
                  <span className="text-blue-600">Connected.</span><br/>
                  <span className="text-blue-600">Empowered.</span>
                </h1>
              </Reveal>

              {/* Subtitle */}
              <Reveal delay={0.14}>
                <div>
                  <p className={`xl:hidden text-sm sm:text-base leading-[1.6] max-w-[290px] sm:max-w-md ${dark ? 'text-white/60' : 'text-gray-500'}`}>
                    Join, collaborate, and create impact with thousands of students across campuses.
                  </p>
                  <p className={`hidden xl:block text-base sm:text-[18px] leading-[1.6] max-w-[460px] ${dark ? 'text-white/60' : 'text-gray-500'}`}>
                    Campusdex is your all-in-one platform to connect, collaborate, and create impact on campus. Discover opportunities, join communities, and grow together.
                  </p>
                </div>
              </Reveal>

              {/* CTA Buttons */}
              <Reveal delay={0.2}>
                <div>
                  {/* Mobile & tablet: stacked rounded-2xl buttons */}
                  <div className="flex flex-col gap-3 w-full xl:hidden pt-2">
                    <motion.button
                      whileHover={{ scale: 1.02 }}
                      whileTap={{ scale: 0.98 }}
                      onClick={() => router.push('/portal')}
                      className="flex items-center justify-center gap-2 bg-blue-600 dark:bg-blue-500 hover:bg-blue-700 dark:hover:bg-blue-600 text-white font-bold text-xs px-5 py-2.5 rounded-full shadow-md shadow-blue-500/20 w-fit"
                    >
                      Explore <ArrowRight size={14} strokeWidth={2.5} />
                    </motion.button>
                  </div>

                  {/* Desktop views: approved pill-shaped button */}
                  <div className="hidden xl:flex flex-row items-center gap-6 pt-2">
                    <motion.button
                      whileHover={{ scale: 1.03 }}
                      whileTap={{ scale: 0.97 }}
                      onClick={() => router.push('/portal')}
                      className="flex items-center gap-2.5 bg-blue-600 dark:bg-blue-500 hover:bg-blue-700 dark:hover:bg-blue-600 text-white font-semibold text-sm px-8 py-3.5 rounded-full transition-all duration-300 shadow-md shadow-blue-500/20 group"
                    >
                      Explore <ArrowRight size={16} strokeWidth={2} className="group-hover:translate-x-0.5 transition-transform opacity-90" />
                    </motion.button>
                  </div>
                </div>
              </Reveal>
            </div>

            {/* Right: Hero illustration */}
            <Reveal delay={0.15} className="relative flex justify-center xl:justify-end w-full xl:col-span-7 order-2 xl:order-2 -mt-12 xl:mt-0 z-0">
              {/* Mobile & tablet hero illustration (up to xl) — capped so it
                  scales smoothly from phones to tablets without ballooning. */}
              <motion.div
                style={{ y: heroY }}
                className="relative w-[calc(100%+40px)] -mx-5 sm:w-[calc(100%+64px)] sm:-mx-8 md:w-full md:mx-auto md:max-w-lg aspect-[1.05] scale-[1.75] sm:scale-[1.6] md:scale-[1.4] xl:hidden origin-center"
              >
                <Image
                  src="/hero-section-mobile-1.png"
                  alt="Campusdex hero illustration"
                  fill
                  className="object-contain"
                  priority
                />
              </motion.div>

              {/* Desktop hero illustration (xl and up) — scale ramps in tiers so
                  the artwork never bleeds left into the headline at narrower
                  desktops, reaching its full size on wide screens. */}
              <motion.div
                style={{ y: heroY }}
                className="relative hidden xl:block xl:w-[120%] 2xl:w-[136%] aspect-[1.7] xl:-translate-x-10 2xl:-translate-x-20 xl:scale-[1.32] 2xl:scale-[1.46] origin-center"
              >
                <Image
                  src="/hero-section-3.png"
                  alt="Campusdex hero illustration"
                  fill
                  className="object-contain xl:object-right"
                  priority
                />
              </motion.div>
            </Reveal>
          </div>
        </div>
      </section>

      {/* MARQUEE */}
      <Marquee dark={dark} />

      {/* CORE FEATURES STRIP */}
      <section className="pt-10 pb-20 px-3 sm:px-6 lg:pt-16 lg:pb-24 lg:px-16 bg-white dark:bg-[#07070a] transition-colors duration-500">
        <div className="max-w-[1400px] mx-auto">
          <Reveal>
            <div className={`border rounded-[32px] pt-8 pb-14 px-3 sm:px-6 lg:pt-12 lg:pb-20 lg:px-12 text-center transition-all duration-500 ${dark ? 'bg-[#0c0c10] border-white/5 shadow-black/30 shadow-xl' : 'bg-white border-gray-200/80 shadow-blue-500/5 shadow-xl'}`}>
              <h2 className={`text-xl sm:text-2xl lg:text-[40px] font-black tracking-tight mb-6 lg:mb-10 ${dark ? 'text-white' : 'text-[#0f172a]'}`}>
                Everything you need.<br />All in one place.
              </h2>
              
              <div className="grid grid-cols-3 lg:grid-cols-6 gap-2.5 sm:gap-4 lg:gap-0 lg:divide-x divide-gray-100 dark:divide-white/5">
                {([
                  {
                    icon: '/connect-icon-3.png',
                    title: 'Connect',
                    body: 'Find and connect with students, clubs, and like-minded people.',
                    mobileBody: 'Build real connections',
                    lightAccent: 'bg-blue-50 text-blue-600',
                    darkAccent: 'bg-blue-500/10 text-blue-400'
                  },
                  {
                    icon: '/events-icon-1.png',
                    title: 'Events',
                    body: 'Discover exciting events and stay updated on campus.',
                    mobileBody: 'Discover exciting events',
                    lightAccent: 'bg-violet-50 text-violet-600',
                    darkAccent: 'bg-violet-500/10 text-violet-400'
                  },
                  {
                    icon: '/communities-icon-1.png',
                    title: 'Communities',
                    body: 'Join communities that match your interests and goals.',
                    mobileBody: 'Join clubs & communities',
                    lightAccent: 'bg-emerald-50 text-emerald-600',
                    darkAccent: 'bg-emerald-500/10 text-emerald-400'
                  },
                  {
                    icon: '/opportunities-icon-1.png',
                    title: 'Opportunities',
                    body: 'Explore internships, hackathons, and amazing opportunities.',
                    mobileBody: 'Find internships & projects',
                    lightAccent: 'bg-orange-50 text-orange-600',
                    darkAccent: 'bg-orange-500/10 text-orange-400'
                  },
                  {
                    icon: '/engage-icon-1.png',
                    title: 'Engage',
                    body: 'Share ideas, collaborate, and make your campus life better.',
                    mobileBody: 'Share, interact & grow',
                    lightAccent: 'bg-pink-50 text-pink-600',
                    darkAccent: 'bg-pink-500/10 text-pink-400'
                  },
                  {
                    icon: '/grow-icon-1.png',
                    title: 'Grow',
                    body: 'Track your journey, earn recognition, and level up your skills.',
                    mobileBody: 'Track progress & earn rewards',
                    lightAccent: 'bg-white border border-gray-200/80',
                    darkAccent: 'bg-white/5 border border-white/5'
                  }
                ] as any[]).map((f, i) => {
                  const Icon = f.icon
                  const iconBg = dark ? f.darkAccent : f.lightAccent
                  return (
                    <div key={i} className="flex flex-col items-center p-3 sm:p-4 rounded-3xl border border-gray-100 dark:border-white/5 bg-gray-50/50 dark:bg-white/[0.01] lg:border-none lg:bg-transparent lg:rounded-none lg:p-0 text-center">
                      <div className={`w-18 h-18 lg:w-20 lg:h-20 rounded-2xl sm:rounded-[22px] lg:rounded-[28px] flex items-center justify-center shrink-0 mb-4 lg:mb-6 shadow-sm transition-all duration-300 hover:scale-110 ${iconBg}`}>
                        {typeof f.icon === 'string' ? (
                          <div className="relative w-11 h-11 lg:w-14 lg:h-14">
                            <Image
                              src={f.icon}
                              alt={f.title}
                              fill
                              className="object-contain"
                            />
                          </div>
                        ) : (
                          <Icon className="w-7 h-7 lg:w-8 lg:h-8" strokeWidth={1.8} />
                        )}
                      </div>
                      <h3 className={`text-[13px] sm:text-base lg:text-lg font-extrabold mb-1.5 lg:mb-3 ${dark ? 'text-white' : 'text-[#0f172a]'}`}>{f.title}</h3>
                      <p className={`lg:hidden text-[10px] sm:text-xs leading-normal max-w-[90px] sm:max-w-[140px] mx-auto ${dark ? 'text-white/40' : 'text-gray-500'}`}>{f.mobileBody}</p>
                      <p className={`hidden lg:block text-[13px] sm:text-sm leading-relaxed max-w-[210px] mx-auto ${dark ? 'text-white/40' : 'text-gray-500'}`}>{f.body}</p>
                    </div>
                  )
                })}
              </div>
            </div>
          </Reveal>
        </div>
      </section>

      {/* COMMUNITY VALUE SECTION */}
      <section className="relative pt-4 pb-20 lg:py-28 px-6 lg:px-16 bg-white dark:bg-[#07070a] transition-colors duration-500 overflow-hidden">
        <div className="max-w-7xl mx-auto relative min-h-0 lg:min-h-[480px] flex items-start lg:items-center pt-0">
          {/* Left Column (Text & Bullets) */}
          <div className="relative z-10 w-full lg:w-[55%] space-y-3 lg:space-y-8 text-left lg:-translate-x-16">
            <div className="space-y-2.5 lg:space-y-8 flex flex-col items-start">
              {/* Desktop Badge */}
              <Reveal className="hidden lg:block">
                <div className="inline-flex items-center gap-2 px-4 py-2 sm:px-5 sm:py-2.5 rounded-full text-sm sm:text-base font-semibold bg-blue-50 dark:bg-blue-950/40 text-blue-600 dark:text-blue-400 border border-blue-100/50 dark:border-blue-900/30">
                  <span>✦</span> Built for Students, By Students.
                </div>
              </Reveal>

              {/* Mobile Badge */}
              <Reveal className="lg:hidden">
                <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] sm:text-xs font-semibold bg-blue-50 dark:bg-blue-950/40 text-blue-600 dark:text-blue-400 border border-blue-100/50 dark:border-blue-900/30">
                  <GraduationCap className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" /> Built for Students. By Students.
                </div>
              </Reveal>
              
              <Reveal delay={0.05}>
                <h2 className="text-[26px] sm:text-[33px] md:text-[44px] lg:text-[72px] leading-[1.1] lg:leading-[1.05] font-black tracking-tight text-gray-900 dark:text-white">
                  Connect. Engage.<br />
                  <span className="text-blue-600 dark:text-blue-500">Grow Together.</span>
                </h2>
              </Reveal>
            </div>
            
            {/* Desktop Paragraph */}
            <Reveal delay={0.1} className="hidden lg:block">
              <p className="text-base sm:text-lg lg:text-xl leading-relaxed text-gray-500 dark:text-white/40 max-w-2xl">
                Whether you're looking to collaborate on a project, join a club, or find your next big opportunity, CampusDex is here to make it happen.
              </p>
            </Reveal>

            {/* Mobile Paragraph */}
            <Reveal delay={0.1} className="lg:hidden">
              <p className="text-[11px] sm:text-xs leading-relaxed text-gray-500 dark:text-white/40 max-w-2xl">
                Be part of a vibrant community<br />that inspires and uplifts you.
              </p>
            </Reveal>
            
            {/* Bullets List */}
            <Reveal delay={0.15}>
              <ul className="space-y-3.5 sm:space-y-5 lg:space-y-6">
                {[
                  'Build meaningful connections',
                  'Be part of a vibrant community',
                  'Unlock your true potential'
                ].map((item, idx) => (
                  <li key={idx} className="flex items-center gap-2.5 sm:gap-4">
                    <div className="w-5 h-5 sm:w-7 sm:h-7 lg:w-8 lg:h-8 rounded-full bg-blue-50 dark:bg-blue-950/50 flex items-center justify-center text-blue-600 dark:text-blue-500 shrink-0">
                      <CheckCircle2 className="w-[11px] h-[11px] sm:w-[16px] sm:h-[16px] lg:w-[18px] lg:h-[18px]" strokeWidth={3.2} />
                    </div>
                    <span className="text-[11px] sm:text-base lg:text-xl font-semibold text-gray-700 dark:text-white/70">{item}</span>
                  </li>
                ))}
              </ul>
            </Reveal>
          </div>
          
          {/* Desktop Background Illustration */}
          <div className="hidden lg:flex absolute right-0 bottom-0 lg:top-1/2 lg:-translate-y-1/2 w-full lg:w-[50%] h-[350px] lg:h-[420px] justify-end z-0 opacity-100 lg:opacity-100 pointer-events-none scale-[1.5] origin-bottom-right lg:origin-right translate-x-32 sm:translate-x-48 lg:translate-x-64 transition-all duration-500">
            <Reveal delay={0.2} className="w-full h-full relative">
              <Image
                src="/community-students-2.png"
                alt="Community illustration"
                fill
                className="object-contain object-right-bottom"
              />
            </Reveal>
          </div>

          {/* Mobile / tablet Background Illustration — sits lower-right so it
              never overlaps the heading, and shifts further off-canvas on
              wider (tablet) screens where the text column is taller. */}
          <div className="lg:hidden absolute right-0 -bottom-4 w-[66%] sm:w-[58%] md:w-[54%] h-[290px] sm:h-[340px] md:h-[380px] flex justify-end z-0 opacity-90 pointer-events-none scale-[1.05] origin-bottom-right translate-x-8 translate-y-10 sm:translate-x-10 md:translate-x-14 transition-all duration-500">
            <Reveal delay={0.2} className="w-full h-full relative">
              <Image
                src="/community-mobile-updated.png"
                alt="Community mobile illustration"
                fill
                className="object-contain object-right-bottom"
              />
            </Reveal>
          </div>
        </div>
      </section>



      {/* QUOTE BLOCK */}
      <section className={`py-28 px-6 ${dark ? 'bg-[#0c0c10]' : 'bg-indigo-50/60'}`}>
        <div className="max-w-4xl mx-auto text-center">
          <Reveal>
            <Sparkles size={32} className="text-blue-500 mx-auto mb-8" />
          </Reveal>
          <Reveal delay={0.1}>
            <blockquote className={`text-2xl md:text-4xl font-bold leading-snug tracking-tight ${dark ? 'text-white' : 'text-gray-900'}`}>
              "Your campus legacy is more than just grades. It's about every <em className="not-italic text-blue-500">club you lead</em>, every event you attend, and every milestone you unlock."
            </blockquote>
          </Reveal>
          <Reveal delay={0.2}>
            <p className={`mt-8 text-sm font-bold uppercase tracking-widest ${dark ? 'text-white/25' : 'text-gray-400'}`}>
              — The CampusDex Team
            </p>
          </Reveal>
        </div>
      </section>

      {/* HOW IT WORKS */}
      <section id="how" className="py-24 sm:py-36 px-6 lg:px-16 overflow-hidden bg-white dark:bg-[#07070a] transition-colors duration-500">
        <div className="max-w-7xl mx-auto">
          <div className="grid lg:grid-cols-2 gap-16 lg:gap-20 items-start">
            
            {/* Left Column: Heading, Paragraph, Illustration, and Buttons */}
            <div className="space-y-8 text-left lg:sticky lg:top-28 self-start">
              <div className="space-y-4">
                {/* GETTING STARTED Badge */}
                <Reveal>
                  <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold uppercase tracking-wider bg-blue-50 text-blue-600 dark:bg-blue-950/40 dark:text-blue-400 border border-blue-100/50 dark:border-blue-900/30">
                    <Star size={11} className="fill-current text-blue-600 dark:text-blue-400" /> Getting started
                  </div>
                </Reveal>

                {/* Headline */}
                <Reveal delay={0.08}>
                  <h2 className={`text-4xl md:text-5xl font-black tracking-tight leading-[1.1] ${dark ? 'text-white' : 'text-gray-950'}`}>
                    From zero to<br />
                    campus hero<br />
                    in <span className="text-blue-600 dark:text-blue-500 relative inline-block">
                      six steps.
                      <span className="absolute left-0 -bottom-0.5 w-full h-[3px] bg-blue-500/30 rounded-full" />
                    </span>
                  </h2>
                </Reveal>

                {/* Paragraph Description */}
                <Reveal delay={0.12}>
                  <p className={`text-sm sm:text-base leading-relaxed max-w-md ${dark ? 'text-white/40' : 'text-gray-500'}`}>
                    CampusDex is designed to get out of your way. Sign up once, and your campus universe is instantly unlocked.
                  </p>
                </Reveal>
              </div>

              {/* 3D-effect floating Illustration layer */}
              <Reveal delay={0.16}>
                <div className="relative w-full max-w-xl aspect-[1.1] my-8 overflow-visible">
                  {/* Campus building background */}
                  <div className="absolute inset-0 z-0 opacity-40 dark:opacity-20 pointer-events-none scale-100">
                    <Image
                      src="/hero-campus.png"
                      alt="Campus background"
                      fill
                      className="object-contain"
                    />
                  </div>

                  {/* Main Get Started Illustration */}
                  <div className="absolute inset-0 z-10 scale-[1.05] pointer-events-none translate-y-2">
                    <Image
                      src="/get-started-illustration.png"
                      alt="Getting started illustration"
                      fill
                      className="object-contain"
                    />
                  </div>

                  {/* Floating Chat Bubble */}
                  <motion.div
                    animate={{ y: [0, -10, 0] }}
                    transition={{ duration: 4, repeat: Infinity, ease: 'easeInOut' }}
                    className={`absolute top-[18%] left-[2%] z-20 p-2.5 rounded-2xl border shadow-lg ${dark ? 'bg-[#0f0f15]/90 border-white/10 text-blue-400' : 'bg-white/95 border-gray-100 text-blue-500'}`}
                  >
                    <div className="flex items-center justify-center w-7 h-7 rounded-xl bg-blue-50 dark:bg-blue-950/40 text-blue-500 dark:text-blue-400">
                      <MessageSquare size={14} className="fill-current" />
                    </div>
                  </motion.div>

                  {/* Floating Community users icon */}
                  <motion.div
                    animate={{ y: [0, 8, 0] }}
                    transition={{ duration: 4.5, repeat: Infinity, ease: 'easeInOut' }}
                    className={`absolute bottom-[22%] left-[-4%] z-20 p-2.5 rounded-2xl border shadow-lg ${dark ? 'bg-[#0f0f15]/90 border-white/10 text-indigo-400' : 'bg-white/95 border-gray-100 text-indigo-500'}`}
                  >
                    <div className="flex items-center justify-center w-7 h-7 rounded-xl bg-indigo-50 dark:bg-indigo-950/40 text-indigo-500 dark:text-indigo-400">
                      <Users size={14} />
                    </div>
                  </motion.div>

                  {/* Floating Trophy icon */}
                  <motion.div
                    animate={{ y: [0, -12, 0] }}
                    transition={{ duration: 5, repeat: Infinity, ease: 'easeInOut' }}
                    className={`absolute top-[35%] right-[2%] z-20 p-2.5 rounded-2xl border shadow-lg ${dark ? 'bg-[#0f0f15]/90 border-white/10 text-amber-400' : 'bg-white/95 border-gray-100 text-amber-500'}`}
                  >
                    <div className="flex items-center justify-center w-7 h-7 rounded-xl bg-amber-50 dark:bg-amber-950/40 text-amber-500 dark:text-amber-400">
                      <Trophy size={14} className="fill-current" />
                    </div>
                  </motion.div>
                </div>
              </Reveal>

              {/* Side-by-side CTA Buttons */}
              <Reveal delay={0.2}>
                <div className="flex flex-wrap gap-4 pt-2">
                  <button
                    onClick={() => router.push('/portal')}
                    className="flex items-center gap-2 bg-blue-600 hover:bg-blue-500 text-white font-bold text-sm px-6 py-3.5 rounded-full transition-all duration-300 shadow-md shadow-blue-500/25 hover:shadow-blue-500/40 group"
                  >
                    Start for Free <ArrowRight size={14} className="group-hover:translate-x-0.5 transition-transform" />
                  </button>
                  <button
                    onClick={() => router.push('/portal')}
                    className={`flex items-center gap-2 border text-sm font-bold px-6 py-3.5 rounded-full transition-all duration-300 ${dark ? 'border-white/10 hover:bg-white/5 text-white bg-white/[0.02]' : 'border-gray-200 hover:bg-gray-50 text-gray-700 bg-white'}`}
                  >
                    <Play size={13} className="fill-current text-blue-500" /> Watch how it works
                  </button>
                </div>
              </Reveal>
            </div>

            {/* Right Column: Dash connector line and Steps list */}
            <div className="relative pl-0 space-y-6">
              
              {steps.map((s, i) => {
                const Icon = s.icon
                const isFirst = i === 0
                const isLast = i === steps.length - 1
                const strokeColor = dark ? 'rgba(96, 165, 250, 0.25)' : '#bfdbfe'

                return (
                  <Reveal key={i} delay={i * 0.08}>
                    <div className="relative flex items-stretch gap-4 sm:gap-6 group">
                      
                      {/* Left: SVG connecting line and Bubble */}
                      <div className="relative w-16 flex items-start justify-end shrink-0 pt-4">
                        {/* SVG Connection Lines */}
                        {isFirst && (
                          <>
                            {/* Vertical line going down from center (y=36) to bottom (y=100%) */}
                            <div className="absolute left-[16px] top-[36px] bottom-0 w-[2px] border-l border-dashed border-blue-200 dark:border-blue-900/30" />
                            {/* Curve from bubble center (44, 36) to vertical line (16, 52) */}
                            <svg className="absolute inset-0 w-full h-full" fill="none">
                              <path d="M 44,36 C 24,36 16,40 16,52" stroke={strokeColor} strokeWidth="2" strokeDasharray="4 4" />
                            </svg>
                          </>
                        )}
                        {!isFirst && !isLast && (
                          <>
                            {/* Full vertical line from top (y=0) to bottom (y=100%) */}
                            <div className="absolute left-[16px] top-0 bottom-0 w-[2px] border-l border-dashed border-blue-200 dark:border-blue-900/30" />
                            {/* Horizontal connection from dot (16, 36) to bubble (44, 36) */}
                            <svg className="absolute inset-0 w-full h-full" fill="none">
                              <line x1="16" y1="36" x2="44" y2="36" stroke={s.color} strokeWidth="2" strokeDasharray="4 4" opacity="0.6" />
                              <circle cx="16" cy="36" r="4" fill={s.color} />
                            </svg>
                          </>
                        )}
                        {isLast && (
                          <>
                            {/* Vertical line from top (y=0) to curve start (y=24) */}
                            <div className="absolute left-[16px] top-0 h-[24px] w-[2px] border-l border-dashed border-blue-200 dark:border-blue-900/30" />
                            {/* Curve from vertical line (16, 24) to bubble center (44, 36) */}
                            <svg className="absolute inset-0 w-full h-full" fill="none">
                              <path d="M 16,0 L 16,24 Q 16,36 44,36" stroke={strokeColor} strokeWidth="2" strokeDasharray="4 4" />
                            </svg>
                          </>
                        )}

                        {/* Number Indicator Bubble */}
                        <div className={`relative z-10 w-10 h-10 rounded-full flex items-center justify-center font-bold text-xs sm:text-sm border-2 border-white dark:border-[#07070a] shadow-sm shrink-0 ${s.numBg}`}>
                          {s.number}
                        </div>
                      </div>

                      {/* Card Content */}
                      <div className={`flex-1 flex items-center justify-between p-4 sm:p-5 rounded-2xl border transition-all duration-300 ${dark ? 'bg-[#0e0e12] border-white/5 hover:border-white/10 shadow-black/40 shadow-md' : 'bg-white border-gray-100 hover:border-gray-200 shadow-sm hover:shadow-md'}`}>
                        <div className="flex items-center gap-3 sm:gap-4 text-left">
                          {/* Colored Icon Container */}
                          <div className={`w-10 h-10 sm:w-12 sm:h-12 rounded-xl flex items-center justify-center shrink-0 ${s.iconBg}`}>
                            <Icon className="w-5 h-5 sm:w-6 sm:h-6" strokeWidth={1.8} />
                          </div>
                          {/* Title & Body */}
                          <div className="space-y-0.5 max-w-[170px] sm:max-w-none">
                            <h4 className={`font-extrabold text-sm sm:text-base ${dark ? 'text-white' : 'text-gray-900'}`}>{s.title}</h4>
                            <p className={`text-[11px] sm:text-xs leading-relaxed ${dark ? 'text-white/40' : 'text-gray-500'}`}>{s.body}</p>
                          </div>
                        </div>
                        {/* Chevron Arrow */}
                        <div className={`w-6 h-6 sm:w-7 sm:h-7 rounded-full flex items-center justify-center border shrink-0 transition-colors group-hover:border-blue-500/30 group-hover:text-blue-500 ${dark ? 'border-white/10 text-white/40 bg-white/[0.02]' : 'border-gray-100 text-gray-400 bg-gray-50'}`}>
                          <ChevronRight size={12} className="sm:w-3.5 sm:h-3.5" />
                        </div>
                      </div>
                    </div>
                  </Reveal>
                )
              })}
            </div>

          </div>

          {/* Bottom Feature Verification Bar */}
          <Reveal delay={0.35}>
            <div className={`mt-16 md:mt-24 p-6 sm:p-8 rounded-[2rem] border grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-6 sm:gap-8 ${dark ? 'bg-[#0c0c10] border-white/5 shadow-black/50 shadow-xl' : 'bg-white border-gray-100 shadow-sm'}`}>
              {[
                {
                  title: 'Secure & Private',
                  desc: 'Your data is always safe with us.',
                  icon: Shield,
                  colors: 'bg-blue-50 text-blue-600 dark:bg-blue-950/40 dark:text-blue-400'
                },
                {
                  title: 'Quick & Easy',
                  desc: 'Get started in just a few minutes.',
                  icon: Zap,
                  colors: 'bg-emerald-50 text-emerald-600 dark:bg-emerald-950/40 dark:text-emerald-400'
                },
                {
                  title: 'Verified Community',
                  desc: 'Only students from your college can join.',
                  icon: Lock,
                  colors: 'bg-indigo-50 text-indigo-600 dark:bg-indigo-950/40 dark:text-indigo-400'
                },
                {
                  title: 'Grow & Stand Out',
                  desc: 'Unlock opportunities and make your impact.',
                  icon: Star,
                  colors: 'bg-amber-50 text-amber-600 dark:bg-amber-950/40 dark:text-amber-400'
                }
              ].map((item, idx) => {
                const Icon = item.icon
                return (
                  <div key={idx} className="flex items-start gap-3.5 text-left">
                    <div className={`w-10 h-10 rounded-full flex items-center justify-center shrink-0 ${item.colors}`}>
                      <Icon className="w-5 h-5" strokeWidth={2} />
                    </div>
                    <div className="space-y-0.5">
                      <h5 className={`font-extrabold text-sm ${dark ? 'text-white' : 'text-gray-900'}`}>{item.title}</h5>
                      <p className={`text-xs ${dark ? 'text-white/40' : 'text-gray-500'}`}>{item.desc}</p>
                    </div>
                  </div>
                )
              })}
            </div>
          </Reveal>

        </div>
      </section>

      {/* BENTO SHOWCASE */}
      <section className={`py-24 px-6 lg:px-16 ${dark ? '' : 'bg-gray-50/80'}`}>
        <div className="max-w-7xl mx-auto">
          <Reveal className="text-center mb-16">
            <p className="text-xs font-black uppercase tracking-[0.3em] text-blue-500 mb-4">Live Dashboard Preview</p>
            <h2 className={`text-4xl md:text-5xl font-black tracking-tighter ${dark ? 'text-white' : 'text-gray-950'}`}>
              Your campus life, centralised.
            </h2>
          </Reveal>

          {/* Bento grid */}
          <div className="grid md:grid-cols-3 gap-5">

            {/* Main dashboard mockup */}
            <Reveal delay={0} className="md:col-span-2">
              <motion.div animate={{ y: [0, -8, 0] }} transition={{ duration: 5, repeat: Infinity, ease: 'easeInOut' }}
                className={`rounded-3xl p-6 border text-left ${dark ? 'bg-[#0e0e12] border-white/5' : 'bg-white border-gray-100 shadow-md'} space-y-5`}>
                <div className="flex items-center justify-between">
                  <div className="space-y-1.5">
                    <div className={`h-2 w-16 rounded-full ${dark ? 'bg-blue-500/40' : 'bg-blue-300'}`} />
                    <div className={`h-5 w-36 rounded-lg ${dark ? 'bg-white/10' : 'bg-gray-200'}`} />
                  </div>
                  <div className={`w-9 h-9 rounded-full border ${dark ? 'bg-white/5 border-white/10' : 'bg-gray-100 border-gray-200'}`} />
                </div>
                <div className="grid grid-cols-3 gap-3">
                  {[['blue', 'Total XP'], ['sky', 'Global Tier'], ['emerald', 'Day Streak']].map(([c, l]) => (
                    <div key={l} className={`h-24 rounded-2xl border flex flex-col items-center justify-center gap-1.5 ${dark ? `bg-${c}-500/10 border-${c}-500/10` : `bg-${c}-50 border-${c}-200`}`}>
                      <div className="flex items-center gap-1">
                        {l === 'Day Streak' && <Zap size={14} className="text-orange-500 fill-orange-500" />}
                        <div className={`h-5 w-10 rounded ${dark ? 'bg-white/20' : 'bg-gray-300'}`} />
                      </div>
                      <div className={`text-[9px] font-black uppercase tracking-wider ${dark ? 'text-white/30' : 'text-gray-400'}`}>{l}</div>
                    </div>
                  ))}
                </div>
                <div className="space-y-3">
                  {[...Array(3)].map((_, i) => (
                    <div key={i} className={`flex items-center gap-3 pb-3 border-b ${dark ? 'border-white/[0.04]' : 'border-gray-100'}`}>
                      <div className={`w-8 h-8 rounded-full shrink-0 ${i === 0 ? 'bg-blue-500/30 border border-blue-500/40' : dark ? 'bg-white/5' : 'bg-gray-200'}`} />
                      <div className="flex-1 space-y-1">
                        <div className={`h-2 w-4/5 rounded-full ${dark ? 'bg-white/10' : 'bg-gray-200'}`} />
                        <div className={`h-2 w-1/2 rounded-full ${dark ? 'bg-white/5' : 'bg-gray-100'}`} />
                      </div>
                    </div>
                  ))}
                </div>
              </motion.div>
            </Reveal>

            {/* Sidebar cards */}
            <div className="flex flex-col gap-5 text-left">
              <Reveal delay={0.1}>
                <div className={`rounded-3xl p-6 border flex-1 ${dark ? 'bg-gradient-to-br from-blue-600/15 to-sky-600/10 border-blue-500/15' : 'bg-gradient-to-br from-blue-50 to-sky-50 border-blue-100'}`}>
                  <Trophy size={28} className="text-blue-500 mb-4" strokeWidth={1.5} />
                  <h4 className={`font-black text-lg mb-1 ${dark ? 'text-white' : 'text-gray-900'}`}>XP Leaderboard</h4>
                  <p className={`text-sm ${dark ? 'text-white/40' : 'text-gray-500'}`}>Track your campus engagement and see where you rank in your department.</p>
                </div>
              </Reveal>
              <Reveal delay={0.2}>
                <div className={`rounded-3xl p-6 border ${dark ? 'bg-[#0e0e12] border-white/5' : 'bg-white border-gray-100 shadow-sm'}`}>
                  <BookOpen size={28} className="text-blue-500 mb-4" strokeWidth={1.5} />
                  <h4 className={`font-black text-lg mb-1 ${dark ? 'text-white' : 'text-gray-900'}`}>Academic Hub</h4>
                  <p className={`text-sm ${dark ? 'text-white/40' : 'text-gray-500'}`}>Track your daily timetable, subject attendance, and upcoming assignments effortlessly.</p>
                </div>
              </Reveal>
            </div>
          </div>
        </div>
      </section>

      {/* FINAL CTA */}
      <section className="py-44 px-6 text-center overflow-hidden relative">
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
          <div className={`w-[700px] h-[700px] rounded-full blur-3xl ${dark ? 'bg-blue-600/10' : 'bg-blue-300/20'}`} />
        </div>
        <div className="relative z-10 max-w-4xl mx-auto flex flex-col items-center gap-10">
          <Reveal>
            <p className={`text-xs font-black uppercase tracking-[0.3em] ${dark ? 'text-white/20' : 'text-gray-400'}`}>Your next chapter starts here</p>
          </Reveal>
          <Reveal delay={0.08}>
            <h2 className={`text-5xl md:text-8xl font-black leading-none tracking-tighter ${dark ? 'text-white' : 'text-gray-950'}`}>
              BEGIN YOUR<br />
              <span className="text-transparent bg-clip-text bg-gradient-to-r from-blue-500 via-sky-500 to-blue-600">
                CAMPUS LEGACY.
              </span>
            </h2>
          </Reveal>
          <Reveal delay={0.16}>
            <p className={`max-w-sm text-base leading-relaxed ${dark ? 'text-white/35' : 'text-gray-500'}`}>
              Enter your college domain and get started in under 30 seconds. No credit card. No downloads. Just your campus, connected.
            </p>
          </Reveal>
          <Reveal delay={0.22}>
            <motion.button
              whileHover={{ scale: 1.04 }} 
              whileTap={{ scale: 0.97 }}
              onClick={() => router.push('/portal')}
              className="flex items-center gap-4 bg-blue-600 hover:bg-blue-500 text-white font-black text-lg px-14 py-6 rounded-full transition-all duration-400 shadow-2xl shadow-blue-500/25 hover:shadow-blue-500/40"
            >
              Create Your Account <ArrowRight size={22} />
            </motion.button>
          </Reveal>
        </div>
      </section>

      {/* FOOTER */}
      <footer className={`border-t py-14 px-6 lg:px-16 transition-colors duration-500 ${dark ? 'border-white/[0.05]' : 'border-gray-200'}`}>
        <div className="max-w-7xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-6">
          <div className="flex items-center gap-3">
            <span className={`font-black tracking-tight ${dark ? 'text-white/50' : 'text-gray-600'}`}>Campus<span className="text-blue-600">Dex</span></span>
          </div>
          <p className={`text-xs font-bold tracking-[0.2em] uppercase ${dark ? 'text-white/20' : 'text-gray-600'}`}>&copy; 2026 CampusDex</p>
          <div className={`flex items-center gap-6 text-xs font-bold uppercase tracking-widest ${dark ? 'text-white/20 hover:[&>a]:text-white' : 'text-gray-600 hover:[&>a]:text-gray-900'}`}>
            <a href="#">Privacy</a>
            <a href="#">Terms</a>
            <a href="#">Contact</a>
          </div>
        </div>
      </footer>
    </div>
  )
}
