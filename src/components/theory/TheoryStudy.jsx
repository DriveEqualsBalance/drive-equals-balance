'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { NotOpen } from '@/components/Course'
import { QuizQuestion } from '@/components/PlanQuiz'
import StageBadge from '@/components/StageBadge'
import { useAlpha } from '@/hooks/useAlpha'
import { ApiError, loginRedirectUrl } from '@/lib/api'
import { hasSignedInHint } from '@/lib/pass-plan-account'
import { theoryTestUrl, theoryTopicUrl } from '@/lib/site-urls'
import { studyTopic } from '@/lib/theory-test'
import { TOPIC_TITLES } from '@/lib/theory-topics'
import { Sign } from './TheoryTest'

const ERRORS = {
  network: 'We couldn’t reach the server. Check your connection and try again.',
  unauthenticated: 'You’ve been signed out. Sign in again to study.',
  theory_unavailable: 'The questions aren’t loaded yet. Please try again in a few minutes.',
}
const errorText = (err) => ERRORS[err instanceof ApiError ? err.code : ''] || 'Something went wrong. Please try again.'

/** The end of a round: the score, then going over the wrong ones, starting again or a full test. */
function Score({ right, total, wrong, onWrong, onAgain }) {
  const ref = useRef(null)
  useEffect(() => {
    ref.current?.focus()
  }, [])
  return (
    <div className="theory-study__score">
      <h2 className="quiz__count" tabIndex={-1} ref={ref}>
        You got {right} of {total} right
      </h2>
      <p>{wrong ? 'Go over the ones you got wrong while the reasons are fresh.' : 'All right. Try another topic, or a full practice test.'}</p>
      <div className="results-actions">
        {wrong ? (
          <button type="button" className="button button--primary" onClick={onWrong}>
            Go over the {wrong} you got wrong
          </button>
        ) : null}
        <button type="button" className={`button ${wrong ? 'button--secondary' : 'button--primary'}`} onClick={onAgain}>
          Start again
        </button>
        <a className="button button--secondary" href={theoryTestUrl}>
          Take a practice test
        </a>
      </div>
    </div>
  )
}

/**
 * Studying one theory test topic (Alpha): every question in it, one at a time, with whether the
 * answer was right, the right answer and why straight after each. Not timed and not saved. At the
 * end, the score and a round of just the ones that were wrong.
 * @param {object} props
 * @param {string} props.topic a topic id (src/lib/theory-topics.js)
 */
export default function TheoryStudy({ topic }) {
  const alpha = useAlpha()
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
    if (alpha === true) load()
  }, [alpha, load])

  if (alpha === false) return <NotOpen signedIn={hasSignedInHint()} title="The theory test isn’t open yet" />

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
    <main className="feedback-page plan-step theory theory-study" id="main" tabIndex={-1}>
      <div className="plan-step__inner theory__inner">
        <p className="theory__eyebrow">
          <a className="link" href={theoryTestUrl}>
            Theory test
          </a>{' '}
          <StageBadge stage="alpha" /> · Study by topic
        </p>
        <h1 className="theory__title">{TOPIC_TITLES[topic]}</h1>
        <p className="theory__lede">Every question in this topic, with the answer and why after each. Not timed, and nothing is saved.</p>

        {alpha === null || phase === 'loading' ? (
          <p className="plan-step__loading" role="status">
            Loading the questions…
          </p>
        ) : null}

        {alpha && phase === 'error' ? (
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
                <button type="button" className="button button--primary" onClick={load}>
                  Try again
                </button>
              )}
            </div>
          </>
        ) : null}

        {alpha && phase === 'question' && question ? (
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

        {alpha && phase === 'score' ? (
          <Score right={round.length - wrong.length} total={round.length} wrong={wrong.length} onWrong={goOverWrong} onAgain={load} />
        ) : null}
      </div>
    </main>
  )
}
