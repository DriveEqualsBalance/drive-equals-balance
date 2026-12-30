'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import StageBadge from '@/components/StageBadge'
import { useStageAccess } from '@/hooks/useStageAccess'
import { ApiError, loginRedirectUrl } from '@/lib/api'
import { THEORY_STAGE } from '@/lib/course-list'
import { theoryExpectUrl, theoryPracticeUrl, theorySignUrl, theoryTestUrl, theoryTopicUrl } from '@/lib/site-urls'
import {
  PRACTICE_QUESTION,
  TEST,
  TOPIC_TITLES,
  currentTest,
  finishTest,
  formatClock,
  getTest,
  latestResult,
  saveAnswer,
  startTest,
} from '@/lib/theory-test'
import TheoryClosed from './TheoryClosed'

const ERRORS = {
  network: 'We couldn’t reach the server. Check your connection and try again.',
  unauthenticated: 'You’ve been signed out. Sign in again to carry on: your answers so far are saved.',
  theory_unavailable: 'The questions aren’t loaded yet. Please try again in a few minutes.',
  unsaved: 'Some answers didn’t save. Check your connection, then press Finish test again.',
  unanswered: 'Some questions aren’t answered yet. Use Review unanswered to find them.',
}
const errorText = (err) => ERRORS[err instanceof ApiError ? err.code : ''] || 'Something went wrong. Please try again.'

/** The page's main heading, focused when the screen changes so screen readers hear where they are. */
function Heading({ children }) {
  const ref = useRef(null)
  const text = [children].flat().join('')
  useEffect(() => {
    ref.current?.focus()
  }, [text])
  return (
    <h1 className="theory__title" id="theory-title" tabIndex={-1} ref={ref}>
      {children}
    </h1>
  )
}

/**
 * A sign image from the bank, with its description as alt text and the credit the DfT's terms ask
 * for (public/theory/signs/CREDITS.md).
 */
export function Sign({ question }) {
  if (!question.sign) return null
  return (
    <figure className="theory-sign-figure">
      <img
        className="theory-sign"
        src={theorySignUrl(question.sign)}
        alt={question.alt}
        width="320"
        height="320"
        decoding="async"
      />
      <figcaption>Sign: Crown copyright</figcaption>
    </figure>
  )
}

/** Four answers as large rows (radios). */
function Options({ name, options, choice, onChoose }) {
  return (
    <div className="quiz__options">
      {options.map((option, i) => (
        <label key={option} className={`quiz__option${choice === i ? ' quiz__option--chosen' : ''}`}>
          <input type="radio" name={name} value={i} checked={choice === i} onChange={() => onChoose(i)} />
          <span className="quiz__option-text">{option}</span>
        </label>
      ))}
    </div>
  )
}

/**
 * The member's record on the start screen: a proficiency bar for each topic (linking to its page)
 * and every finished test, each of which can be opened again.
 */
function StartScreen({ current, latest, starting, onPractice, onCarryOn, onLatest }) {
  return (
    <>
      <Heading>Practice theory test</Heading>
      <p className="theory__lede">
        Set out like the real motorcycle theory test, with our own questions. <StageBadge stage={THEORY_STAGE} />
      </p>
      <p>
        <a className="link" href={theoryExpectUrl}>
          What to expect in the real test
        </a>
      </p>
      <ul className="theory-rules">
        <li>
          {TEST.size} multiple-choice questions in {TEST.minutes} minutes. You pass with {TEST.passMark} or more right.
        </li>
        <li>Questions come from all 14 topics in the DVSA’s list, picked at random each time.</li>
        <li>You can flag a question, go back, and change any answer until you finish.</li>
        <li>You can finish once every question is answered. When the time runs out, the test ends and is marked.</li>
        <li>Your answers are saved as you go, so you can carry on if the page closes.</li>
      </ul>
      <p className="theory__note">There’s one practice question first, which isn’t scored. The clock starts after it.</p>
      <div className="results-actions">
        {current ? (
          <>
            <button type="button" className="button button--primary" onClick={onCarryOn}>
              Carry on
            </button>
            <button type="button" className="button button--secondary" onClick={onPractice} disabled={starting}>
              Start a new test
            </button>
          </>
        ) : (
          <button type="button" className="button button--primary" onClick={onPractice}>
            Start practice question
          </button>
        )}
        {latest ? (
          <button type="button" className="button button--secondary" onClick={onLatest}>
            See your last result
          </button>
        ) : null}
      </div>
      {current ? <p className="theory__note">Starting a new test ends the one in progress without marking it.</p> : null}
    </>
  )
}

