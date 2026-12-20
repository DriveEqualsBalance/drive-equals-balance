import SiteFooter from '@/components/SiteFooter'
import SiteNav from '@/components/SiteNav'
import TestPlanner from '@/components/TestPlanner'
import { pageMetadata } from '@/lib/page-metadata'
import { fullLabel, reportItems } from '@/lib/test-feedback-data'

const allItems = Object.values(reportItems).flat()

/** One static quiz page per report item; anything else is a 404. Whether it's unlocked is checked in the browser. */
export const dynamicParams = false
export const generateStaticParams = () => allItems.map(({ id }) => ({ step: id }))

export async function generateMetadata({ params }) {
  const { step } = await params
  const item = allItems.find(({ id }) => id === step)
  return pageMetadata({
    title: `Quiz: ${item ? fullLabel(item) : 'Pass Plan'} — Pass Plan — Drive Equals Balance`,
    description: 'Ten questions on one area of your pass plan.',
    path: `pass-plan/${step}/quiz/`,
    robots: { index: false },
  })
}

/** /pass-plan/<item id>/quiz/: the quiz for one area of the rider's plan. */
export default async function PassPlanQuizPage({ params }) {
  const { step } = await params
  return (
    <>
      <SiteNav currentPage="pass-plan" theme="dark" />
      <TestPlanner stepId={step} quiz="area" />
      <SiteFooter currentPage="pass-plan" />
    </>
  )
}
