import SiteFooter from '@/components/SiteFooter'
import SiteNav from '@/components/SiteNav'
import TheoryDashboard from '@/components/theory/TheoryDashboard'
import { pageMetadata } from '@/lib/page-metadata'

export const metadata = pageMetadata({
  title: 'Theory test — Drive Equals Balance',
  description: 'Your motorcycle theory test practice: tests taken, topics you’re proficient in, and what to do next.',
  path: 'theory-test/',
  // Alpha: for the alpha group only, so kept out of search.
  robots: { index: false, follow: false },
})

/** /theory-test/: the theory test dashboard (Alpha). Signed in and the alpha group are checked in the browser. */
export default function TheoryTestPage() {
  return (
    <>
      <SiteNav currentPage="theory-test" theme="dark" />
      <TheoryDashboard />
      <SiteFooter currentPage="theory-test" />
    </>
  )
}
