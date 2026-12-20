import SiteFooter from '@/components/SiteFooter'
import SiteNav from '@/components/SiteNav'
import TestPlanner from '@/components/TestPlanner'
import { pageMetadata } from '@/lib/page-metadata'
import { fullLabel, reportItems } from '@/lib/test-feedback-data'

const allItems = Object.values(reportItems).flat()

/** One static page per report item; anything else is a 404. Whether it's in the rider's plan is checked in the browser. */
export const dynamicParams = false
export const generateStaticParams = () => allItems.map(({ id }) => ({ step: id }))

export async function generateMetadata({ params }) {
  const { step } = await params
  const item = allItems.find(({ id }) => id === step)
  return pageMetadata({
    title: `${item ? fullLabel(item) : 'Pass Plan'} — Pass Plan — Drive Equals Balance`,
    description: 'One area of your pass plan: the video, how to practise it and the official guidance.',
    path: `pass-plan/${step}/`,
    robots: { index: false },
  })
}

/** /pass-plan/<item id>/: one area of the rider's plan, using the whole screen. */
export default async function PassPlanStepPage({ params }) {
  const { step } = await params
  return (
    <>
      <SiteNav currentPage="pass-plan" theme="dark" />
      <TestPlanner stepId={step} />
      <SiteFooter currentPage="pass-plan" />
    </>
  )
}
