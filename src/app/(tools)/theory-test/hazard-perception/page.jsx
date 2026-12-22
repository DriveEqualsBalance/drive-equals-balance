import SiteFooter from '@/components/SiteFooter'
import SiteNav from '@/components/SiteNav'
import HazardPerception from '@/components/theory/HazardPerception'
import { pageMetadata } from '@/lib/page-metadata'

export const metadata = pageMetadata({
  title: 'Hazard perception trial — Drive Equals Balance',
  description: 'A trial hazard perception clip, scored like the real motorcycle theory test.',
  path: 'theory-test/hazard-perception/',
  // Alpha: for the alpha group only, so kept out of search.
  robots: { index: false, follow: false },
})

/** /theory-test/hazard-perception/: one computer-made clip, played and scored like the real test (Alpha). */
export default function HazardPerceptionPage() {
  return (
    <>
      <SiteNav currentPage="theory-test" theme="dark" />
      <HazardPerception />
      <SiteFooter currentPage="theory-test" />
    </>
  )
}
