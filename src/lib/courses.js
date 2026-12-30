/**
 * Courses: a fixed, step-by-step route through one test, for members (/courses/<course>/).
 * Lessons on a Pass Plan area use that area's video, guidance and quiz (src/lib/test-feedback-data.js),
 * under the same progress keys, so anything done in a course counts in the Pass Plan and the other
 * way round. Plain data: no React, no browser APIs.
 *
 * Outline and decisions: docs/courses/mod1-course-outline.md and mod2-and-cbt-course-outline.md.
 */
import { courseMeta } from './course-list'
import { cbtCourse } from './courses-cbt'
import { mod2Course } from './courses-mod2'

/**
 * @typedef {object} TextSection
 * @property {string} heading
 * @property {string[]} [paragraphs]
 * @property {string[]} [list]
 */
/**
 * @typedef {object} Lesson
 * @property {string} slug its URL segment; an area lesson's is the area id
 * @property {'area' | 'video' | 'text'} kind area: a Pass Plan area (video, guidance, quiz); video: one
 *   video, done when watched; text: done once opened
 * @property {string} [area] the Pass Plan area (kind "area")
 * @property {string} [video] a key of `videos` (kind "video")
 * @property {string} title
 * @property {string} summary one line, for the course page
 * @property {string} [intro] for video lessons: what to watch for
 * @property {{ onTheDay: string[], goals: string[], before: string }} [cbt] for the CBT course's area lessons, in place
 *   of the area's own advice, which is about the tests: what happens on the day, what the learner will be able to
 *   do and how to get ready
 * @property {TextSection[]} [body] for text lessons
 * @property {{ section: string, stage: import('./course-list').Stage, title: string, summary: string }} [explore] its interactive part, at …/<slug>/explore/, on
 *   one section of the CBT syllabus (src/components/cbt/ControlsLesson.jsx). Optional: it doesn't count towards the lesson
 */
/** @typedef {{ id: string, title: string, element?: string, lessons: Lesson[] }} Unit element: the CBT course's units are the syllabus's elements, A to E */
/**
 * @typedef {object} Course
 * @property {string} id also its URL segment and its final quiz's scope (`q:<id>`)
 * @property {'mod1' | 'mod2' | 'cbt'} module what it prepares for (areas come from either module: areaModule)
 * @property {string} title
 * @property {'alpha' | 'beta'} stage Beta (every member, tagged) or Alpha (the alpha group only): src/lib/course-list.js
 * @property {string} lede
 * @property {string} blurb one or two sentences for the members page card
 * @property {'cbt'} [quizSet] which quiz questions it asks: 'cbt' leaves out the ones about the tests
 * @property {Unit[]} units
 */

/* The Unit 0 text is a first draft for Dan to check (docs/courses/mod1-course-outline.md). */
const HOW_MOD1_WORKS = [
  {
    heading: 'What happens',
    paragraphs: [
      'Module 1 is the off-road part of the motorcycle test. It takes about 20 minutes on a marked-out area at the test centre, with the examiner watching and giving instructions.',
      'You ride these exercises, in this order:',
    ],
    list: [
      'Wheeling the bike and using the stand',
      'Slalom and figure of 8',
      'Slow ride',
      'U-turn',
      'Cornering and controlled stop',
      'Cornering and emergency stop',
      'Cornering and hazard avoidance',
    ],
  },
  {
    heading: 'The speed requirement',
    paragraphs: [
      'For the emergency stop and the hazard avoidance you must be riding at 50 km/h (about 32 mph) or more when you go through the speed trap. If you’re too slow you’ll usually get a second attempt; too slow again and you won’t pass. Lessons 4.3 and 4.4 cover how to judge it.',
    ],
  },
  {
    heading: 'How it’s marked',
    paragraphs: [
      'The examiner marks faults as riding faults (minor), serious or dangerous. You pass Module 1 with 5 riding faults or fewer and no serious or dangerous faults.',
      'You’re marked from the moment you start until the end, not just during each exercise. Observations, safe pulling away and control between the exercises all count (lesson 5.1).',
    ],
  },
  {
    heading: 'After you pass',
    paragraphs: [
      'You get a pass certificate to take to your Module 2 test. Book Module 2 before your theory test certificate runs out: it lasts two years.',
    ],
  },
]

