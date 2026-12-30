'use client'

import { useCallback, useEffect, useState } from 'react'
import dynamic from 'next/dynamic'
import DoneMark from '@/components/DoneMark'
import { GuidanceAttribution, SourceDialog, SourceLinks, refsFor } from '@/components/PlanGuidance'
import PlanQuiz from '@/components/PlanQuiz'
import { StepVideo } from '@/components/PlanStep'
import StageBadge from '@/components/StageBadge'
import usePlanState from '@/components/usePlanState'
import { useAlpha } from '@/hooks/useAlpha'
import { coursesFor, stageOpen } from '@/lib/course-list'
import { loginRedirectUrl } from '@/lib/api'
import {
  courseFinalKey,
  courseFinalUnlocked,
  courseProgress,
  lessonItem,
  lessonProgress,
  lessonQuizBlockers,
  lessonReadKey,
  lessonVideoFor,
  nextLesson,
} from '@/lib/course-progress'
import { courseAreas, courseLessons, courses, findLesson, unitLabel } from '@/lib/courses'
import { FINAL_QUIZ, guideKey, quizKey, videoKey } from '@/lib/pass-plan-progress'
import { AREA_QUIZ_SIZE, finalQuizSize, passMark } from '@/lib/pass-plan-quiz'
import { courseExploreUrl, courseFinalQuizUrl, courseLessonUrl, courseQuizUrl, courseUrl, membersUrl } from '@/lib/site-urls'
import { itemRefs, sources } from '@/lib/test-feedback-sources'

// Only the pages that show it load it, with its drawings and teaching text.
const ControlsLesson = dynamic(() => import('@/components/cbt/ControlsLesson'))

