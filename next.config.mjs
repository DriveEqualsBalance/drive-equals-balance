/**
 * Optional sub-path, e.g. NEXT_PUBLIC_BASE_PATH=/drive-equals-balance. Leave unset to serve from `/`.
 * The same value feeds src/lib/site-urls.js, which builds every hand-written URL (links, public/ assets).
 */
const basePath = process.env.NEXT_PUBLIC_BASE_PATH || ''

/** Where the Go backend listens (backend/main.go). Next proxies /api/* to it. */
const apiOrigin = process.env.API_ORIGIN || 'http://localhost:8080'

/** @type {import('next').NextConfig} */
const nextConfig = {
  basePath,
  // Page URLs end in `/` (`/test-plan/`), as the Vite build's folder pages did. Next's automatic
  // slash redirect is off so /api/* reaches the Go server untouched; src/proxy.js adds the slash for pages.
  trailingSlash: true,
  skipTrailingSlashRedirect: true,
  async rewrites() {
    return {
      beforeFiles: [
        // Keep the historic URL of the Project R1 page.
        { source: '/r1-series.html', destination: '/r1-series/' },
      ],
      afterFiles: [
        { source: '/api/:path*', destination: `${apiOrigin}/api/:path*` },
      ],
    }
  },
}

export default nextConfig
