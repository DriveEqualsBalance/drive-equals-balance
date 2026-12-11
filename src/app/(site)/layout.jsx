import '@/styles/site.css'
import { sharedMetadata, sharedViewport } from '@/lib/page-metadata'
import { displayFont } from '@/lib/fonts'

export const viewport = sharedViewport

export const metadata = sharedMetadata

const GA_MEASUREMENT_ID = 'G-BYXXKSFK7M'

/**
 * Root layout for the marketing pages (`/` and `/r1-series.html`).
 * Only these pages load Contentsquare and Google Analytics; /test-plan/ has its own root layout without them.
 */
export default function SiteLayout({ children }) {
  return (
    <html lang="en" className={displayFont.variable}>
      <head>
        <script async src="https://t.contentsquare.net/uxa/c73a54caab0bd.js"></script>
        {/* Google tag (gtag.js) */}
        <script async src={`https://www.googletagmanager.com/gtag/js?id=${GA_MEASUREMENT_ID}`}></script>
        <script
          dangerouslySetInnerHTML={{
            __html: `window.dataLayer = window.dataLayer || [];
function gtag(){dataLayer.push(arguments);}
gtag('js', new Date());
gtag('config', '${GA_MEASUREMENT_ID}');`,
          }}
        />
      </head>
      <body>
        <div id="app">{children}</div>
      </body>
    </html>
  )
}