const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`

const SYNC_ERROR = 'Couldn’t save to your account just now. Your progress is still saved in this browser.'

/** "Video", "3 guides", "Quiz": what a lesson involves. */
function lessonKindLine(course, lesson) {
  if (lesson.kind === 'text') return 'Read'
  if (lesson.kind === 'video') return 'Video'
  const guides = refsFor(lessonItem(course, lesson) ?? { id: '' }).length
  return ['Video', guides ? plural(guides, 'guide') : '', 'Quiz'].filter(Boolean).join(' · ')
}

/** Signed out: what the course is, and the buttons to sign up or in (members only). */
function CourseGate({ courseKey, next, children }) {
  const href = loginRedirectUrl(next ?? courseUrl(courseKey))
  return (
    <div className="plan-gate course-gate">
      {children}
      <div className="results-actions">
        <a className="button button--primary" href={href}>
          Sign up free
        </a>
        <a className="button button--secondary" href={href}>
          Sign in
        </a>
      </div>
    </div>
  )
}

/**
 * An Alpha course (or the theory test, with its own `title`) for someone outside the alpha group
 * (or signed out): it isn't shown anywhere
 * else, so a link to it just says it isn't open yet, and points members to My Ride and everyone
 * else to the first open course.
 */
export function NotOpen({ signedIn, title = 'This course isn’t open yet' }) {
  const open = coursesFor(false)[0]
  return (
    <main className="feedback-page plan-step" id="main" tabIndex={-1} aria-labelledby="step-title">
      <div className="plan-step__inner">
        <div className="plan-gate course-gate">
          <h1 id="step-title">{title}</h1>
          <p className="plan-gate__lede">
            It’s still being tried out.{' '}
            {signedIn ? 'Your Pass Plan and the open courses are on My Ride.' : `The ${open.title} is open to members now.`}
          </p>
          <div className="results-actions">
            <a className="button button--primary" href={signedIn ? membersUrl : courseUrl(open.key)}>
              {signedIn ? 'Go to My Ride' : `See the ${open.title}`}
            </a>
          </div>
        </div>
      </div>
    </main>
  )
}

/** A signed-in member on a lesson of a course they haven't started: start it here to open the lesson. */
function StartGate({ course, courseKey, title, done, onStart, starting }) {
  const progress = courseProgress(course, done)
  return (
    <div className="plan-gate course-gate">
      <h1 id="step-title">{title}</h1>
      <p className="plan-gate__lede">
        This lesson is part of the {course.title}. Start the course to open its lessons.
        {progress.lessons.done
          ? ` You’ve already done ${progress.lessons.done} of its ${progress.lessons.total} lessons in your Pass Plan or another course, and they count here.`
          : ''}
      </p>
      <div className="results-actions">
        <button type="button" className="button button--primary" onClick={onStart} disabled={starting}>
          {starting ? 'Starting…' : 'Start the course'}
        </button>
        <a className="button button--secondary" href={courseUrl(courseKey)}>
          See the course
        </a>
      </div>
    </div>
  )
}

/**
 * The lessons of each unit, as rows. Signed in, each shows its progress (shared with the Pass Plan
 * and other courses); the rows open the lessons only once the member has started the course.
 */
function CourseUnits({ course, courseKey, done, signedIn, started }) {
  const open = signedIn && started
  const finalDone = done.has(courseFinalKey(course))
  const finalOpen = courseFinalUnlocked(course, done)
  const lessons = courseLessons(course)
  return (
    <div className="course-units">
      {course.units.map((unit, u) => (
        <section className="course-unit" key={unit.id} aria-labelledby={`unit-${unit.id}`}>
          <h2 className="course-unit__title" id={`unit-${unit.id}`}>
            <span className="course-unit__num">{unitLabel(unit, u)}</span> {unit.title}
          </h2>
          <ol className="plan-list course-list">
            {lessons
              .filter((lesson) => lesson.unit.id === unit.id)
              .map((lesson) => {
                const progress = lessonProgress(course, lesson, done)
                const inner = (
                  <>
                    <span className="plan-row__num course-row__num" aria-hidden="true">
                      {lesson.number}
                    </span>
                    <span className="plan-row__main">
                      <span className="plan-row__title">{lesson.title}</span>
                      <span className="plan-row__plain">{lesson.summary}</span>
                    </span>
                    <span className="plan-row__badges course-row__kind">{lessonKindLine(course, lesson)}</span>
                    {signedIn ? (
                      <span className="plan-row__progress">
                        {progress.complete ? (
                          <DoneMark label="Done" />
                        ) : progress.total > 1 ? (
                          <>
                            <span>
                              {progress.done} of {progress.total} done
                            </span>
                            <progress
                              className="plan-row__bar"
                              max={progress.total}
                              value={progress.done}
                              aria-hidden="true"
                            ></progress>
                          </>
                        ) : null}
                      </span>
                    ) : null}
                  </>
                )
                return (
                  <li className={`plan-row${signedIn && progress.complete ? ' plan-row--done' : ''}`} key={lesson.slug}>
                    {open ? (
                      <a className="plan-row__link" id={`lesson-${lesson.slug}`} href={courseLessonUrl(courseKey, lesson.slug)}>
                        {inner}
                        <span className="plan-row__chevron" aria-hidden="true">
                          ›
                        </span>
                      </a>
                    ) : (
                      <div className="plan-row__link course-row--static" id={`lesson-${lesson.slug}`}>
                        {inner}
                      </div>
                    )}
                  </li>
                )
              })}
          </ol>
        </section>
      ))}
      <section className="course-unit" aria-labelledby="unit-final">
        <h2 className="course-unit__title" id="unit-final">
          Final quiz
        </h2>
        <div className={`plan-step__quiz${finalDone ? ' plan-step__quiz--passed' : ''}`}>
          <div className="plan-step__quiz-text">
            <p>
              {finalQuizSize(courseAreas(course).length)} questions across the whole course. You pass with{' '}
              {passMark(finalQuizSize(courseAreas(course).length))} or more right
              {open ? (finalOpen ? '.' : ', once every lesson is done.') : ', and get a badge on your members page.'}
            </p>
          </div>
          {!signedIn ? null : !started ? (
            <span className="plan-step__quiz-lock">{finalDone ? 'Passed' : 'Start the course to take it'}</span>
          ) : finalDone ? (
            <a className="button button--secondary" href={courseFinalQuizUrl(courseKey)}>
              Take it again
            </a>
          ) : finalOpen ? (
            <a className="button button--primary" href={courseFinalQuizUrl(courseKey)}>
              Take the final quiz
            </a>
          ) : (
            <span className="plan-step__quiz-lock">Locked · {plural(lessons.length - courseProgress(course, done).lessons.done, 'lesson')} to go</span>
          )}
        </div>
      </section>
    </div>
  )
}

/** The course's progress bar and the next lesson to do. */
function CourseProgress({ course, courseKey, done, result, sync, started, onStart, starting }) {
  const progress = courseProgress(course, done)
  const next = nextLesson(course, done)
  return (
    <div className="course-progress">
      <div className="plan-progress">
        <p className="plan-progress__headline">
          <strong className="plan-progress__percent">{progress.percent}% done</strong>
          <span className="plan-progress__of">
            {progress.lessons.done} of {progress.lessons.total} lessons
          </span>
        </p>
        <progress className="plan-progress__bar" max={progress.total} value={progress.done} aria-label="Your progress through this course">
          {progress.percent}%
        </progress>
        <p className="plan-progress__hint">
          {started
            ? 'Videos count once you’ve watched them to the end, and reading once you’ve opened it. Anything you do in your Pass Plan counts here too.'
            : progress.done
              ? 'You haven’t started this course yet. This is what you’ve already done in your Pass Plan, and it counts here.'
              : 'You haven’t started this course yet. Anything you do in your Pass Plan counts here too.'}
        </p>
        {sync === 'error' ? (
          <p className="plan-progress__sync plan-progress__sync--error" role="status">
            {SYNC_ERROR}
          </p>
        ) : null}
      </div>
      {!started ? (
        <div className="carry-on">
          <p className="carry-on__kicker">Ready when you are</p>
          <h2 className="carry-on__title">Start the {course.title}</h2>
          <p className="carry-on__text">
            {progress.lessons.done
              ? `${plural(progress.lessons.done, 'lesson')} already done from your Pass Plan. Start the course and we’ll take you through the rest in order.`
              : `${plural(progress.lessons.total, 'lesson')} in order. Start the course and we’ll take you through them, one at a time.`}
          </p>
          <button type="button" className="button button--primary carry-on__button" onClick={onStart} disabled={starting}>
            {starting ? 'Starting…' : 'Start the course'}
          </button>
        </div>
      ) : progress.finished ? (
        <div className="carry-on carry-on--done">
          <h2 className="carry-on__title">Course complete</h2>
          <p className="carry-on__text">
            You passed the final quiz{result ? ` with ${result.score} of ${result.total}` : ''}. Your badge is on your
            members page. Keep practising the drills before your test.
          </p>
        </div>
      ) : next ? (
        <div className="carry-on">
          <p className="carry-on__kicker">Carry on</p>
          <h2 className="carry-on__title">
            {next.number}. {next.title}
          </h2>
          <p className="carry-on__text">{next.summary}</p>
          <a className="button button--primary carry-on__button" href={courseLessonUrl(courseKey, next.slug)}>
            Carry on
            <span className="visually-hidden"> with {next.title}</span>
          </a>
        </div>
      ) : (
        <div className="carry-on">
          <p className="carry-on__kicker">Last step</p>
          <h2 className="carry-on__title">Final quiz</h2>
          <p className="carry-on__text">Every lesson is done. Pass the final quiz to finish the course.</p>
          <a className="button button--primary carry-on__button" href={courseFinalQuizUrl(courseKey)}>
            Take the final quiz
          </a>
        </div>
      )}
    </div>
  )
}

/** A lesson's quiz band: locked until its video and guidance are done (as the Pass Plan's). */
function LessonQuizBand({ course, courseKey, lesson, done, result }) {
  const blockers = lessonQuizBlockers(course, lesson, done)
  const passed = done.has(quizKey(lesson.area))
  const href = courseQuizUrl(courseKey, lesson.slug)
  const needsVideo = blockers.some((task) => task.kind === 'video')
  const needsGuides = blockers.some((task) => task.kind === 'guide')
  return (
    <section className={`plan-step__quiz${passed ? ' plan-step__quiz--passed' : ''}`} aria-labelledby="step-quiz">
      <div className="plan-step__quiz-text">
        <h2 id="step-quiz">Quiz</h2>
        {passed ? (
          <p>
            <DoneMark label="Passed" /> Your best: {result ? `${result.score} of ${result.total}` : 'passed'}.
          </p>
        ) : blockers.length ? (
          <p>
            {AREA_QUIZ_SIZE} questions on this lesson. It unlocks when you’ve {needsVideo ? 'watched the video' : ''}
            {needsVideo && needsGuides ? ' and ' : ''}
            {needsGuides ? 'opened all the official guidance' : ''}.
          </p>
        ) : (
          <p>
            {AREA_QUIZ_SIZE} questions on this lesson. You pass with {passMark(AREA_QUIZ_SIZE)} or more right.
            {result ? ` Your best so far: ${result.score} of ${result.total}.` : ''}
          </p>
        )}
      </div>
      {passed ? (
        <a className="button button--secondary" href={href}>
          Take it again
        </a>
      ) : blockers.length ? (
        <span className="plan-step__quiz-lock">Locked · {blockers.length} to go</span>
      ) : (
        <a className="button button--primary" href={href}>
          {result ? 'Try the quiz again' : 'Take the quiz'}
        </a>
      )}
    </section>
  )
}

/** The lesson page's header: back to the course, where it sits, its title and progress. */
function LessonHead({ course, courseKey, lesson, done, quiz }) {
  const progress = lessonProgress(course, lesson, done)
  return (
    <header className="plan-step__head">
      <a
        className="link plan-step__back"
        href={quiz ? courseLessonUrl(courseKey, lesson.slug) : `${courseUrl(courseKey)}#lesson-${lesson.slug}`}
      >
        <span aria-hidden="true">← </span>
        {quiz ? lesson.title : course.title}
      </a>
      <p className="plan-step__count">
        {course.title} · Lesson {lesson.number} · {lesson.unit.element ? `Element ${lesson.unit.element}: ` : ''}
        {lesson.unit.title}
        {quiz ? ' · Quiz' : ''}
      </p>
      <h1 id="step-title">{quiz ? `Quiz: ${lesson.title}` : lesson.title}</h1>
      {quiz ? null : (
        <div className="plan-step__meta">
          {progress.complete ? (
            <DoneMark label="Done" />
          ) : progress.total > 1 ? (
            <span>
              {progress.done} of {progress.total} done
            </span>
          ) : null}
        </div>
      )}
    </header>
  )
}

