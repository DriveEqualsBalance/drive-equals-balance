import Course from '@/components/Course'
import SiteFooter from '@/components/SiteFooter'
import SiteNav from '@/components/SiteNav'
import { COURSE_IDS, courseLessons, courseRobots, courses, findLesson } from '@/lib/courses'
import { pageMetadata } from '@/lib/page-metadata'

/** One static page per lesson with an interactive part (`explore`); anything else is a 404. */
export const dynamicParams = false
export const generateStaticParams = () =>
  COURSE_IDS.flatMap((course) =>
    courseLessons(courses[course])
      .filter(({ explore }) => explore)
      .map(({ slug }) => ({ course, lesson: slug }))
  )

export async function generateMetadata({ params }) {
  const { course, lesson } = await params
  const found = findLesson(courses[course], lesson)
  return pageMetadata({
    title: `${found.explore.title} — ${courses[course].title} — Drive Equals Balance`,
    description: found.explore.summary,
    path: `courses/${course}/${lesson}/explore/`,
    ...courseRobots(courses[course]),
    robots: { index: false },
  })
}

/** /courses/<course>/<lesson>/explore/: the lesson's interactive part, for members. */
export default async function CourseExplorePage({ params }) {
  const { course, lesson } = await params
  return (
    <>
      <SiteNav currentPage="courses" theme="dark" currentCourse={course} />
      <Course courseKey={course} view="explore" slug={lesson} />
      <SiteFooter currentPage="courses" />
    </>
  )
}
