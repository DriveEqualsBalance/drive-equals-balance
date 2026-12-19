import SiteFooter from '@/components/SiteFooter'
import SiteNav from '@/components/SiteNav'
import TestPlanner from '@/components/TestPlanner'
import { pageMetadata } from '@/lib/page-metadata'

export const metadata = pageMetadata({
  title: 'Pass Plan — Drive Equals Balance',
  description: 'Turn your UK motorcycle Mod 1 or Mod 2 test report into a focused practice list.',
  path: 'pass-plan/',
  // Beta: reachable by direct link and the nav. Remove noindex when it launches.
  robots: { index: false },
})

export default function PassPlanPage() {
  return (
    <>
      <SiteNav currentPage="pass-plan" theme="dark" />
      <TestPlanner />
      <SiteFooter currentPage="pass-plan" />
    </>
  )
}
