import '@/style.css'
import '@/members.css'
import { sharedMetadata } from '@/lib/page-metadata'

export const metadata = sharedMetadata

/**
 * Root layout for /privacy/ and /terms/: statically prerendered, solid dark nav, no analytics.
 */
export default function LegalLayout({ children }) {
  return (
    <html lang="en">
      <body data-nav-theme="dark">
        <div id="app">{children}</div>
      </body>
    </html>
  )
}
