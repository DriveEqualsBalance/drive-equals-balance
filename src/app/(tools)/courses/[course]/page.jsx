import Course from '@/components/Course'
import SiteFooter from '@/components/SiteFooter'
import SiteNav from '@/components/SiteNav'
import { COURSE_IDS, courseRobots, courses } from '@/lib/courses'
import { pageMetadata } from '@/lib/page-metadata'

/** One static page per course; anything else is a 404. Signed in or not is checked in the browser. */
export const dynamicParams = false
export const generateStaticParams = () => COURSE_IDS.map((course) => ({ course }))

export async function generateMetadata({ params }) {
  const { course } = await params
  return pageMetadata({
    title: `${courses[course].title} — Drive Equals Balance`,
    description: courses[course].lede,
    path: `courses/${course}/`,
    ...courseRobots(courses[course]),
  })
}

/** /courses/<course>/: the course outline, and signed in, progress and what to do next. */
export default async function CoursePage({ params }) {
  const { course } = await params
  return (
    <>
      <SiteNav currentPage="courses" theme="dark" currentCourse={course} />
      <Course courseKey={course} view="overview" />
      <SiteFooter currentPage="courses" />
    </>
  )
}
