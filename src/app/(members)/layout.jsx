import '@/styles/members.css'
import { sharedMetadata, sharedViewport } from '@/lib/page-metadata'
import SessionKeepAlive from '@/components/members/SessionKeepAlive'
import { displayFont } from '@/lib/fonts'

export const viewport = sharedViewport

export const metadata = {
  ...sharedMetadata,
  robots: { index: false, follow: false },
}

/**
 * Root layout for the member pages (/signup/, /login/, /verify-email/, /forgot-password/,
 * /reset-password/, /members/, /account/). No analytics or any third-party script (spec §8.2).
 * Every page here reads the session through GET /api/me, so it renders per request (never
 * prerendered) and gets the per-request nonce CSP that src/proxy.js sets.
 */
export default function MembersLayout({ children }) {
  return (
    <html lang="en" className={displayFont.variable}>
      <body data-nav-theme="dark">
        <div id="app">{children}</div>
        <SessionKeepAlive />
      </body>
    </html>
  )
}
