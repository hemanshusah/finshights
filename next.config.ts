import type { NextConfig } from 'next'

const nextConfig: NextConfig = {
  // Enforce strict mode for React
  reactStrictMode: true,

  // API routes use Node.js runtime for crypto
  experimental: {
    serverComponentsExternalPackages: ['xero-node'],
  },
}

export default nextConfig
