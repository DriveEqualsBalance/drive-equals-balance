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
    <html lang="en" className={displayFont.variable}>
      <body>
        <div id="app">{children}</div>
        <ConsentBanner />
      </body>
    </html>
  )
}
