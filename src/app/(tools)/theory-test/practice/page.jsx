import SiteFooter from '@/components/SiteFooter'
import SiteNav from '@/components/SiteNav'
import TheoryTest from '@/components/theory/TheoryTest'
import { pageMetadata } from '@/lib/page-metadata'

export const metadata = pageMetadata({
  title: 'Practice theory test — Drive Equals Balance',
  description: 'A practice motorcycle theory test set out like the real one: 50 questions in 57 minutes.',
  path: 'theory-test/practice/',
  // Alpha: for the alpha group only, so kept out of search.
  robots: { index: false, follow: false },
})

/**
 * /theory-test/practice/: the practice theory test (Alpha), and a finished one's result with
 * ?test=<id>. Signed in and the alpha group are checked in the browser.
 */
export default function TheoryPracticePage() {
  return (
    <>
      <SiteNav currentPage="theory-test" currentTopic="practice" theme="dark" />
      <TheoryTest />
      <SiteFooter currentPage="theory-test" />
    </>
  )
}
