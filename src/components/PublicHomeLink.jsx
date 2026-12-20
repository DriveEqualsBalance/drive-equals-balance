'use client'

import { useSignedInHint } from '@/hooks/useSignedInHint'
import { homeUrl, publicHomeUrl } from '@/lib/site-urls'

/**
 * A link to the public home page, or a section of it. With a session cookie `/` goes to My ride
 * (src/proxy.js), so signed-in members get the address that skips that redirect.
 * @param {{ hash?: string } & import('react').ComponentProps<'a'>} props `hash` includes the `#`
 */
export default function PublicHomeLink({ hash = '', children, ...rest }) {
  const signedIn = useSignedInHint()
  return (
    <a href={`${signedIn ? publicHomeUrl : homeUrl}${hash}`} {...rest}>
      {children}
    </a>
  )
}
