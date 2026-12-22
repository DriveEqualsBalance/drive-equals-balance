import SiteFooter from '@/components/SiteFooter'
import SiteNav from '@/components/SiteNav'
import TheoryTest from '@/components/theory/TheoryTest'
import { pageMetadata } from '@/lib/page-metadata'

export const metadata = pageMetadata({
  title: 'Practice theory test — Drive Equals Balance',
  description: 'A practice motorcycle theory test set out like the real one: 50 questions in 57 minutes.',
  path: 'theory-test/',
  // Alpha: for the alpha group only, so kept out of search.
  robots: { index: false, follow: false },
})

/** /theory-test/: the practice theory test (Alpha). Signed in and the alpha group are checked in the browser. */
export default function TheoryTestPage() {
  return (
    <>
      <SiteNav currentPage="theory-test" theme="dark" />
      <TheoryTest />
      <SiteFooter currentPage="theory-test" />
    </>
  )
}
