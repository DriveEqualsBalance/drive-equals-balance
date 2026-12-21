import Course from '@/components/Course'
import SiteFooter from '@/components/SiteFooter'
import SiteNav from '@/components/SiteNav'
import { COURSE_IDS, courseLessons, courseRobots, courses, findLesson } from '@/lib/courses'
import { pageMetadata } from '@/lib/page-metadata'

/** One static page per lesson; anything else is a 404. */
export const dynamicParams = false
export const generateStaticParams = () =>
  COURSE_IDS.flatMap((course) => courseLessons(courses[course]).map(({ slug }) => ({ course, lesson: slug })))

export async function generateMetadata({ params }) {
  const { course, lesson } = await params
  const found = findLesson(courses[course], lesson)
  return pageMetadata({
    title: `${found.title} — ${courses[course].title} — Drive Equals Balance`,
    description: found.summary,
    path: `courses/${course}/${lesson}/`,
    ...courseRobots(courses[course]),
    robots: { index: false },
  })
}

/** /courses/<course>/<lesson>/: one lesson, for members. */
export default async function CourseLessonPage({ params }) {
  const { course, lesson } = await params
  return (
    <>
      <SiteNav currentPage="courses" theme="dark" currentCourse={course} />
      <Course courseKey={course} view="lesson" slug={lesson} />
      <SiteFooter currentPage="courses" />
    </>
  )
}
