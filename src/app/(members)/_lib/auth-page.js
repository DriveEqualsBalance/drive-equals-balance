import 'server-only'

import { redirect } from 'next/navigation'
import { safeNext, signInReturnPath } from '@/lib/api'
import { membersUrl } from '@/lib/site-urls'
import { getMe } from './server-api'

/**
 * `searchParams.next` if it is somewhere sign-in may return to (a same-origin path outside
 * Neon Auth's `/auth/` handler, see signInReturnPath), else null.
 */
export async function readNext(searchParams) {
  const params = (await searchParams) || {}
  const safe = safeNext(typeof params.next === 'string' ? params.next : null)
  return safe && signInReturnPath(safe) === safe ? safe : null
}

/** The sign-in page is for signed-out visitors: a member goes straight on to `next` or /members/. */
export async function redirectIfSignedIn(next) {
  const me = await getMe()
  if (me.user) redirect(next || membersUrl)
  return me
}
