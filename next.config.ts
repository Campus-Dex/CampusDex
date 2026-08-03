import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  compress: true,
  typescript: {
    ignoreBuildErrors: true,
  },
  experimental: {
    serverActions: {
      bodySizeLimit: '10mb',
    },
    // Tree-shake large barrel-import packages so routes only ship the
    // icons/helpers they actually use — smaller chunks, faster nav.
    optimizePackageImports: [
      'lucide-react',
      'framer-motion',
      'date-fns',
      'chart.js',
      'react-chartjs-2',
      'zustand',
    ],
  },
  serverExternalPackages: ['@napi-rs/canvas'],
  images: {
    formats: ['image/avif', 'image/webp'],
    minimumCacheTTL: 31536000,
    remotePatterns: [
      {
        protocol: 'https',
        hostname: 'ik.imagekit.io',
      },
    ],
  },
  env: {
    NEXT_PUBLIC_IMAGEKIT_PUBLIC_KEY: process.env.IMAGEKIT_PUBLIC_KEY,
    NEXT_PUBLIC_IMAGEKIT_URL_ENDPOINT: process.env.IMAGEKIT_URL_ENDPOINT,
  },
};

export default nextConfig;