const LICENCES_AND_BIKES = [
  {
    heading: 'Three licences',
    paragraphs: [
      'Which licence you’re going for depends on your age and the bike you want to ride. You take Module 1 and Module 2 on a bike that matches it.',
    ],
    list: [
      'A1 (from 17): bikes up to 125cc and 11kW. Test on a bike of 120cc to 125cc that can reach 90 km/h.',
      'A2 (from 19): bikes up to 35kW. Test on a bike of at least 245cc and between 20kW and 35kW.',
      'A (from 24, or from 21 after two years on an A2 licence): any bike. Test on a bike of at least 595cc and 50kW, weighing at least 180kg.',
    ],
  },
  {
    heading: 'Automatic or manual',
    paragraphs: [
      'If you take the test on an automatic, your licence only lets you ride automatics in that category. Most riders take it on a manual.',
    ],
  },
  {
    heading: 'Check before you book',
    paragraphs: [
      'The exact rules for test bikes are on GOV.UK, and your training school will make sure their bike qualifies. If you’re bringing your own bike, check it before you book.',
    ],
  },
]

const BOOKING = [
  {
    heading: 'Before you can book',
    list: [
      'A provisional licence with motorcycle entitlement',
      'A valid CBT certificate',
      'A pass in the motorcycle theory test (it lasts two years)',
    ],
  },
  {
    heading: 'What to bring on the day',
    list: [
      'Your photocard driving licence',
      'Your CBT certificate',
      'Your theory test pass certificate',
      'A bike that’s legal and roadworthy, with L plates (or D plates in Wales)',
      'Proper riding kit: helmet, gloves, jacket, trousers and boots',
    ],
    paragraphs: [
      'If anything is missing, the test can be cancelled and you can lose your fee.',
    ],
  },
  {
    heading: 'When you arrive',
    paragraphs: [
      'Get there early enough to warm up and walk the pad if you can. The examiner checks your documents, then explains each exercise before you ride it. If you don’t understand an instruction, ask: they’ll explain it again.',
    ],
  },
]