/** Links to the lessons before and after this one. */
function LessonNav({ course, courseKey, lesson, done }) {
  const lessons = courseLessons(course)
  const index = lessons.findIndex((l) => l.slug === lesson.slug)
  const previous = lessons[index - 1]
  const next = lessons[index + 1]
  return (
    <nav className="plan-step__nav" aria-label="Lessons in this course">
      {previous ? (
        <a className="button button--secondary" href={courseLessonUrl(courseKey, previous.slug)} rel="prev">
          Previous: {previous.title}
        </a>
      ) : null}
      {next ? (
        <a className="button button--primary" href={courseLessonUrl(courseKey, next.slug)} rel="next">
          Next: {next.title}
        </a>
      ) : courseFinalUnlocked(course, done) ? (
        <a className="button button--primary" href={courseFinalQuizUrl(courseKey)}>
          Take the final quiz
        </a>
      ) : (
        <a className="button button--primary" href={courseUrl(courseKey)}>
          Back to the course
        </a>
      )}
    </nav>
  )
}

/** A CBT lesson's advice: what happens on the day, what to be able to do and how to get ready. */
function CbtAdvice({ onTheDay, goals, before }) {
  return (
    <>
      <section aria-labelledby="step-on-cbt">
        <h2 id="step-on-cbt">On your CBT</h2>
        {onTheDay.map((paragraph) => (
          <p key={paragraph}>{paragraph}</p>
        ))}
      </section>
      <section aria-labelledby="step-goals">
        <h2 id="step-goals">What you’ll learn to do</h2>
        <ul>
          {goals.map((goal) => (
            <li key={goal}>{goal}</li>
          ))}
        </ul>
      </section>
      <section aria-labelledby="step-before">
        <h2 id="step-before">Before the day</h2>
        <p>{before}</p>
      </section>
    </>
  )
}

