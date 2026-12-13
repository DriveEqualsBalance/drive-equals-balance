import '@/styles/members.css'
import { sharedMetadata, sharedViewport } from '@/lib/page-metadata'
import { displayFont } from '@/lib/fonts'

export const viewport = sharedViewport

export const metadata = sharedMetadata

/**
 * Root layout for /privacy/ and /terms/: statically prerendered, solid dark nav, no analytics.
 */
export default function LegalLayout({ children }) {
  return (
    // SiteNav's pre-paint script may add data-auth="in" here from the sign-in hint (this element only).
    <html lang="en" className={displayFont.variable} suppressHydrationWarning>
      <body data-nav-theme="dark">
        <div id="app">{children}</div>
      </body>
    </html>
  )
}
