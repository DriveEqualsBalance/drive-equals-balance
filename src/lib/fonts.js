import { Barlow_Condensed } from 'next/font/google'

/**
 * The display face (h1–h3): Barlow Condensed 600, latin only (OFL).
 * next/font fetches it from Google Fonts at build time and serves it from this site, so visitors
 * never contact Google and the member pages' CSP (`font-src 'self'`) allows it. It also writes a
 * size-adjusted fallback face, so headings don't shift when the font arrives.
 * Exposed as --font-barlow on <html>; tokens.css builds --font-display from it.
 */
export const displayFont = Barlow_Condensed({
  weight: '600',
  subsets: ['latin'],
  display: 'swap',
  variable: '--font-barlow',
  fallback: ['Arial Narrow', 'system-ui', 'sans-serif'],
})
