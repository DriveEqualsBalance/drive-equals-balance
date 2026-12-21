import Course from '@/components/Course'
import SiteFooter from '@/components/SiteFooter'
import SiteNav from '@/components/SiteNav'
import { COURSE_IDS, courseLessons, courseRobots, courses, findLesson } from '@/lib/courses'
import { pageMetadata } from '@/lib/page-metadata'

/** One static quiz page per lesson that has a quiz (a Pass Plan area); anything else is a 404. */
export const dynamicParams = false
export const generateStaticParams = () =>
  COURSE_IDS.flatMap((course) =>
    courseLessons(courses[course])
      .filter(({ kind }) => kind === 'area')
      .map(({ slug }) => ({ course, lesson: slug }))
  )

export async function generateMetadata({ params }) {
  const { course, lesson } = await params
  const found = findLesson(courses[course], lesson)
  return pageMetadata({
    title: `Quiz: ${found.title} — ${courses[course].title} — Drive Equals Balance`,
    description: 'Ten questions on one lesson of the course.',
    path: `courses/${course}/${lesson}/quiz/`,
    ...courseRobots(courses[course]),
    robots: { index: false },
  })
}

/** /courses/<course>/<lesson>/quiz/: the lesson's quiz, shared with the Pass Plan area. */
export default async function CourseQuizPage({ params }) {
  const { course, lesson } = await params
  return (
    <>
      <SiteNav currentPage="courses" theme="dark" currentCourse={course} />
      <Course courseKey={course} view="quiz" slug={lesson} />
      <SiteFooter currentPage="courses" />
    </>
  )
}
