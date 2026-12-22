import SiteFooter from '@/components/SiteFooter'
import SiteNav from '@/components/SiteNav'
import TheoryStudy from '@/components/theory/TheoryStudy'
import { pageMetadata } from '@/lib/page-metadata'
import { TOPIC_IDS, TOPIC_TITLES } from '@/lib/theory-topics'

/** One static page per theory test topic; anything else is a 404. Alpha is checked in the browser. */
export const dynamicParams = false
export const generateStaticParams = () => TOPIC_IDS.map((topic) => ({ topic }))

export async function generateMetadata({ params }) {
  const { topic } = await params
  return pageMetadata({
    title: `Study ${TOPIC_TITLES[topic]} — Theory test — Drive Equals Balance`,
    description: `Every motorcycle theory test practice question on ${TOPIC_TITLES[topic].toLowerCase()}, with the answer and why after each.`,
    path: `theory-test/topics/${topic}/`,
    // Alpha: for the alpha group only, so kept out of search.
    robots: { index: false, follow: false },
  })
}

/** /theory-test/topics/<topic>/: study one theory test topic, with the answer after each question (Alpha). */
export default async function TheoryTopicPage({ params }) {
  const { topic } = await params
  return (
    <>
      <SiteNav currentPage="theory-test" theme="dark" currentTopic={topic} />
      <TheoryStudy topic={topic} />
      <SiteFooter currentPage="theory-test" />
    </>
  )
}