/** The way into a lesson's interactive part. It has its own progress and isn't needed to finish the lesson. */
function ExploreBand({ courseKey, lesson }) {
  return (
    <section className="plan-step__quiz" aria-labelledby="step-explore">
      <div className="plan-step__quiz-text">
        <h2 id="step-explore">{lesson.explore.title}</h2>
        <p>{lesson.explore.summary}</p>
      </div>
      <a className="button button--primary" href={courseExploreUrl(courseKey, lesson.slug)}>
        Try it
      </a>
    </section>
  )
}

/** A lesson's interactive part, on its own page. */
function ExplorePage({ course, courseKey, lesson }) {
  return (
    <>
      <header className="plan-step__head">
        <a className="link plan-step__back" href={courseLessonUrl(courseKey, lesson.slug)}>
          <span aria-hidden="true">← </span>
          {lesson.title}
        </a>
        <p className="plan-step__count">
          {course.title} · Lesson {lesson.number} · Element {lesson.unit.element}, section {lesson.explore.section}
        </p>
        <h1 id="step-title">{lesson.explore.title}</h1>
      </header>
      <ControlsLesson />
    </>
  )
}

/** One lesson: an area's video, advice, guidance and quiz; a video; or reading. */
function LessonPage({ course, courseKey, lesson, plan, alpha, onOpenSource }) {
  const { state, done, setWatch } = plan
  const item = lessonItem(course, lesson)
  const video = lessonVideoFor(course, lesson)
  const key = video ? videoKey(video) : null
  return (
    <>
      <LessonHead course={course} courseKey={courseKey} lesson={lesson} done={done} />
      {lesson.kind === 'text' ? (
        <div className="course-text">
          {lesson.body.map((section, index) => (
            <section key={section.heading} aria-labelledby={`text-${index}`}>
              <h2 id={`text-${index}`}>{section.heading}</h2>
              {(section.paragraphs ?? []).map((text) => (
                <p key={text}>{text}</p>
              ))}
              {section.list ? (
                <ul>
                  {section.list.map((text) => (
                    <li key={text}>{text}</li>
                  ))}
                </ul>
              ) : null}
            </section>
          ))}
        </div>
      ) : (
        <div className={`plan-step__body${item ? '' : ' course-video-only'}`}>
          <section className="plan-step__video" aria-label="Video">
            <StepVideo
              video={{ ...video, key }}
              kicker="Watch the video"
              watched={done.has(key)}
              progress={state.watch[key]}
              onProgress={setWatch}
            />
          </section>
          {item ? (
            <>
              <div className="plan-step__advice">
                {lesson.cbt ? (
                  <CbtAdvice {...lesson.cbt} />
                ) : (
                  <>
                    <section aria-labelledby="step-looking">
                      <h2 id="step-looking">What the examiner is looking for</h2>
                      <p>{item.lookingFor}</p>
                    </section>
                    <section aria-labelledby="step-practise">
                      <h2 id="step-practise">How to practise</h2>
                      <ul>
                        {item.drills.map((drill) => (
                          <li key={drill}>{drill}</li>
                        ))}
                      </ul>
                    </section>
                  </>
                )}
              </div>
              <div className="plan-step__guidance">
                <SourceLinks item={item} onOpen={onOpenSource} done={done} />
              </div>
            </>
          ) : (
            <div className="plan-step__advice">
              <section aria-labelledby="step-watch-for">
                <h2 id="step-watch-for">What to watch for</h2>
                <p>{lesson.intro}</p>
              </section>
            </div>
          )}
        </div>
      )}
      {lesson.explore && stageOpen(lesson.explore.stage, alpha) ? <ExploreBand courseKey={courseKey} lesson={lesson} /> : null}
      {item ? (
        <LessonQuizBand course={course} courseKey={courseKey} lesson={lesson} done={done} result={state.quiz[lesson.area]} />
      ) : null}
      <LessonNav course={course} courseKey={courseKey} lesson={lesson} done={done} />
      {item && refsFor(item).length ? <GuidanceAttribution /> : null}
    </>
  )
}

