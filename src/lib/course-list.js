/**
 * The courses, as the nav lists them: just the names, URLs and stages, so the site nav doesn't
 * load every course's lessons. src/lib/courses.js has the courses themselves and uses these.
 *
 * stage: 'beta' is open to every member, tagged Beta while it's tried out. 'alpha' is for the alpha
 * group only (Neon Auth role `alpha`, `user.alpha` from /api/me): everyone else doesn't see it in
 * the nav or on the members page, and its pages say it isn't open yet.
 */

/** @typedef {'alpha' | 'beta'} Stage */

/** @type {Array<{ key: string, title: string, stage: Stage }>} key: its URL segment (/courses/<key>/) */
export const courseList = [
  { key: 'cbt', title: 'CBT course', stage: 'beta' },
  { key: 'mod1', title: 'Module 1 course', stage: 'beta' },
  { key: 'mod2', title: 'Module 2 course', stage: 'beta' },
]

/** The theory test's stage: its dashboard, practice test, topics, hazard perception clip and what to expect. @type {Stage} */
export const THEORY_STAGE = 'beta'

/** One course's entry, by key. */
export const courseMeta = (key) => courseList.find((course) => course.key === key)

/**
 * Whether someone sees a feature at this stage. `alpha` is true for the alpha group, false for
 * everyone else and null while it isn't known yet (Alpha stays hidden until it is).
 * @param {Stage | undefined} stage
 * @param {boolean | null} alpha
 */
export const stageOpen = (stage, alpha) => stage !== 'alpha' || alpha === true

/** The courses this member sees, in the nav's order. */
export const coursesFor = (alpha) => courseList.filter((course) => stageOpen(course.stage, alpha))
