import { assetBase } from './site-urls'

/**
 * The live site's origin. Canonical links and share cards need absolute URLs; a staging deploy can
 * set NEXT_PUBLIC_SITE_ORIGIN so its own pages point at itself.
 */
export const siteOrigin = process.env.NEXT_PUBLIC_SITE_ORIGIN || 'https://www.driveequalsbalance.com'

const SITE_NAME = 'Drive Equals Balance'
const DEFAULT_IMAGE = { url: 'og/home.jpg', width: 1200, height: 630, alt: 'A rider on a motorcycle, filmed from the tank' }

/**
 * Metadata every page shares: the absolute base for relative URLs (origin plus any base path),
 * the favicon and home-screen icon, and a site-wide share card that pages override with pageMetadata().
 * The web app manifest comes from src/app/manifest.js.
 */
const metadataBase = new URL(assetBase, siteOrigin)

/** Absolute URL of a path relative to the site root ('' for home), keeping any base path. */
export const absoluteUrl = (path) => new URL(path, metadataBase).href

export const sharedMetadata = {
  metadataBase,
  icons: {
    icon: { url: `${assetBase}favicon-32.png`, type: 'image/png', sizes: '32x32' },
    apple: `${assetBase}apple-touch-icon.png`,
  },
  openGraph: { siteName: SITE_NAME, locale: 'en_GB', type: 'website', images: [DEFAULT_IMAGE] },
  twitter: { card: 'summary_large_image', images: [DEFAULT_IMAGE] },
}

/** Browser chrome in the tarmac background (tokens.css --tarmac); the site is dark only. */
export const sharedViewport = { themeColor: '#16181b', colorScheme: 'dark' }

/**
 * Title, description, canonical URL and share card for one public page. `path` is relative to the
 * site root with no leading slash ('' for home); `image` is a 1200×630 file in public/og/
 * (built by scripts/make-meta-images.mjs). Next replaces openGraph and twitter whole, so the
 * site-wide parts are repeated here.
 */
export function pageMetadata({ title, description, path, image = DEFAULT_IMAGE, ...rest }) {
  const url = absoluteUrl(path)
  return {
    title,
    description,
    alternates: { canonical: url },
    openGraph: { ...sharedMetadata.openGraph, title, description, url, images: [image] },
    twitter: { ...sharedMetadata.twitter, title, description, images: [image] },
    ...rest,
  }
}