/** An area lesson's quiz: the Pass Plan area's quiz, shared with it. */
function LessonQuizPage({ course, courseKey, lesson, plan }) {
  const { state, done, recordQuiz } = plan
  const blockers = lessonQuizBlockers(course, lesson, done)
  const lessons = courseLessons(course)
  const next = lessons[lessons.findIndex((l) => l.slug === lesson.slug) + 1]
  const after = (primary) => {
    const className = `button button--${primary ? 'primary' : 'secondary'}`
    if (next) {
      return (
        <a className={className} href={courseLessonUrl(courseKey, next.slug)}>
          Next lesson: {next.title}
        </a>
      )
    }
    return (
      <a className={className} href={courseUrl(courseKey)}>
        Back to the course
      </a>
    )
  }
  return (
    <>
      <LessonHead course={course} courseKey={courseKey} lesson={lesson} done={done} quiz />
      <PlanQuiz
        scope={lesson.area}
        set={course.quizSet}
        size={AREA_QUIZ_SIZE}
        intro="Questions on this lesson, from its video, practice tips and official guidance."
        locked={
          blockers.length ? (
            <>
              <p className="quiz__locked-lede">Finish this lesson first to unlock its quiz. Still to do:</p>
              <ul className="quiz__todo">
                {blockers.map((task) => (
                  <li key={task.key}>{task.kind === 'video' ? `Watch “${task.title}”` : `Read “${task.title}” (${task.from})`}</li>
                ))}
              </ul>
              <a className="button button--primary" href={courseLessonUrl(courseKey, lesson.slug)}>
                Go to {lesson.title}
              </a>
            </>
          ) : null
        }
        best={state.quiz[lesson.area]}
        passed={done.has(quizKey(lesson.area))}
        onResult={(r) => recordQuiz(lesson.area, r)}
        after={after}
      />
    </>
  )
}

