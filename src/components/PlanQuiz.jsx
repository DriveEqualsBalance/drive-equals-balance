'use client'

import { useEffect, useRef, useState } from 'react'
import DoneMark from '@/components/DoneMark'
import { ApiError } from '@/lib/api'
import { QuizHistory } from '@/components/theory/TheoryProgress'
import { answerQuestion, passMark, quizHistory, startQuiz } from '@/lib/pass-plan-quiz'

const ERRORS = {
  quiz_changed: 'The questions have been updated since you started. Start again for a fresh set.',
  not_found: 'This quiz has expired. Start again for a fresh set.',
  network: 'We couldn’t reach the server. Check your connection and try again.',
  unauthenticated: 'You’ve been signed out. Sign in again to take the quiz.',
}
const errorText = (error) =>
  ERRORS[error instanceof ApiError ? error.code : ''] || 'Something went wrong. Please try again.'

/**
 * One question: four options as radios, then whether the answer was right, the right answer and why.
 * Also the theory test's topic study (src/components/theory/TheoryStudy.jsx), which passes a sign
 * image as `figure` and its own label for the last button as `finishLabel`.
 */
export function QuizQuestion({ question, index, count, result, pending, onAnswer, onNext, finishing, figure = null, finishLabel = 'See your result' }) {
  const [choice, setChoice] = useState(null)
  const headingRef = useRef(null)
  const feedbackRef = useRef(null)
  useEffect(() => {
    headingRef.current?.focus()
  }, [question.id])
  useEffect(() => {
    if (result) feedbackRef.current?.focus()
  }, [result])
  const name = `q-${question.id}`

  return (
    <form
      className="quiz__question"
      data-question={question.id}
      onSubmit={(event) => {
        event.preventDefault()
        if (result) onNext()
        else if (choice !== null && !pending) onAnswer(choice)
      }}
    >
      <h2 className="quiz__count" tabIndex={-1} ref={headingRef}>
        Question {index + 1} of {count}
      </h2>
      <fieldset className="quiz__fieldset" disabled={Boolean(result)}>
        <legend className="quiz__prompt">{question.prompt}</legend>
        {figure}
        <div className="quiz__options">
          {question.options.map((option, i) => {
            const right = result && i === result.answer
            const wrong = result && i === choice && !result.correct
            return (
              <label
                key={option}
                className={`quiz__option${choice === i ? ' quiz__option--chosen' : ''}${right ? ' quiz__option--right' : ''}${wrong ? ' quiz__option--wrong' : ''}`}
              >
                <input type="radio" name={name} value={i} checked={choice === i} onChange={() => setChoice(i)} />
                <span className="quiz__option-text">{option}</span>
                {right ? <span className="quiz__option-tag">Right answer</span> : null}
                {wrong ? <span className="quiz__option-tag">Your answer</span> : null}
              </label>
            )
          })}
        </div>
      </fieldset>

      {result ? (
        <div
          className={`quiz__feedback quiz__feedback--${result.correct ? 'right' : 'wrong'}`}
          tabIndex={-1}
          ref={feedbackRef}
          role="status"
        >
          <p className="quiz__verdict">
            {result.correct ? 'Right.' : `Not quite. The answer is: ${question.options[result.answer]}.`}
          </p>
          <p>{result.explain}</p>
          <p className="quiz__source">Source: {result.source}</p>
        </div>
      ) : null}

      <div className="quiz__actions">
        {result ? (
          <button type="submit" className="button button--primary">
            {finishing ? finishLabel : 'Next question'}
          </button>
        ) : (
          <button type="submit" className="button button--primary" disabled={choice === null || pending} aria-disabled={choice === null}>
            {pending ? 'Checking…' : 'Check answer'}
          </button>
        )}
      </div>
    </form>
  )
}

/**
 * A Pass Plan quiz: an area's (10 questions) or the final quiz across the plan. Locked until its
 * area is done (`blockers`). Questions come from the API, which marks each answer.
 * @param {object} props
 * @param {string} props.scope area id, or "final"
 * @param {string[]} [props.areas] for the final quiz: the plan's area ids
 * @param {'cbt'} [props.set] the CBT course's questions, instead of the tests'
 * @param {number} props.size how many questions it asks
 * @param {string} props.intro one line on what it covers
 * @param {import('react').ReactNode} [props.locked] shown instead of the quiz while it's locked
 * @param {{ score: number, total: number } | undefined} props.best
 * @param {boolean} props.passed
 * @param {(result: { score: number, total: number, passed: boolean }) => void} props.onResult
 * @param {(primary: boolean) => import('react').ReactNode} props.after the link shown with the result (next area,
 *   back to the plan): the main button after a pass, a secondary one beside Try again after a fail
 */