function PracticeScreen({ starting, error, onStart }) {
  const [choice, setChoice] = useState(null)
  return (
    <>
      <Heading>Practice question</Heading>
      <p className="theory__note">This one isn’t scored. It’s here so you can see how the questions work.</p>
      <fieldset className="quiz__fieldset">
        <legend className="quiz__prompt">{PRACTICE_QUESTION.prompt}</legend>
        <Options name="practice" options={PRACTICE_QUESTION.options} choice={choice} onChoose={setChoice} />
      </fieldset>
      {error ? (
        <p className="theory-error" role="alert">
          {error}
        </p>
      ) : null}
      <div className="results-actions">
        <button type="button" className="button button--primary" onClick={onStart} disabled={starting}>
          {starting ? 'Getting your questions…' : 'Start the test'}
        </button>
      </div>
    </>
  )
}

/** The time left, and a spoken warning at 5 minutes and 1 minute. */
function Clock({ left }) {
  const warning = left <= 60_000 ? '1 minute left' : left <= 5 * 60_000 ? '5 minutes left' : ''
  return (
    <div className="theory-clock-wrap">
      <p className={`theory-clock${left <= 5 * 60_000 ? ' theory-clock--low' : ''}`}>
        <span className="theory-clock__label">Time left</span>{' '}
        <span role="timer" aria-label="Time left">
          {formatClock(left)}
        </span>
      </p>
      <p className="visually-hidden" role="status">
        {warning}
      </p>
    </div>
  )
}

const SAVE_TEXT = { saving: 'Saving…', saved: 'Saved', error: 'Not saved' }

function QuestionScreen({ attempt, index, mode, answers, flags, save, left, onChoose, onFlag, onRetry, onMove, onReview }) {
  const question = attempt.questions[index]
  const flagged = flags.includes(question.id)
  const step = mode ? mode.list.indexOf(index) : index
  const steps = mode ? mode.list.length : attempt.questions.length
  const label = mode?.kind === 'flagged' ? 'Flagged question' : mode?.kind === 'unanswered' ? 'Unanswered question' : 'Question'
  return (
    <form className="theory-question" data-question={question.id} onSubmit={(event) => event.preventDefault()}>
      <div className="theory-bar">
        <Heading>
          Question {index + 1} of {attempt.questions.length}
        </Heading>
        <Clock left={left} />
      </div>
      {mode ? (
        <p className="theory__note">
          {label} {step + 1} of {steps}
        </p>
      ) : null}
      <fieldset className="quiz__fieldset">
        <legend className="quiz__prompt">{question.prompt}</legend>
        <Sign question={question} />
        <Options name={`q-${question.id}`} options={question.options} choice={answers[question.id] ?? null} onChoose={onChoose} />
      </fieldset>
      <div className="theory-save">
        <p role="status" className={`theory-save__text${save === 'error' ? ' theory-save__text--error' : ''}`}>
          {SAVE_TEXT[save] || ''}
        </p>
        {save === 'error' ? (
          <button type="button" className="button button--secondary" onClick={onRetry}>
            Retry
          </button>
        ) : null}
      </div>
      <div className="theory-controls">
        <button type="button" className="button button--secondary" aria-pressed={flagged} onClick={onFlag}>
          {flagged ? 'Unflag' : 'Flag'}
        </button>
        <button type="button" className="button button--secondary" onClick={() => onMove(-1)} disabled={step <= 0}>
          Previous
        </button>
        <button type="button" className="button button--primary" onClick={() => onMove(1)} disabled={step >= steps - 1}>
          Next
        </button>
        <button type="button" className="button button--secondary" onClick={onReview}>
          Review
        </button>
      </div>
    </form>
  )
}

