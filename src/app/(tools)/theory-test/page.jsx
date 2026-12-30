import SiteFooter from '@/components/SiteFooter'
import SiteNav from '@/components/SiteNav'
import TheoryDashboard from '@/components/theory/TheoryDashboard'
import { pageMetadata } from '@/lib/page-metadata'

export const metadata = pageMetadata({
  title: 'Theory test — Drive Equals Balance',
  description: 'Your motorcycle theory test practice: tests taken, topics you’re proficient in, and what to do next.',
  path: 'theory-test/',
  // Beta, for members: kept out of search until it launches, like the Pass Plan.
  robots: { index: false, follow: false },
})

/** /theory-test/: the theory test dashboard. Signed in is checked in the browser. */
export default function TheoryTestPage() {
  return (
    <>
      <SiteNav currentPage="theory-test" theme="dark" />
      <TheoryDashboard />
      <SiteFooter currentPage="theory-test" />
    </>
  )
}
