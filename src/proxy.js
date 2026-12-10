import { NextResponse } from 'next/server'

/**
 * Page URLs end in a slash: `/test-plan` → 308 `/test-plan/`, as the Vite build's folder pages did.
 * next.config.mjs sets `skipTrailingSlashRedirect` so /api/* is proxied to the Go server unchanged;
 * this adds the redirect back for pages only (the matcher skips /api, /_next and files like /r1-series.html).
 */
export function proxy(request) {
  // A plain URL (basePath included), not request.nextUrl: NextURL re-formats the path and drops the slash.
  const url = new URL(request.url)
  if (url.pathname.endsWith('/')) return NextResponse.next()
  url.pathname = `${url.pathname}/`
  return NextResponse.redirect(url, 308)
}

export const config = {
  matcher: ['/((?!api(?:/|$)|_next/|.*\\.[^/]+$).+)'],
}
