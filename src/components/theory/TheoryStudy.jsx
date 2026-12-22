'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { QuizQuestion } from '@/components/PlanQuiz'
import { ApiError, loginRedirectUrl } from '@/lib/api'
import { theoryTopicUrl } from '@/lib/site-urls'
import { studyTopic } from '@/lib/theory-test'
import { Sign } from './TheoryTest'

export const ERRORS = {
  network: 'We couldn’t reach the server. Check your connection and try again.',
  unauthenticated: 'You’ve been signed out. Sign in again to carry on.',
  theory_unavailable: 'The questions aren’t loaded yet. Please try again in a few minutes.',
  not_found: 'This quiz has expired. Start another one.',
}
export const errorText = (err) => ERRORS[err instanceof ApiError ? err.code : ''] || 'Something went wrong. Please try again.'

/** The end of a round: the score, then going over the wrong ones, starting again or a full test. */
function Score({ right, total, wrong, onWrong, onAgain, onBack }) {
  const ref = useRef(null)
  useEffect(() => {
    ref.current?.focus()
  }, [])
  return (
    <div className="theory-study__score">
      <h2 className="quiz__count" tabIndex={-1} ref={ref}>
        You got {right} of {total} right
      </h2>
      <p>{wrong ? 'Go over the ones you got wrong while the reasons are fresh.' : 'All right. Take a quiz on it, or try another topic.'}</p>
      <div className="results-actions">
        {wrong ? (
          <button type="button" className="button button--primary" onClick={onWrong}>
            Go over the {wrong} you got wrong
          </button>
        ) : null}
        <button type="button" className={`button ${wrong ? 'button--secondary' : 'button--primary'}`} onClick={onAgain}>
          Start again
        </button>
        <button type="button" className="button button--secondary" onClick={onBack}>
          Back to the topic
        </button>
      </div>
    </div>
  )
}

/**
 * Studying every question in one theory test topic (on the topic's page, TheoryTopic.jsx), one at
 * a time, with whether the answer was right, the right answer and why straight after each. Not
 * timed and not saved. At the end, the score and a round of just the ones that were wrong.
 * @param {object} props
 * @param {string} props.topic a topic id (src/lib/theory-topics.js)
 * @param {() => void} props.onBack back to the topic's page
 */
export default function TheoryStudy({ topic, onBack }) {
  const [phase, setPhase] = useState('loading') // loading | question | score | error
  const [round, setRound] = useState([]) // the questions this round, in order
  const [roundNo, setRoundNo] = useState(0)
  const [index, setIndex] = useState(0)
  const [results, setResults] = useState({}) // question id -> { correct, answer, explain, source }
  const [error, setError] = useState('')

  const load = useCallback(async () => {
    setPhase('loading')
    setError('')
    try {
      const study = await studyTopic(topic)
      if (!study.questions.length) throw new ApiError(503, { error: 'theory_unavailable' })
      setRound(study.questions)
      setRoundNo((n) => n + 1)
      setIndex(0)
      setResults({})
      setPhase('question')
    } catch (err) {
      setError(errorText(err))
      setPhase('error')
    }
  }, [topic])

  useEffect(() => {
    load()
  }, [load])

  const question = round[index]
  const last = index === round.length - 1
  const wrong = round.filter((q) => results[q.id] && !results[q.id].correct)

  function answer(choice) {
    const q = round[index]
    setResults((r) => ({ ...r, [q.id]: { correct: choice === q.answer, answer: q.answer, explain: q.explain, source: q.source } }))
  }
  function next() {
    if (last) setPhase('score')
    else setIndex((i) => i + 1)
  }
  function goOverWrong() {
    setRound(wrong)
    setRoundNo((n) => n + 1)
    setIndex(0)
    setResults({})
    setPhase('question')
  }

  return (
    <section className="theory-study" aria-label="Study every question">
      <p className="theory__note">Every question in this topic, with the answer and why after each. Not timed, and nothing is saved.</p>

      {phase === 'loading' ? (
        <p className="plan-step__loading" role="status">
          Loading the questions…
        </p>
      ) : null}

      {phase === 'error' ? <TopicError error={error} topic={topic} onRetry={load} /> : null}

      {phase === 'question' && question ? (
        <QuizQuestion
          key={`${roundNo}-${question.id}`}
          question={question}
          index={index}
          count={round.length}
          result={results[question.id] || null}
          pending={false}
          onAnswer={answer}
          onNext={next}
          finishing={last}
          finishLabel="See your score"
          figure={<Sign question={question} />}
        />
      ) : null}

      {phase === 'score' ? (
        <Score right={round.length - wrong.length} total={round.length} wrong={wrong.length} onWrong={goOverWrong} onAgain={load} onBack={onBack} />
      ) : null}
    </section>
  )
}

/** An error on a topic's page, with Sign in or Try again. */
export function TopicError({ error, topic, onRetry }) {
  return (
    <>
      <p className="theory-error" role="alert">
        {error}
      </p>
      <div className="results-actions">
        {error === ERRORS.unauthenticated ? (
          <a className="button button--primary" href={loginRedirectUrl(theoryTopicUrl(topic))}>
            Sign in
          </a>
        ) : (
          <button type="button" className="button button--primary" onClick={onRetry}>
            Try again
          </button>
        )}
      </div>
    </>
  )
}
