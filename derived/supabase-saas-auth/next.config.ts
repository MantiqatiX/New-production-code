import type { NextConfig } from 'next'

const nextConfig: NextConfig = {
  experimental: {
    // Keep the email renderer on the server, outside browser bundles.
    serverComponentsExternalPackages: ['react-email'],
  },
  images: {
    remotePatterns: [
      { protocol: 'https', hostname: '*.supabase.co' },
      { protocol: 'https', hostname: 'eu.ui-avatars.com' },
      { protocol: 'https', hostname: 'lh3.googleusercontent.com' },
    ],
  },
}

export default nextConfig
