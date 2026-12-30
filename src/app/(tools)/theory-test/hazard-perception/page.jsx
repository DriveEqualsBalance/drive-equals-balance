import SiteFooter from '@/components/SiteFooter'
import SiteNav from '@/components/SiteNav'
import HazardPerception from '@/components/theory/HazardPerception'
import { pageMetadata } from '@/lib/page-metadata'

export const metadata = pageMetadata({
  title: 'Hazard perception trial — Drive Equals Balance',
  description: 'A trial hazard perception clip, scored like the real motorcycle theory test.',
  path: 'theory-test/hazard-perception/',
  // Beta, for members: kept out of search until it launches, like the Pass Plan.
  robots: { index: false, follow: false },
})

/** /theory-test/hazard-perception/: one computer-made clip, played and scored like the real test. */
export default function HazardPerceptionPage() {
  return (
    <>
      <SiteNav currentPage="theory-test" theme="dark" />
      <HazardPerception />
      <SiteFooter currentPage="theory-test" />
    </>
  )
}
