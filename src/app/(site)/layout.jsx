import '@/styles/site.css'
import { sharedMetadata, sharedViewport } from '@/lib/page-metadata'
import { displayFont } from '@/lib/fonts'
import ConsentBanner from '@/components/ConsentBanner'

export const viewport = sharedViewport

export const metadata = sharedMetadata

/**
 * Root layout for the marketing pages (`/` and `/r1-series.html`). Only these pages can load
 * Contentsquare and Google Analytics, and only after the visitor allows it in <ConsentBanner>.
 * /test-plan/ has its own root layout without them.
 */
export default function SiteLayout({ children }) {
  return (
    // SiteNav's pre-paint script may add data-auth="in" here from the sign-in hint (this element only).
    <html lang="en" className={displayFont.variable} suppressHydrationWarning>
      <body>
        <div id="app">{children}</div>
        <ConsentBanner />
      </body>
    </html>
  )
}
