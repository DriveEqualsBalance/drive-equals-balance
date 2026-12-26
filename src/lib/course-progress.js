/**
 * Course progress, from the same `done` keys as the Pass Plan (src/lib/pass-plan-progress.js):
 * an area lesson's video, guidance and quiz; a video lesson's video; a text lesson's `c:<slug>`.
 * Plain functions, so the members area can count progress on the server.
 */
import { itemTasks, quizBlockers, quizKey, videoKey } from './pass-plan-progress'
import { areaModule, courseAreas, courseLessons } from './courses'
import { cbtRefsId } from './cbt-guidance'
import { reportItems, videoFor, videos } from './test-feedback-data'

/** A text lesson's key: `c:<slug>`, ticked when the lesson is opened. */
export const lessonReadKey = (lesson) => `c:${lesson.slug}`

/** The report item behind an area lesson. In the CBT course it has CBT's guidance, not the test's. */
export function lessonItem(course, lesson) {
  if (lesson.kind !== 'area') return null
  const item = reportItems[areaModule(lesson.area)].find((entry) => entry.id === lesson.area)
  if (!item) return null
  return course.module === 'cbt' ? { ...item, refsId: cbtRefsId(item.id) } : item
}

/** A video lesson's video, shaped like videoFor's. */
export function lessonVideo(lesson) {
  const video = videos[lesson.video]
  const time = video.start ? `&t=${video.start}s` : ''
  return { ...video, url: `https://www.youtube.com/watch?v=${video.id}${time}`, specific: true }
}

/**
 * A lesson's tasks, in order: for an area lesson the Pass Plan's (video, guidance, quiz); for a
 * video lesson its video; for a text lesson reading it.
 * @returns {Array<{ kind: 'video' | 'guide' | 'quiz' | 'read', key: string, title: string }>}
 */
export function lessonTasks(course, lesson) {
  if (lesson.kind === 'area') {
    const item = lessonItem(course, lesson)
    return item ? itemTasks(item, areaModule(lesson.area)) : []
  }
  if (lesson.kind === 'video') {
    const video = lessonVideo(lesson)
    return [{ kind: 'video', key: videoKey(video), title: video.title }]
  }
  return [{ kind: 'read', key: lessonReadKey(lesson), title: lesson.title }]
}

/** How many of a lesson's distinct tasks are done. */
export function lessonProgress(course, lesson, done) {
  const keys = [...new Set(lessonTasks(course, lesson).map((task) => task.key))]
  const count = keys.filter((key) => done.has(key)).length
  return { done: count, total: keys.length, complete: keys.length > 0 && count === keys.length }
}

/** What's left before an area lesson's quiz unlocks (its video and guidance), as the Pass Plan. */
export function lessonQuizBlockers(course, lesson, done) {
  const item = lessonItem(course, lesson)
  return item ? quizBlockers(item, areaModule(lesson.area), done) : []
}

/** The course's final quiz key: `q:<course id>`. */
export const courseFinalKey = (course) => quizKey(course.id)

/** The final quiz unlocks once every lesson is complete. */
export const courseFinalUnlocked = (course, done) =>
  courseLessons(course).every((lesson) => lessonProgress(course, lesson, done).complete)

/**
 * The whole course: distinct tasks done and in all (the final quiz included), and lessons complete.
 * @param {Set<string>} done
 */
export function courseProgress(course, done) {
  const keys = new Set()
  for (const lesson of courseLessons(course)) for (const task of lessonTasks(course, lesson)) keys.add(task.key)
  keys.add(courseFinalKey(course))
  const lessons = courseLessons(course)
  const complete = lessons.filter((lesson) => lessonProgress(course, lesson, done).complete).length
  const tasksDone = [...keys].filter((key) => done.has(key)).length
  return {
    done: tasksDone,
    total: keys.size,
    percent: keys.size ? Math.round((tasksDone / keys.size) * 100) : 0,
    lessons: { done: complete, total: lessons.length },
    finished: done.has(courseFinalKey(course)),
  }
}

/** The first lesson, in course order, that isn't complete; null when every lesson is. */
export const nextLesson = (course, done) =>
  courseLessons(course).find((lesson) => !lessonProgress(course, lesson, done).complete) ?? null

/** The final quiz's areas: every Pass Plan area in the course. */
export { courseAreas }

/** A video lesson or area lesson's video, for the player. */
export function lessonVideoFor(course, lesson) {
  if (lesson.kind === 'video') return lessonVideo(lesson)
  const item = lessonItem(course, lesson)
  return item ? videoFor(item, areaModule(lesson.area)) : null
}
