import '@/styles/site.css'
import { sharedMetadata, sharedViewport } from '@/lib/page-metadata'
import { displayFont } from '@/lib/fonts'

export const viewport = sharedViewport

export const metadata = sharedMetadata

/**
 * Root layout for tool pages without a hero (`/test-plan/`): solid dark nav via
 * `<body data-nav-theme="dark">`, and no analytics scripts.
 */
export default function ToolsLayout({ children }) {
  return (
    <html lang="en" className={displayFont.variable}>
      <body data-nav-theme="dark">
        <div id="app">{children}</div>
      </body>
    </html>
  )
}
