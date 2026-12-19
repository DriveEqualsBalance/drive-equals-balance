/**
 * Optional sub-path, e.g. NEXT_PUBLIC_BASE_PATH=/drive-equals-balance. Leave unset to serve from `/`.
 * The same value feeds src/lib/site-urls.js, which builds every hand-written URL (links, public/ assets).
 */
const basePath = process.env.NEXT_PUBLIC_BASE_PATH || ''

/**
 * Where the Go backend listens (backend/main.go). Locally, Next proxies /api/* to it. On Vercel,
 * vercel.json's top-level rewrite sends /api/* straight to the Go service, so this rewrite never
 * runs there; server code gets API_ORIGIN at runtime from the service binding instead.
 */
const apiOrigin = process.env.API_ORIGIN || 'http://localhost:8080'

/** @type {import('next').NextConfig} */
const nextConfig = {
  basePath,
  // Page URLs end in `/` (`/pass-plan/`), as the Vite build's folder pages did. Next's automatic
  // slash redirect is off so /api/* reaches the Go server untouched; src/proxy.js adds the slash for pages.
  trailingSlash: true,
  skipTrailingSlashRedirect: true,
  // next/image: AVIF where the browser takes it, WebP otherwise (the R1 cover went from a 432 KB JPEG).
  // Next 16 needs the quality allowlist; 75 is the default.
  images: {
    formats: ['image/avif', 'image/webp'],
    qualities: [75],
  },
  async redirects() {
    return [
      // /test-plan/ was the Pass plan's first address; keep old links and bookmarks working.
      { source: '/test-plan', destination: '/pass-plan/', permanent: true },
      { source: '/test-plan/', destination: '/pass-plan/', permanent: true },
      { source: '/test-plan/:path+', destination: '/pass-plan/:path+/', permanent: true },
      // The old password pages: signing in by link or Google replaced them all. Query strings,
      // `?next=` included, pass through to the destination unchanged.
      {
        source: '/:page(signup|forgot-password|reset-password|verify-email)/',
        destination: '/login/',
        permanent: true,
      },
    ]
  },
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