export default function PlanQuiz({ scope, areas, set, size, intro, locked, best, passed, onResult, after }) {
  const [phase, setPhase] = useState('intro') // intro | loading | question | result | error
  const [attempt, setAttempt] = useState(null)
  const [index, setIndex] = useState(0)
  const [results, setResults] = useState({}) // question id -> answer result
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')
  const [final, setFinal] = useState(null)
  const resultRef = useRef(null)
  const errorRef = useRef(null)

  useEffect(() => {
    if (phase === 'result') resultRef.current?.focus()
    if (phase === 'error') errorRef.current?.focus()
  }, [phase])

  // The member's finished quizzes at this scope, newest first: on the intro, and again after one
  // ends. None when signed out or the API can't be reached (the quiz itself says so).
  const [history, setHistory] = useState(null)
  const showHistory = !locked && (phase === 'intro' || phase === 'result')
  useEffect(() => {
    if (!showHistory) return
    let live = true
    quizHistory(scope).then(
      (h) => live && setHistory(h.attempts),
      () => live && setHistory(null),
    )
    return () => {
      live = false
    }
  }, [scope, showHistory])

  async function start() {
    setPhase('loading')
    setError('')
    try {
      const next = await startQuiz(scope, areas, set)
      setAttempt(next)
      setIndex(0)
      setResults({})
      setFinal(null)
      setPhase('question')
    } catch (err) {
      setError(errorText(err))
      setPhase('error')
    }
  }

  async function answer(choice) {
    const question = attempt.questions[index]
    setPending(true)
    try {
      const result = await answerQuestion(attempt.id, question.id, choice)
      setResults((current) => ({ ...current, [question.id]: result }))
      if (result.finished) {
        setFinal(result)
        onResult({ score: result.score, total: result.total, passed: result.passed })
      }
    } catch (err) {
      setError(errorText(err))
      setPhase('error')
    } finally {
      setPending(false)
    }
  }

  if (locked) return <div className="quiz quiz--locked">{locked}</div>

  const question = attempt?.questions[index]
  const count = attempt?.questions.length ?? size

  return (
    <div className="quiz">
      {phase === 'intro' || phase === 'loading' ? (
        <div className="quiz__intro">
          <p>
            {intro} {size} questions, picked at random each time. You pass with {passMark(size)} or more right.
          </p>
          {best ? (
            <p className="quiz__best">
              {passed ? <DoneMark label="Passed" /> : null}
              Your best: {best.score} of {best.total}
            </p>
          ) : null}
          <div className="quiz__actions">
            <button type="button" className="button button--primary" onClick={start} disabled={phase === 'loading'}>
              {phase === 'loading' ? 'Getting your questions…' : best ? 'Take it again' : 'Start the quiz'}
            </button>
          </div>
        </div>
      ) : null}

      {phase === 'question' && question ? (
        <QuizQuestion
          key={question.id}
          question={question}
          index={index}
          count={count}
          result={results[question.id]}
          pending={pending}
          finishing={index === count - 1}
          onAnswer={answer}
          onNext={() => (index === count - 1 ? setPhase('result') : setIndex(index + 1))}
        />
      ) : null}

      {phase === 'result' && final ? (
        <div className={`quiz__result quiz__result--${final.passed ? 'pass' : 'fail'}`}>
          <h2 tabIndex={-1} ref={resultRef}>
            {final.passed ? 'You passed' : 'Not this time'}
          </h2>
          <p className="quiz__score">
            {final.score} of {final.total} right · pass mark {passMark(final.total)}
          </p>
          <p>
            {final.passed
              ? 'Well done. It’s ticked off in your plan.'
              : 'Have another look at the video and guidance, then try again. You’ll get a fresh set of questions.'}
          </p>
          <div className="quiz__actions">
            {final.passed ? after(true) : null}
            <button type="button" className={`button button--${final.passed ? 'secondary' : 'primary'}`} onClick={start}>
              Try again
            </button>
            {final.passed ? null : after(false)}
          </div>
        </div>
      ) : null}

      {showHistory && history?.length ? (
        <section className="quiz__history" aria-label="Your quizzes">
          <h3 className="quiz__history-title">Your quizzes</h3>
          <QuizHistory quizzes={history} taken={history.length} />
        </section>
      ) : null}

      {phase === 'error' ? (
        <div className="quiz__error" role="alert" tabIndex={-1} ref={errorRef}>
          <p>{error}</p>
          <div className="quiz__actions">
            <button type="button" className="button button--primary" onClick={start}>
              Start again
            </button>
          </div>
        </div>
      ) : null}
    </div>
  )
}
