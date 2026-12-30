/**
 * Site URLs, built from the optional NEXT_PUBLIC_BASE_PATH (see next.config.mjs).
 * This replaces the `import.meta.env.BASE_URL` boilerplate each Vite page module used to repeat.
 * Next adds basePath to its own routing and to imported images, but not to plain
 * `<a href>` or `public/` paths, so hand-written URLs come from here.
 */
const basePath = process.env.NEXT_PUBLIC_BASE_PATH || ''

/** Prefix for files in public/, e.g. `${assetBase}icons.svg`. Always ends with `/`. */
export const assetBase = `${basePath}/`

/** Home page, trailing slash. */
export const homeUrl = assetBase

/**
 * The public home page for signed-in members: `/` alone takes them to My ride (src/proxy.js).
 * Link to it with <PublicHomeLink>, which uses plain `/` for everyone else.
 */
export const publicHomeUrl = `${assetBase}?view=site`

export const r1SeriesPageUrl = `${assetBase}r1-series.html`

export const passPlanUrl = `${assetBase}pass-plan/`

/** One area of the pass plan on its own page; `id` is a report item's id. */
export const passPlanStepUrl = (id) => `${passPlanUrl}${id}/`
/** An area's quiz: /pass-plan/<item id>/quiz/ */
export const passPlanQuizUrl = (id) => `${passPlanUrl}${id}/quiz/`
/** The quiz across the whole plan. */
export const passPlanFinalQuizUrl = `${passPlanUrl}final-quiz/`

/** A members' course page: /courses/<course>/ (`course` is a key of courses in src/lib/courses.js). */
export const courseUrl = (course) => `${assetBase}courses/${course}/`
/** One lesson of a course. */
export const courseLessonUrl = (course, slug) => `${courseUrl(course)}${slug}/`
/** An area lesson's quiz. */
export const courseQuizUrl = (course, slug) => `${courseLessonUrl(course, slug)}quiz/`
/** A lesson's interactive part (a lesson with `explore`). */
export const courseExploreUrl = (course, slug) => `${courseLessonUrl(course, slug)}explore/`
/** A course's final quiz. */
export const courseFinalQuizUrl = (course) => `${courseUrl(course)}final-quiz/`

/** The practice theory test (Alpha). */
export const theoryTestUrl = `${assetBase}theory-test/`
/** The hazard perception trial clip (Alpha). */
export const hazardPerceptionUrl = `${theoryTestUrl}hazard-perception/`
/** Studying one theory test topic (Alpha), by its id (TOPIC_TITLES in src/lib/theory-test.js). */
export const theoryTopicUrl = (topic) => `${theoryTestUrl}topics/${topic}/`
/** What happens in the real theory test (Alpha). */
export const theoryExpectUrl = `${theoryTestUrl}what-to-expect/`
/** The practice theory test (Alpha); the dashboard is theoryTestUrl. */
export const theoryPracticeUrl = `${theoryTestUrl}practice/`
/** One finished practice test's result, opened on the practice page. */
export const theoryResultUrl = (id) => `${theoryPracticeUrl}?test=${encodeURIComponent(id)}`
/** A sign image from the theory test bank (public/theory/signs/). */
export const theorySignUrl = (file) => `${assetBase}theory/signs/${encodeURIComponent(file)}`

/* Member pages (src/app/(members)) and legal pages (src/app/(legal)). */
/** The one sign-in page (emailed link or Google); signing in the first time creates the account. */
export const loginUrl = `${assetBase}login/`
/** My ride: the member's home. */
export const membersUrl = `${assetBase}members/`
export const accountUrl = `${assetBase}account/`
/** Asks a member with no name on file for their first name, then goes on to `?next=`. */
export const welcomeUrl = `${assetBase}welcome/`
export const privacyUrl = `${assetBase}privacy/`
export const termsUrl = `${assetBase}terms/`

/** `/members/<slug>/` for one piece of content. */
export const contentUrl = (slug) => `${membersUrl}${encodeURIComponent(slug)}/`

/** Same-origin Go API path, e.g. `apiUrl('/api/me')`. No trailing slash (members-api.md §1). */
export const apiUrl = (path) => `${basePath}${path}`

/** `<use href>` for a symbol in public/icons.svg. */
export const iconHref = (name) => `${assetBase}icons.svg#${name}`
