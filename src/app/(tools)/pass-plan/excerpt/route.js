import { NextResponse } from 'next/server'
import { fetchExcerpt, findRef, isGovukPage, REVALIDATE_SECONDS } from '@/lib/govuk-excerpt'

/**
 * GET /pass-plan/excerpt/?item=<report item id>&ref=<index>
 * The gov.uk section behind one "Official guidance" link, as sanitised HTML for the overlay
 * (src/components/TestPlanner.jsx). Takes ids, never URLs, so it can only fetch listed refs.
 */
export async function GET(request) {
  const { searchParams } = new URL(request.url)
  const item = searchParams.get('item') ?? ''
  const index = Number(searchParams.get('ref'))
  const ref = findRef(item, index)
  if (!ref || !isGovukPage(ref.url)) {
    return NextResponse.json({ error: 'not_found' }, { status: 404 })
  }

  try {
    const excerpt = await fetchExcerpt(ref)
    return NextResponse.json(excerpt, {
      headers: {
        'Cache-Control': `public, max-age=3600, s-maxage=${REVALIDATE_SECONDS}, stale-while-revalidate=604800`,
      },
    })
  } catch (error) {
    console.error(`pass-plan excerpt ${item}[${index}]: ${error.message}`)
    return NextResponse.json({ error: 'unavailable' }, { status: 502, headers: { 'Cache-Control': 'no-store' } })
  }
}