function ReviewScreen({ attempt, answers, flags, saves, left, finishing, error, onOpen, onFilter, onFinish }) {
  const answered = attempt.questions.filter((q) => q.id in answers).length
  const unanswered = attempt.questions.length - answered
  const unsaved = attempt.questions.filter((q) => saves[q.id] === 'error').length
  const timeUp = left <= 0
  return (
    <>
      <div className="theory-bar">
        <Heading>Review your answers</Heading>
        <Clock left={left} />
      </div>
      <p className="theory__note">
        {answered} answered, {unanswered} unanswered, {flags.length} flagged
        {unsaved ? `, ${unsaved} not saved (they’re sent again when you finish)` : ''}.
      </p>
      <div className="theory-filters">
        <button type="button" className="button button--secondary" onClick={() => onFilter('all')}>
          Review all
        </button>
        <button type="button" className="button button--secondary" onClick={() => onFilter('flagged')} disabled={!flags.length}>
          Review flagged
        </button>
        <button type="button" className="button button--secondary" onClick={() => onFilter('unanswered')} disabled={!unanswered}>
          Review unanswered
        </button>
      </div>
      <ol className="theory-grid" aria-label="Questions">
        {attempt.questions.map((q, i) => {
          const done = q.id in answers
          const flag = flags.includes(q.id)
          const lost = saves[q.id] === 'error'
          const state = [done ? 'answered' : 'not answered', flag && 'flagged', lost && 'not saved'].filter(Boolean).join(', ')
          return (
            <li key={q.id}>
              <button
                type="button"
                className={`theory-grid__item${done ? ' theory-grid__item--answered' : ''}${flag ? ' theory-grid__item--flagged' : ''}${lost ? ' theory-grid__item--unsaved' : ''}`}
                aria-label={`Question ${i + 1}, ${state}`}
                onClick={() => onOpen(i)}
              >
                {i + 1}
              </button>
            </li>
          )
        })}
      </ol>
      {error ? (
        <p className="theory-error" role="alert">
          {error}
        </p>
      ) : null}
      <div className="results-actions">
        <button type="button" className="button button--primary" onClick={onFinish} disabled={finishing || (unanswered > 0 && !timeUp)}>
          {finishing ? 'Marking your test…' : 'Finish test'}
        </button>
      </div>
      {unanswered > 0 && !timeUp ? (
        <p className="theory__note">Answer every question to finish, as in the real test.</p>
      ) : null}
    </>
  )
}

function ResultsScreen({ result, onAgain }) {
  const topics = [...result.topics].sort((a, b) => a.right / a.total - b.right / b.total || b.total - a.total)
  return (
    <>
      <Heading>{result.passed ? 'Passed' : 'Not passed this time'}</Heading>
      {result.timedOut ? <p className="theory-notice">Time’s up. Your test was marked with the answers you’d saved.</p> : null}
      <p className={`theory-score theory-score--${result.passed ? 'pass' : 'fail'}`}>
        You scored <strong>{result.score} out of {result.total}</strong>. The pass mark is {result.passMark}.
      </p>
      <h2 className="theory__subtitle">Your topics, weakest first</h2>
      <ol className="theory-topics">
        {topics.map((t) => (
          <li key={t.topic}>
            <a className="theory-topics__name link" href={theoryTopicUrl(t.topic)}>
              {TOPIC_TITLES[t.topic] || t.topic}
              <span className="visually-hidden">: study this topic</span>
            </a>
            <meter min={0} max={t.total} value={t.right} aria-hidden="true" />
            <span className="theory-topics__score">
              {t.right}/{t.total}
            </span>
          </li>
        ))}
      </ol>
      <div className="results-actions">
        <button type="button" className="button button--primary" onClick={onAgain}>
          Take another test
        </button>
        <a className="button button--secondary" href={`${theoryTestUrl}#tests`}>
          Back to the theory test
        </a>
      </div>
      <h2 className="theory__subtitle">Your answers</h2>
      <ol className="theory-answers">
        {result.questions.map((q, i) => {
          const verdict = q.choice === null ? 'Not answered' : q.choice === q.answer ? 'Right' : 'Wrong'
          return (
            <li key={q.id} className={`theory-answer theory-answer--${verdict === 'Right' ? 'right' : 'wrong'}`}>
              <p className="theory-answer__head">
                <span>Question {i + 1}</span> <span className="theory-answer__verdict">{verdict}</span>
              </p>
              <p className="theory-answer__prompt">{q.prompt}</p>
              <Sign question={q} />
              {q.choice !== null && q.choice !== q.answer ? (
                <p>
                  <span className="theory-answer__label">Your answer:</span> {q.options[q.choice]}
                </p>
              ) : null}
              <p>
                <span className="theory-answer__label">Right answer:</span> {q.options[q.answer]}
              </p>
              <p className="theory-answer__why">{q.explain}</p>
              <p className="theory-answer__source">Source: {q.source}</p>
            </li>
          )
        })}
      </ol>
    </>
  )
}