/** The course's final quiz: 40 questions across every area, once every lesson is done. */
function FinalQuizPage({ course, courseKey, plan }) {
  const { state, done, recordQuiz } = plan
  const areas = courseAreas(course)
  const left = courseLessons(course).filter((lesson) => !lessonProgress(course, lesson, done).complete)
  return (
    <>
      <header className="plan-step__head">
        <a className="link plan-step__back" href={courseUrl(courseKey)}>
          <span aria-hidden="true">← </span>
          {course.title}
        </a>
        <p className="plan-step__count">{course.title} · Final quiz</p>
        <h1 id="step-title">Final quiz</h1>
      </header>
      <PlanQuiz
        scope={FINAL_QUIZ}
        set={course.quizSet}
        areas={areas}
        size={finalQuizSize(areas.length)}
        intro="Questions across every lesson in the course. Pass it to finish the course and get your badge."
        locked={
          left.length ? (
            <>
              <p className="quiz__locked-lede">The final quiz unlocks when every lesson is done. Lessons still to finish:</p>
              <ul className="quiz__todo">
                {left.map((lesson) => {
                  const progress = lessonProgress(course, lesson, done)
                  return (
                    <li key={lesson.slug}>
                      <a className="link" href={courseLessonUrl(courseKey, lesson.slug)}>
                        {lesson.number}. {lesson.title}
                      </a>
                      {progress.total > 1 ? ` (${progress.done} of ${progress.total} done)` : ''}
                    </li>
                  )
                })}
              </ul>
              <a className="button button--primary" href={courseUrl(courseKey)}>
                Back to the course
              </a>
            </>
          ) : null
        }
        best={state.quiz[course.id]}
        passed={done.has(courseFinalKey(course))}
        onResult={(r) => recordQuiz(course.id, r)}
        after={(primary) => (
          <a className={`button button--${primary ? 'primary' : 'secondary'}`} href={courseUrl(courseKey)}>
            Back to the course
          </a>
        )}
      />
    </>
  )
}

