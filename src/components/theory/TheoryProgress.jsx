import { TOPIC_QUIZ } from '@/lib/theory-test'

const WHEN = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit', timeZone: 'Europe/London' })

/** A date and time from the API, as "22 Dec 2026, 14:05". */
export const formatWhen = (iso) => WHEN.format(new Date(iso))

/** "3 of 10 in a row", or "Proficient" once the run reaches the target. */
export function runText(progress) {
  if (progress.proficient) return 'Proficient'
  return `${Math.min(progress.streak, progress.target)} of ${progress.target} in a row`
}

/**
 * A topic's proficiency: its run of quizzes passed in a row, out of the 10 that make a member
 * proficient. `label` is the topic's name where several are listed, or a heading-like label.
 * @param {object} props
 * @param {import('@/lib/theory-test').TopicProgress} props.progress
 * @param {import('react').ReactNode} props.label
 */
export function ProficiencyBar({ progress, label }) {
  const value = Math.min(progress.streak, progress.target)
  return (
    <div className={`proficiency${progress.proficient ? ' proficiency--done' : ''}`}>
      <div className="proficiency__head">
        <span className="proficiency__label">{label}</span>
        <span className="proficiency__run">{runText(progress)}</span>
      </div>
      <progress className="proficiency__bar" max={progress.target} value={value} aria-hidden="true"></progress>
    </div>
  )
}

/** How one topic quiz went, in words. */
function quizText(q) {
  if (!q.finished) return `Left after ${q.answered} questions, ${q.answered - q.score} wrong: counts as not passed`
  return q.passed ? 'Passed' : 'Not passed'
}

/**
 * A member's topic quizzes, newest first.
 * @param {object} props
 * @param {import('@/lib/theory-test').QuizSummary[]} props.quizzes
 * @param {number} props.taken every quiz on the topic (the list shows the newest)
 */
export function QuizHistory({ quizzes, taken }) {
  if (!quizzes.length) return <p className="quiz-history__empty">No quizzes yet. Your results will be listed here.</p>
  return (
    <>
      <ol className="quiz-history">
        {quizzes.map((q) => (
          <li key={q.id} className={`quiz-history__item${q.passed ? ' quiz-history__item--passed' : ''}`}>
            <span className="quiz-history__when">{formatWhen(q.finishedAt || q.startedAt)}</span>
            <span className="quiz-history__score">
              {q.score} of {q.total}
            </span>
            <span className="quiz-history__status">{quizText(q)}</span>
          </li>
        ))}
      </ol>
      {taken > quizzes.length ? (
        <p className="quiz-history__more">
          Showing your newest {quizzes.length} of {taken} quizzes.
        </p>
      ) : null}
    </>
  )
}

/** The pass mark and run, for the copy on the pages. */
export const QUIZ_RULES = `${TOPIC_QUIZ.size} questions, ${TOPIC_QUIZ.passMark} right to pass. Pass ${TOPIC_QUIZ.run} in a row to be proficient in this topic; a quiz you don’t pass starts the run again.`
