import SiteFooter from '@/components/SiteFooter'
import SiteNav from '@/components/SiteNav'
import WhatToExpect from '@/components/theory/WhatToExpect'
import { pageMetadata } from '@/lib/page-metadata'

export const metadata = pageMetadata({
  title: 'What to expect in the theory test — Drive Equals Balance',
  description: 'What happens in the motorcycle theory test: booking, the day, both parts, the pass marks and your result.',
  path: 'theory-test/what-to-expect/',
  // Alpha: for the alpha group only, so kept out of search.
  robots: { index: false, follow: false },
})

/** /theory-test/what-to-expect/: what happens in the real motorcycle theory test (Alpha). */
export default function WhatToExpectPage() {
  return (
    <>
      <SiteNav currentPage="theory-test" theme="dark" currentTopic="what-to-expect" />
      <WhatToExpect />
      <SiteFooter currentPage="theory-test" />
    </>
  )
}