/**
 * A members' course (src/lib/courses.js). Progress is the Pass Plan's saved state (usePlanState),
 * so anything done here counts there too.
 * @param {{ courseKey: string, view: 'overview' | 'lesson' | 'explore' | 'quiz' | 'final', slug?: string }} props
 */
export default function Course({ courseKey, view, slug }) {
  const course = courses[courseKey]
  const plan = usePlanState()
  const { ready, account, done, sync, markDone, startCourse, flush } = plan
  const lesson = slug ? findLesson(course, slug) : null
  const [openSource, setOpenSource] = useState(null)
  const closeSource = useCallback(() => setOpenSource(null), [])

  // Opening a text lesson is reading it (once the course is started); opening a guidance excerpt is reading that.
  const signedIn = account === 'in'
  const started = Boolean(plan.state.courses[course.id])
  // An Alpha course is only for the alpha group: null while that's being checked.
  const alpha = useAlpha()
  // A lesson's interactive part has a stage of its own.
  const stage = view === 'explore' ? lesson.explore.stage : course.stage
  const isAlpha = stage === 'alpha'
  const open = stageOpen(stage, alpha)
  useEffect(() => {
    if (open && signedIn && started && view === 'lesson' && lesson?.kind === 'text') markDone(lessonReadKey(lesson))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, signedIn, started, view, lesson?.slug])
  useEffect(() => {
    if (!openSource) return
    const ref = itemRefs[openSource.itemId]?.[openSource.index]
    if (ref && sources[ref.source]) markDone(guideKey(ref))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [openSource])

  const [starting, setStarting] = useState(false)

  /**
   * Start the course (the member's choice) and save it. From the course page, go on to the first
   * lesson not yet done; from a lesson, stay on it (it opens once started).
   */
  async function start() {
    if (starting) return
    setStarting(true)
    const next = startCourse(course.id)
    await flush()
    if (view !== 'overview') {
      setStarting(false)
      return
    }
    const lesson = nextLesson(course, new Set(next.done))
    window.location.assign(lesson ? courseLessonUrl(courseKey, lesson.slug) : courseUrl(courseKey))
  }

  // "Start the course" on the members page comes here with #start: that click was the choice.
  useEffect(() => {
    if (!signedIn || !open || view !== 'overview' || window.location.hash !== '#start') return
    window.history.replaceState(null, '', window.location.pathname)
    if (!started) start()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [signedIn, open])

  if (isAlpha && alpha === false) {
    return <NotOpen signedIn={signedIn} title={view === 'explore' ? 'This part of the lesson isn’t open yet' : undefined} />
  }
  if (isAlpha && alpha === null) {
    return (
      <main className="feedback-page plan-step" id="main" tabIndex={-1}>
        <div className="plan-step__inner">
          <p className="plan-step__loading" role="status">
            Opening the course…
          </p>
        </div>
      </main>
    )
  }

  if (view === 'overview') {
    return (
      <main className="feedback-page" id="main" tabIndex={-1}>
        <section className="feedback-hero feedback-hero--compact course-hero" aria-labelledby="course-title">
          <p className="feedback-hero__tag">
            <span className="badge badge--small">Members</span>{' '}
            <StageBadge stage={course.stage} />
          </p>
          <h1 id="course-title">{course.title}</h1>
          <p className="feedback-hero__lede">{course.lede}</p>
        </section>
        <section className="feedback-panel course-panel" aria-label={course.title}>
          {!ready || account === 'checking' ? (
            <p className="plan-step__loading" role="status">
              Opening the course…
            </p>
          ) : signedIn ? (
            <CourseProgress
              course={course}
              courseKey={courseKey}
              done={done}
              result={plan.state.quiz[course.id]}
              sync={sync}
              started={started}
              onStart={start}
              starting={starting}
            />
          ) : (
            <CourseGate courseKey={courseKey}>
              <h2 className="course-gate__title">Free for members</h2>
              <p className="plan-gate__lede">
                <strong>{plural(courseLessons(course).length, 'lesson')} and a final quiz.</strong> Sign up free or sign in
                to start. Your progress is saved to your account, and anything you’ve done in your Pass Plan counts here
                too.
              </p>
            </CourseGate>
          )}
          {ready && account !== 'checking' ? (
            <CourseUnits course={course} courseKey={courseKey} done={done} signedIn={signedIn} started={started} />
          ) : null}
          <p className="feedback-disclaimer">
            Use this course alongside lessons with your instructor. It doesn’t replace their advice or the DVSA’s.
          </p>
        </section>
      </main>
    )
  }

  const here =
    view === 'final' ? courseFinalQuizUrl(courseKey) : view === 'quiz' ? courseQuizUrl(courseKey, slug) : view === 'explore' ? courseExploreUrl(courseKey, slug) : courseLessonUrl(courseKey, slug)
  return (
    <main className="feedback-page plan-step" id="main" tabIndex={-1} aria-labelledby={ready ? 'step-title' : undefined}>
      <div className="plan-step__inner">
        {!ready || account === 'checking' ? (
          <p className="plan-step__loading" id="step-title" role="status">
            Opening the course…
          </p>
        ) : !signedIn ? (
          <CourseGate courseKey={courseKey} next={here}>
            <h1 id="step-title">{view === 'final' ? `${course.title}: final quiz` : `${lesson.title}`}</h1>
            <p className="plan-gate__lede">
              This lesson is part of the {course.title}, free for members. Sign up free or sign in to carry on.
            </p>
          </CourseGate>
        ) : !started ? (
          <StartGate
            course={course}
            courseKey={courseKey}
            title={view === 'final' ? `${course.title}: final quiz` : view === 'quiz' ? `Quiz: ${lesson.title}` : lesson.title}
            done={done}
            onStart={start}
            starting={starting}
          />
        ) : view === 'final' ? (
          <FinalQuizPage course={course} courseKey={courseKey} plan={plan} />
        ) : view === 'quiz' ? (
          <LessonQuizPage course={course} courseKey={courseKey} lesson={lesson} plan={plan} />
        ) : view === 'explore' ? (
          <ExplorePage course={course} courseKey={courseKey} lesson={lesson} />
        ) : (
          <>
            <LessonPage course={course} courseKey={courseKey} lesson={lesson} plan={plan} alpha={alpha} onOpenSource={setOpenSource} />
            {sync === 'error' ? (
              <p className="plan-progress__sync plan-progress__sync--error" role="status">
                {SYNC_ERROR}
              </p>
            ) : null}
            <SourceDialog target={openSource} onClose={closeSource} />
          </>
        )}
      </div>
    </main>
  )
}
