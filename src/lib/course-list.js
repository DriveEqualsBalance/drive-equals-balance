/**
 * The courses, as the nav lists them: just the names, URLs and flags, so the site nav doesn't
 * load every course's lessons. src/lib/courses.js has the courses themselves and uses these.
 */

/** @type {Array<{ key: string, title: string, beta: boolean }>} key: its URL segment (/courses/<key>/) */
export const courseList = [
  { key: 'cbt', title: 'CBT course', beta: true },
  { key: 'mod1', title: 'Module 1 course', beta: true },
  { key: 'mod2', title: 'Module 2 course', beta: true },
]

/** One course's entry, by key. */
export const courseMeta = (key) => courseList.find((course) => course.key === key)
