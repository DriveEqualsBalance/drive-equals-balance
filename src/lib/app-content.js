/**
 * What the phone app (the drive-equals-balance-app repo) needs from this site's content, as one
 * plain object: Pass Plan areas, courses and the theory test's words. Served as
 * /app-content/v1.json, so an edit here reaches the app without an app store update.
 *
 * Every task carries the progress key this site would tick for it, so the app never works keys out
 * and anything done in one place counts in the other. Published apps read this file: only add to
 * it, and start a v2 for anything that would break them.
 */
import { areaModule, courseAreas, courseLessons, courses } from './courses'
import { courseFinalKey, lessonItem, lessonTasks, lessonVideo } from './course-progress'
import { FINAL_QUIZ, itemTasks, quizKey } from './pass-plan-progress'
import { fullLabel, marksFor, moduleNames, passRules, reportItems, videoFor } from './test-feedback-data'
import { EXPECT_LEDE, EXPECT_SECTIONS, EXPECT_SOURCE } from './theory-expect'
import { TOPIC_INTROS, TOPIC_TITLES } from './theory-topics'

const appVideo = ({ id, start = 0, end = null, url }) => ({ id, start, end, url })

/** An area's tasks (video, guidance, quiz) as the app shows them. */
function areaTasks(item, module) {
  return itemTasks(item, module).map((task) => {
    if (task.kind === 'video') return { kind: 'video', key: task.key, title: task.title, video: appVideo(videoFor(item, module)) }
    if (task.kind === 'guide') return { kind: 'guide', key: task.key, title: task.title, from: task.from, url: task.url, ...(task.forYou ? { forYou: task.forYou } : {}) }
    return { kind: 'quiz', key: task.key, title: task.title, scope: item.id }
  })
}

function area(item, module) {
  return {
    id: item.id,
    module,
    label: fullLabel(item),
    plain: item.plain ?? fullLabel(item),
    lookingFor: item.lookingFor,
    drills: item.drills,
    common: item.common === true,
    marks: marksFor(item),
    tasks: areaTasks(item, module),
  }
}

/** An area lesson names its area, whose tasks are the lesson's; other lessons carry their own.
 *  A CBT area lesson has its own advice (`cbt`) and tasks, to show instead of the area's, which are about the tests. */
function lesson(course, entry) {
  const { slug, kind, title, summary } = entry
  const base = { slug, kind, title, summary }
  if (kind === 'area') {
    if (!entry.cbt) return { ...base, area: entry.area }
    return { ...base, area: entry.area, cbt: entry.cbt, tasks: areaTasks(lessonItem(course, entry), areaModule(entry.area)) }
  }
  const [task] = lessonTasks(course, entry)
  if (kind === 'video') {
    return { ...base, intro: entry.intro ?? '', tasks: [{ kind: 'video', key: task.key, title: task.title, video: appVideo(lessonVideo(entry)) }] }
  }
  return { ...base, body: entry.body ?? [], tasks: [{ kind: 'read', key: task.key, title: task.title }] }
}

export function appContent() {
  return {
    version: 1,
    finalQuizKey: quizKey(FINAL_QUIZ),
    modules: Object.keys(reportItems).map((id) => ({ id, title: moduleNames[id], maxRiding: passRules[id].maxRiding })),
    areas: Object.entries(reportItems).flatMap(([module, items]) => items.map((item) => area(item, module))),
    courses: Object.values(courses).map((course) => ({
      id: course.id,
      title: course.title,
      stage: course.stage,
      lede: course.lede,
      blurb: course.blurb,
      finalKey: courseFinalKey(course),
      // Sent as `set` when starting one of this course's quizzes.
      ...(course.quizSet ? { quizSet: course.quizSet } : {}),
      areas: courseAreas(course),
      lessonCount: courseLessons(course).length,
      units: course.units.map((unit) => ({
        id: unit.id,
        // The CBT course's units are the syllabus's elements: "Element B: On-site training".
        title: unit.element ? `Element ${unit.element}: ${unit.title}` : unit.title,
        lessons: unit.lessons.map((entry) => lesson(course, entry)),
      })),
    })),
    theory: {
      topics: Object.entries(TOPIC_TITLES).map(([id, title]) => ({ id, title, ...TOPIC_INTROS[id] })),
      expect: { lede: EXPECT_LEDE, sections: EXPECT_SECTIONS, source: EXPECT_SOURCE },
    },
  }
}
