import SiteFooter from '@/components/SiteFooter'
import SiteNav from '@/components/SiteNav'
import TestPlanner from '@/components/TestPlanner'
import { pageMetadata } from '@/lib/page-metadata'

export const metadata = pageMetadata({
  title: 'Final quiz — Pass Plan — Drive Equals Balance',
  description: 'Questions across every area of your pass plan.',
  path: 'pass-plan/final-quiz/',
  robots: { index: false },
})

/** /pass-plan/final-quiz/: the quiz across the whole plan, once every area is done. */
export default function PassPlanFinalQuizPage() {
  return (
    <>
      <SiteNav currentPage="pass-plan" theme="dark" />
      <TestPlanner quiz="final" />
      <SiteFooter currentPage="pass-plan" />
    </>
  )
}