/** @type {Record<string, Course>} */
export const courses = {
  mod1: {
    id: 'course-mod1',
    module: 'mod1',
    title: courseMeta('mod1').title,
    stage: courseMeta('mod1').stage,
    blurb: 'Every Module 1 exercise in test order, each with Dan’s video and a quiz.',
    lede: 'Every Module 1 exercise in test order: Dan’s video, what the examiner looks for, how to practise and a quiz for each. Do the lessons in any order.',
    units: [
      {
        id: 'start',
        title: 'Before you start',
        lessons: [
          { slug: 'how-mod1-works', kind: 'text', title: 'How Module 1 works', summary: 'The exercises, the speed requirement and how it’s marked.', body: HOW_MOD1_WORKS },
          { slug: 'licences-and-bikes', kind: 'text', title: 'Licences and test bikes', summary: 'A1, A2 or A, and the bike you need for each.', body: LICENCES_AND_BIKES },
          { slug: 'booking', kind: 'text', title: 'Booking and what to bring', summary: 'What you need before you book, and on the day.', body: BOOKING },
          {
            slug: 'nerves',
            kind: 'video',
            video: 'mod1RealTest',
            title: 'Nerves on test day',
            summary: 'Why riders who can do every exercise still fail.',
            intro: 'Francis can ride every exercise, but nerves get the better of him on the day. Watch what goes wrong and how it could have gone differently.',
          },
        ],
      },
      {
        id: 'controls',
        title: 'Know your controls',
        lessons: [
          {
            slug: 'controls',
            kind: 'video',
            video: 'controls',
            title: 'The controls',
            summary: 'Every control on a conventional motorcycle.',
            intro: 'Every control you’ll use on the test, on a 125cc bike. If you’ve done your CBT this is a refresher; watch it anyway.',
          },
          { slug: 'm1-control-throttle', kind: 'area', area: 'm1-control-throttle', title: 'Throttle', summary: 'Smooth, steady throttle at low speed.' },
          { slug: 'm1-control-clutch', kind: 'area', area: 'm1-control-clutch', title: 'Clutch and the friction point', summary: 'Controlling speed with the clutch.' },
          { slug: 'm1-control-front-brake', kind: 'area', area: 'm1-control-front-brake', title: 'Front brake', summary: 'Using the front brake gently.' },
          { slug: 'm1-control-rear-brake', kind: 'area', area: 'm1-control-rear-brake', title: 'Rear brake', summary: 'Using the rear brake at low speed.' },
          { slug: 'm1-control-balance', kind: 'area', area: 'm1-control-balance', title: 'Balance at walking pace', summary: 'Keeping your balance when you’re barely moving.' },
          {
            slug: 'gears',
            kind: 'video',
            video: 'gears',
            title: 'Gears',
            summary: 'Which gear to be in, and when to change.',
            intro: 'You’ll change gear on the circuit before the controlled stop, emergency stop and avoidance. This explains how to choose the right one.',
          },
        ],
      },
      {
        id: 'off-bike',
        title: 'Off the bike',
        lessons: [
          { slug: 'm1-stand', kind: 'area', area: 'm1-stand', title: 'Using the stand', summary: 'Getting the bike on and off its stand.' },
          { slug: 'm1-manual-handling', kind: 'area', area: 'm1-manual-handling', title: 'Manual handling', summary: 'Wheeling the bike without the engine.' },
        ],
      },
      {
        id: 'slow',
        title: 'Slow riding',
        lessons: [
          { slug: 'm1-slalom', kind: 'area', area: 'm1-slalom', title: 'Slalom', summary: 'Weaving through the cones.' },
          { slug: 'm1-figure-eight', kind: 'area', area: 'm1-figure-eight', title: 'Figure of 8', summary: 'Two circles round the cones, under control.' },
          { slug: 'm1-slow-ride', kind: 'area', area: 'm1-slow-ride', title: 'Slow ride', summary: 'Riding at walking pace in a straight line.' },
          { slug: 'm1-u-turn', kind: 'area', area: 'm1-u-turn', title: 'U-turn', summary: 'Turning in the road without touching the lines.' },
        ],
      },
      {
        id: 'speed',
        title: 'Riding at speed',
        lessons: [
          { slug: 'm1-cornering', kind: 'area', area: 'm1-cornering', title: 'The circuit and counter-steering', summary: 'How the bike actually turns.' },
          { slug: 'm1-controlled-stop', kind: 'area', area: 'm1-controlled-stop', title: 'Controlled stop', summary: 'Stopping with your front wheel in the box.' },
          { slug: 'm1-emergency-stop', kind: 'area', area: 'm1-emergency-stop', title: 'Emergency stop', summary: 'Stopping quickly and safely from 50 km/h.' },
          { slug: 'm1-avoidance', kind: 'area', area: 'm1-avoidance', title: 'Hazard avoidance', summary: 'Hitting 50 km/h and steering round the hazard.' },
        ],
      },
      {
        id: 'observations',
        title: 'Observations all the way through',
        lessons: [
          { slug: 'm1-rear-observation', kind: 'area', area: 'm1-rear-observation', title: 'Rear observation and lifesavers', summary: 'Looking behind at the right moments, every time.' },
        ],
      },
      {
        id: 'test-day',
        title: 'Test day',
        lessons: [
          {
            slug: 'sixteen-tips',
            kind: 'video',
            video: 'mod1Tips',
            title: 'The 16 tips recap',
            summary: 'Every exercise again, in six minutes.',
            intro: 'A recap of the whole test over a mock test, with tips for each exercise. Good to watch the night before.',
          },
          {
            slug: 'mock-test',
            kind: 'video',
            video: 'mod1MockArchie',
            title: 'Watch a full mock test',
            summary: 'Archie rides the whole test, with a debrief.',
            intro: 'Archie rides a full mock test after only a little training. Watch each exercise, then listen to the debrief at the end.',
          },
          {
            slug: 'spot-the-faults',
            kind: 'video',
            video: 'mod1MockZack',
            title: 'Spot the faults',
            summary: 'Watch Zack’s test and judge it yourself.',
            intro: 'Watch Zack’s mock test as if you were the examiner. Note every fault you spot, then compare your list with Dan’s debrief at 10:08.',
          },
        ],
      },
    ],
  },
  mod2: mod2Course,
  cbt: cbtCourse,
}

export const COURSE_IDS = Object.keys(courses)

/** What a unit is called before its title: "Unit 2", or "Element B" in the CBT course. */
export const unitLabel = (unit, index) => (unit.element ? `Element ${unit.element}` : `Unit ${index}`)

/** Every lesson of a course, in order, with its unit and its number ("2.1", or "B.1" in the CBT course). */
export function courseLessons(course) {
  return course.units.flatMap((unit, u) =>
    unit.lessons.map((lesson, l) => ({ ...lesson, unit, number: `${unit.element ?? u}.${l + 1}` }))
  )
}

/** One lesson by slug, or null. */
export const findLesson = (course, slug) => courseLessons(course).find((lesson) => lesson.slug === slug) ?? null

/** The module a Pass Plan area belongs to, from its id ("m1-…" or "m2-…"), so a course can mix them. */
export const areaModule = (area) => (area.startsWith('m2-') ? 'mod2' : 'mod1')

/** The Pass Plan areas a course's lessons cover (its final quiz draws from these). */
export const courseAreas = (course) =>
  courseLessons(course).flatMap((lesson) => (lesson.kind === 'area' ? [lesson.area] : []))

/** Search engines leave Alpha courses out: only the alpha group sees them (src/lib/course-list.js). */
export const courseRobots = (course) => (course.stage === 'alpha' ? { robots: { index: false, follow: false } } : {})
