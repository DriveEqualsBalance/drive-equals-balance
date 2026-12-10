import 'server-only'

import { redirect } from 'next/navigation'
import { safeNext } from '@/lib/api'
import { membersUrl } from '@/lib/site-urls'
import { getMe } from './server-api'

/** `searchParams.next` if it is a safe same-origin path, else null. */
export async function readNext(searchParams) {
  const params = (await searchParams) || {}
  return safeNext(typeof params.next === 'string' ? params.next : null)
}

/** Auth pages are for signed-out visitors: a verified member goes straight on to `next` or /members/. */
export async function redirectIfSignedIn(next) {
  const me = await getMe()
  if (me.user?.emailVerified) redirect(next || membersUrl)
  return me
}
