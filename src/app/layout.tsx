import type { Metadata, Viewport } from "next"
import { Inter } from "next/font/google"
import { ThemeProvider } from "@/providers/theme-provider"
import { Toaster } from "sonner"
import "./globals.css"

// Self-hosted via next/font — replaces the render-blocking Google Fonts
// @import that Lighthouse flagged (~850ms of blocked first paint on mobile).
const inter = Inter({
  subsets: ["latin"],
  display: "swap",
  variable: "--font-inter",
})

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "white" },
    { media: "(prefers-color-scheme: dark)", color: "#0f172a" }
  ],
  width: "device-width",
  initialScale: 1,
}

export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL || 'https://campusdex.com'),
  title: {
    default: "CampusDex",
    template: "%s | CampusDex",
  },
  description: "Connect, collaborate, and grow with your campus community through clubs, events, and gamified achievements.",
  keywords: ["campus", "student", "engagement", "clubs", "events", "social", "campusdex"],
  authors: [{ name: "Harshit Kumar", url: "https://www.linkedin.com/in/harshitkumar-ai" }],
  creator: "Harshit Kumar",
  alternates: {
    canonical: './',
  },
  verification: {
    google: process.env.NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION || "google22566c497e43de34",
  },
  openGraph: {
    title: "CampusDex",
    description: "Connect, collaborate, and grow with your campus community through clubs, events, and gamified achievements.",
    url: "https://campusdex.com",
    siteName: "CampusDex",
    locale: "en_US",
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
  },
  manifest: "/manifest.json",
  icons: {
    icon: '/icon-192x192.png',
    apple: '/apple-icon.png',
  },
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "CampusDex",
  },
}

export default function RootLayout({
  children,
}: {
  children: React.ReactNode
}) {
  const jsonLd = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'Organization',
        '@id': 'https://campusdex.com/#organization',
        'name': 'CampusDex',
        'url': 'https://campusdex.com',
        'logo': 'https://campusdex.com/icon-512x512.png',
        'founder': {
          '@type': 'Person',
          '@id': 'https://www.linkedin.com/in/harshitkumar-ai/#person',
          'name': 'Harshit Kumar',
          'url': 'https://www.linkedin.com/in/harshitkumar-ai',
          'jobTitle': 'Founder',
        },
        'sameAs': [
          'https://www.linkedin.com/company/campusdex',
          'https://www.linkedin.com/in/harshitkumar-ai',
          'https://github.com/Campus-Dex',
        ],
        'description': 'CampusDex is a modern campus engagement and networking platform connecting students, clubs, and universities in one unified ecosystem.',
      },
      {
        '@type': 'WebSite',
        '@id': 'https://campusdex.com/#website',
        'name': 'CampusDex',
        'url': 'https://campusdex.com',
        'publisher': { '@id': 'https://campusdex.com/#organization' },
      },
      {
        '@type': 'Person',
        '@id': 'https://www.linkedin.com/in/harshitkumar-ai/#person',
        'name': 'Harshit Kumar',
        'jobTitle': 'Founder',
        'url': 'https://www.linkedin.com/in/harshitkumar-ai',
        'sameAs': ['https://www.linkedin.com/in/harshitkumar-ai'],
        'worksFor': {
          '@id': 'https://campusdex.com/#organization',
        },
      },
      {
        '@type': 'WebApplication',
        '@id': 'https://campusdex.com/#webapp',
        'name': 'CampusDex',
        'url': 'https://campusdex.com',
        'applicationCategory': 'EducationalApplication',
        'operatingSystem': 'All',
        'description': 'CampusDex connects students, campus clubs, and academic institutions with event discovery, community channels, gamified achievements, and digital campus credentials.',
        'featureList': [
          'Community Building & Student Clubs',
          'Event Discovery & QR Attendance',
          'Gamified Rewards & Campus Coins',
          'Multi-Tenant Campus Portals',
        ],
      },
    ],
  }

  return (
    <html lang="en" suppressHydrationWarning className={inter.variable}>
      <head>
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
        />
      </head>
      <body className="min-h-screen antialiased">
        <ThemeProvider>
            {children}
            <Toaster
              position="bottom-right"
              toastOptions={{
                style: {
                  background: 'hsl(var(--card))',
                  color: 'hsl(var(--foreground))',
                  border: '1px solid hsl(var(--border))',
                },
              }}
            />
        </ThemeProvider>
      </body>
    </html>
  )
}
