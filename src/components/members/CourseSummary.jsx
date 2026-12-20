import { courseProgress, nextLesson } from '@/lib/course-progress'
import { courses } from '@/lib/courses'
import { normaliseSaved } from '@/lib/pass-plan'
import { courseLessonUrl, courseUrl } from '@/lib/site-urls'

const DATE = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Europe/London' })

/** A thin progress bar as SVG (member pages' CSP allows no inline styles). */
function Bar({ done, total }) {
  const width = total ? (done / total) * 100 : 0
  return (
    <svg className="course-card__bar" viewBox="0 0 100 4" preserveAspectRatio="none" aria-hidden="true" focusable="false">
      <rect className="bar__track" width="100" height="4" rx="2" />
      {width ? <rect className="bar__fill" width={width} height="4" rx="2" /> : null}
    </svg>
  )
}

/** The completion badge: a rosette with a tick. */
function BadgeIcon() {
  return (
    <svg className="course-badge__icon" viewBox="0 0 40 40" aria-hidden="true" focusable="false">
      <circle cx="20" cy="16" r="13" fill="none" stroke="currentColor" strokeWidth="2.5" />
      <path d="M13 27.5 10 38l10-5 10 5-3-10.5" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinejoin="round" />
      <path d="m14 16 4.5 4.5L27 12" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

/**
 * The members page's course card (one per course): progress and a link to carry on, or once the
 * final quiz is passed, the badge with the date and score. Counted on the server from the saved
 * Pass Plan state, which courses share.
 * @param {{ savedState: object | null, courseKey?: string }} props
 */
export default function CourseSummary({ savedState, courseKey = 'mod1' }) {
  const course = courses[courseKey]
  const state = normaliseSaved(savedState)
  const done = new Set(state.done)
  const progress = courseProgress(course, done)
  const titleId = `course-${courseKey}-title`

  if (progress.finished) {
    const result = state.quiz[course.id]
    const when = result?.at ? DATE.format(new Date(result.at)) : null
    return (
      <section className="member-block course-card course-card--done" aria-labelledby={titleId}>
        <div className="course-badge">
          <BadgeIcon />
          <div className="course-card__text">
            <h2 id={titleId}>
              {course.title} complete {course.beta ? <span className="badge badge--small badge--beta">Beta</span> : null}
            </h2>
            <p className="course-card__meta">
              {[when ? `Passed ${when}` : 'Passed', result ? `final quiz ${result.score} of ${result.total}` : '']
                .filter(Boolean)
                .join(' · ')}
            </p>
          </div>
        </div>
        <a className="button button--secondary" href={courseUrl(courseKey)}>
          Open the course
        </a>
      </section>
    )
  }

  const next = nextLesson(course, done)
  const started = Boolean(state.courses[course.id])
  return (
    <section className="member-block course-card" aria-labelledby={titleId}>
      <div className="course-card__text">
        <h2 id={titleId}>
          {course.title} {course.beta ? <span className="badge badge--small badge--beta">Beta</span> : null}
        </h2>
        {started ? (
          <>
            <p className="course-card__meta">
              {progress.percent}% done · {progress.lessons.done} of {progress.lessons.total} lessons
              {next ? ` · Next: ${next.title}` : ' · Final quiz next'}
            </p>
            <Bar done={progress.done} total={progress.total} />
          </>
        ) : (
          <p className="course-card__meta">
            {progress.lessons.total} lessons in test order, each with Dan’s video and a quiz. Pass the final quiz for a
            badge here.
            {progress.lessons.done
              ? ` You’ve already done ${progress.lessons.done} of them in your Pass Plan.`
              : ''}
          </p>
        )}
        {!started && progress.done ? <Bar done={progress.done} total={progress.total} /> : null}
      </div>
      {started ? (
        <a className="button button--primary" href={next ? courseLessonUrl(courseKey, next.slug) : courseUrl(courseKey)}>
          Carry on
        </a>
      ) : (
        <a className="button button--primary" href={`${courseUrl(courseKey)}#start`}>
          Start the course
        </a>
      )}
    </section>
  )
}
