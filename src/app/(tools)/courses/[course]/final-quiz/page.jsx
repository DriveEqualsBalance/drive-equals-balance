import Course from '@/components/Course'
import SiteFooter from '@/components/SiteFooter'
import SiteNav from '@/components/SiteNav'
import { COURSE_IDS, courseRobots, courses } from '@/lib/courses'
import { pageMetadata } from '@/lib/page-metadata'

export const dynamicParams = false
export const generateStaticParams = () => COURSE_IDS.map((course) => ({ course }))

export async function generateMetadata({ params }) {
  const { course } = await params
  return pageMetadata({
    title: `Final quiz — ${courses[course].title} — Drive Equals Balance`,
    description: 'Questions across every lesson of the course.',
    path: `courses/${course}/final-quiz/`,
    ...courseRobots(courses[course]),
    robots: { index: false },
  })
}

/** /courses/<course>/final-quiz/: the quiz across the whole course, once every lesson is done. */
export default async function CourseFinalQuizPage({ params }) {
  const { course } = await params
  return (
    <>
      <SiteNav currentPage="courses" theme="dark" currentCourse={course} />
      <Course courseKey={course} view="final" />
      <SiteFooter currentPage="courses" />
    </>
  )
}
