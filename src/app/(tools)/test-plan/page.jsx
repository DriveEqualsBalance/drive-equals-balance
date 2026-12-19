import SiteFooter from '@/components/SiteFooter'
import SiteNav from '@/components/SiteNav'
import TestPlanner from '@/components/TestPlanner'
import { pageMetadata } from '@/lib/page-metadata'

export const metadata = pageMetadata({
  title: 'Test feedback — Drive Equals Balance',
  description: 'Turn your UK motorcycle Mod 1 or Mod 2 test report into a focused practice list.',
  path: 'test-plan/',
  // Beta: reachable by direct link and the nav. Remove noindex when it launches.
  robots: { index: false },
})

export default function TestPlanPage() {
  return (
    <>
      <SiteNav currentPage="test-plan" theme="dark" />
      <TestPlanner />
      <SiteFooter currentPage="test-plan" />
    </>
  )
}
