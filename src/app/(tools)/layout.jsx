import '@/styles/site.css'
import { sharedMetadata } from '@/lib/page-metadata'

export const metadata = sharedMetadata

/**
 * Root layout for tool pages without a hero (`/test-plan/`): solid dark nav via
 * `<body data-nav-theme="dark">`, and no analytics scripts.
 */
export default function ToolsLayout({ children }) {
  return (
    <html lang="en">
      <body data-nav-theme="dark">
        <div id="app">{children}</div>
      </body>
    </html>
  )
}