/**
 * The practice theory test: start screen, practice question, 50 questions against the
 * clock with flags and review, then the result. The server keeps the test, its answers and the
 * clock; this page shows the time left from the server's clock, not the device's.
 */
export default function TheoryTest() {
  const open = useStageAccess(THEORY_STAGE)
  const [phase, setPhase] = useState('loading') // loading | start | practice | question | review | marking | results | replaced | error
  const [current, setCurrent] = useState(null)
  const [latest, setLatest] = useState(null)
  const [attempt, setAttempt] = useState(null)
  const [skew, setSkew] = useState(0) // server clock - device clock, ms
  const [answers, setAnswers] = useState({})
  const [flags, setFlags] = useState([])
  const [index, setIndex] = useState(0)
  const [mode, setMode] = useState(null) // { kind, list } while reviewing a subset
  const [saves, setSaves] = useState({}) // question id -> saving | saved | error
  const [result, setResult] = useState(null)
  const [error, setError] = useState('')
  const [starting, setStarting] = useState(false)
  const [finishing, setFinishing] = useState(false)
  const [now, setNow] = useState(() => Date.now())

  // Saves for one question go one at a time, newest last, so the last choice wins.
  const queues = useRef({}) // question id -> { running, next: { choice, flagged } | null, done: Promise }
  const attemptRef = useRef(null)
  const finishingRef = useRef(false)

  const use = useCallback((next) => {
    attemptRef.current = next
    queues.current = {}
    setAttempt(next)
    setSkew(Date.parse(next.now) - (next.receivedAt ?? Date.now()))
    setAnswers({ ...next.answers })
    setFlags([...next.flags])
    setSaves({})
    setMode(null)
  }, [])

  const finish = useCallback(async () => {
    const test = attemptRef.current
    if (!test || finishingRef.current) return
    finishingRef.current = true
    setFinishing(true)
    setError('')
    try {
      await Promise.all(Object.values(queues.current).map((q) => q.done))
      // Send again any save that failed (a network blip), so the test is marked as shown on screen.
      for (const [questionId, q] of Object.entries(queues.current)) {
        if (!q.failed) continue
        try {
          await saveAnswer(test.id, questionId, q.failed.choice, q.failed.flagged)
        } catch (err) {
          if (err instanceof ApiError && err.status === 404) throw err // replaced by a newer test
          if (err instanceof ApiError && err.code === 'test_over') break // time's up: marked as saved
          throw new ApiError(err instanceof ApiError ? err.status : 0, { error: 'unsaved' })
        }
        q.failed = null
        setSaves((s) => ({ ...s, [questionId]: 'saved' }))
      }
      let marked
      for (let tries = 0; ; tries++) {
        try {
          marked = await finishTest(test.id)
          break
        } catch (err) {
          // The device's clock ran out a moment before the server's: wait for it.
          if (!(err instanceof ApiError && err.code === 'unanswered' && tries < 5)) throw err
          await new Promise((resolve) => setTimeout(resolve, 1000))
        }
      }
      attemptRef.current = null
      setResult(marked)
      setLatest(marked)
      setCurrent(null)
      setPhase('results')
    } catch (err) {
      if (err instanceof ApiError && err.status === 404) setPhase('replaced')
      else setError(errorText(err))
    } finally {
      finishingRef.current = false
      setFinishing(false)
    }
  }, [])

  // Load: an unfinished test and the latest result. A test whose time ran out while away is marked now.
  useEffect(() => {
    if (open !== true) return
    let live = true
    // ?test=<id> (from the dashboard's list of tests): that finished test's result.
    const shown = new URLSearchParams(window.location.search).get('test')
    Promise.all([currentTest(), latestResult(), shown ? getTest(shown) : null])
      .then(([cur, last, old]) => {
        if (!live) return
        setLatest(last)
        if (old) {
          setCurrent(cur)
          setResult(old)
          setPhase('results')
          return
        }
        if (cur && Date.parse(cur.now) >= Date.parse(cur.deadline)) {
          use(cur)
          setPhase('marking')
          finish()
          return
        }
        setCurrent(cur)
        setPhase('start')
      })
      .catch((err) => {
        if (!live) return
        setError(errorText(err))
        setPhase('error')
      })
    return () => {
      live = false
    }
  }, [open, use, finish])

  const running = attempt && (phase === 'question' || phase === 'review')

  const left = attempt ? Date.parse(attempt.deadline) - (now + skew) : 0

  // The clock: tick, and finish when it reaches 0.
  useEffect(() => {
    if (!running) return
    const timer = setInterval(() => setNow(Date.now()), 250)
    return () => clearInterval(timer)
  }, [running])
  useEffect(() => {
    if (!running || left > 0) return
    setPhase('marking')
    finish()
  }, [running, left, finish])

  function queueSave(questionId, choice, flagged) {
    const test = attemptRef.current
    const q = (queues.current[questionId] ||= { running: false, next: null, failed: null, done: Promise.resolve() })
    q.next = { choice, flagged }
    setSaves((s) => ({ ...s, [questionId]: 'saving' }))
    if (q.running) return
    q.running = true
    q.done = (async () => {
      while (q.next) {
        const body = q.next
        q.next = null
        try {
          await saveAnswer(test.id, questionId, body.choice, body.flagged)
          q.failed = null
        } catch (err) {
          q.next = null
          q.failed = body
          if (attemptRef.current !== test) break
          if (err instanceof ApiError && err.code === 'test_over') finish()
          else if (err instanceof ApiError && err.status === 404) setPhase('replaced')
          else setSaves((s) => ({ ...s, [questionId]: 'error' }))
          q.running = false
          return
        }
      }
      q.running = false
      if (attemptRef.current === test) setSaves((s) => ({ ...s, [questionId]: 'saved' }))
    })()
  }

  const question = attempt?.questions[index]
  function choose(choice) {
    setAnswers((a) => ({ ...a, [question.id]: choice }))
    queueSave(question.id, choice, flags.includes(question.id))
  }
  function flag() {
    const on = !flags.includes(question.id)
    setFlags((f) => (on ? [...f, question.id] : f.filter((id) => id !== question.id)))
    queueSave(question.id, answers[question.id] ?? null, on)
  }
  function retry() {
    queueSave(question.id, answers[question.id] ?? null, flags.includes(question.id))
  }
  function move(by) {
    if (!mode) {
      setIndex((i) => Math.min(Math.max(i + by, 0), attempt.questions.length - 1))
      return
    }
    const at = mode.list.indexOf(index)
    const next = mode.list[at + by]
    if (next !== undefined) setIndex(next)
  }
  function filter(kind) {
    const list = attempt.questions
      .map((q, i) => i)
      .filter((i) => {
        const id = attempt.questions[i].id
        return kind === 'all' || (kind === 'flagged' ? flags.includes(id) : !(id in answers))
      })
    if (!list.length) return
    setMode(kind === 'all' ? null : { kind, list })
    setIndex(list[0])
    setPhase('question')
  }

  async function begin() {
    setStarting(true)
    setError('')
    try {
      use(await startTest())
      setIndex(0)
      setCurrent(null)
      setPhase('question')
    } catch (err) {
      setError(errorText(err))
    } finally {
      setStarting(false)
    }
  }

  async function carryOn(test) {
    const next = test ?? (await currentTest().catch(() => null))
    if (!next) {
      setPhase('start')
      return
    }
    use(next)
    const firstOpen = next.questions.findIndex((q) => !(q.id in next.answers))
    setIndex(firstOpen < 0 ? 0 : firstOpen)
    setPhase('question') // the clock check marks it at once if its time ran out meanwhile
  }

  async function newer() {
    setPhase('loading')
    try {
      const next = await currentTest()
      if (!next) {
        setPhase('start')
        return
      }
      use(next)
      setIndex(0)
      setPhase('question')
    } catch (err) {
      setError(errorText(err))
      setPhase('error')
    }
  }

  let body
  if (open === false) return <TheoryClosed title="Practice theory test" next={theoryPracticeUrl} />
  if (open === null || phase === 'loading') {
    body = (
      <p className="plan-step__loading" role="status">
        Opening the theory test…
      </p>
    )
  } else if (phase === 'error') {
    body = (
      <>
        <Heading>Practice theory test</Heading>
        <p className="theory-error" role="alert">
          {error}
        </p>
        <div className="results-actions">
          {error === ERRORS.unauthenticated ? (
            <a className="button button--primary" href={loginRedirectUrl(theoryPracticeUrl)}>
              Sign in
            </a>
          ) : (
            <button type="button" className="button button--primary" onClick={() => window.location.reload()}>
              Try again
            </button>
          )}
        </div>
      </>
    )
  } else if (phase === 'start') {
    body = (
      <StartScreen
        current={current}
        latest={latest}
        starting={starting}
        onPractice={() => setPhase('practice')}
        onCarryOn={() => carryOn(current)}
        onLatest={() => {
          setResult(latest)
          setPhase('results')
        }}
      />
    )
  } else if (phase === 'practice') {
    body = <PracticeScreen starting={starting} error={error} onStart={begin} />
  } else if (phase === 'question' && question) {
    body = (
      <QuestionScreen
        key={question.id}
        attempt={attempt}
        index={index}
        mode={mode}
        answers={answers}
        flags={flags}
        save={saves[question.id]}
        left={left}
        onChoose={choose}
        onFlag={flag}
        onRetry={retry}
        onMove={move}
        onReview={() => {
          setMode(null)
          setPhase('review')
        }}
      />
    )
  } else if (phase === 'review') {
    body = (
      <ReviewScreen
        attempt={attempt}
        answers={answers}
        flags={flags}
        saves={saves}
        left={left}
        finishing={finishing}
        error={error}
        onOpen={(i) => {
          setMode(null)
          setIndex(i)
          setPhase('question')
        }}
        onFilter={filter}
        onFinish={finish}
      />
    )
  } else if (phase === 'marking') {
    body = (
      <>
        <Heading>Marking your test</Heading>
        {error ? (
          <>
            <p className="theory-error" role="alert">
              {error}
            </p>
            <div className="results-actions">
              <button type="button" className="button button--primary" onClick={finish}>
                Try again
              </button>
            </div>
          </>
        ) : (
          <p className="plan-step__loading" role="status">
            Time’s up. Marking your answers…
          </p>
        )}
      </>
    )
  } else if (phase === 'results' && result) {
    body = (
      <ResultsScreen
        result={result}
        onAgain={() => {
          setResult(null)
          setPhase('practice')
        }}
      />
    )
  } else if (phase === 'replaced') {
    body = (
      <>
        <Heading>Practice theory test</Heading>
        <p className="theory-notice" role="alert">
          This test was replaced by a newer one, started in another tab or on another device.
        </p>
        <div className="results-actions">
          <button type="button" className="button button--primary" onClick={newer}>
            Carry on with the newer test
          </button>
        </div>
      </>
    )
  }

  return (
    <main className="feedback-page plan-step theory" id="main" tabIndex={-1}>
      <div className="plan-step__inner theory__inner">{body}</div>
    </main>
  )
}
