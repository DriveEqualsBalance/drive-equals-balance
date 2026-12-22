'use client'

import { useEffect, useRef, useState } from 'react'
import { NotOpen } from '@/components/Course'
import StageBadge from '@/components/StageBadge'
import { useAlpha } from '@/hooks/useAlpha'
import { loginRedirectUrl } from '@/lib/api'
import { hasSignedInHint } from '@/lib/pass-plan-account'
import { hazardPerceptionUrl, theoryExpectUrl, theoryPracticeUrl, theoryResultUrl, theoryTestUrl, theoryTopicUrl } from '@/lib/site-urls'
import { TEST, currentTest, theoryProgress } from '@/lib/theory-test'
import { ProficiencyBar, formatWhen } from './TheoryProgress'
import { ERRORS, errorText } from './TheoryStudy'

const RING = 140
const STROKE = 14

/**
 * How far the member is towards proficient in every topic: each topic's run (out of 10) added
 * up, as a share of 14 × 10. It moves with every quiz passed, and back with every one failed.
 */
function overall(topics) {
  const target = topics.reduce((sum, t) => sum + t.target, 0)
  const run = topics.reduce((sum, t) => sum + (t.proficient ? t.target : Math.min(t.streak, t.target)), 0)
  return target ? Math.round((run / target) * 100) : 0
}

/** The overall doughnut, with the percentage in the middle. */
function Doughnut({ percent }) {
  const r = (RING - STROKE) / 2
  return (
    <svg
      className="theory-dash__ring"
      width={RING}
      height={RING}
      viewBox={`0 0 ${RING} ${RING}`}
      role="img"
      aria-label={`${percent}% of the way to proficient in every topic`}
    >
      <circle className="theory-dash__ring-track" cx={RING / 2} cy={RING / 2} r={r} pathLength="100" />
      {percent > 0 ? (
        <circle
          className={`theory-dash__ring-fill${percent === 100 ? ' theory-dash__ring-fill--done' : ''}`}
          cx={RING / 2}
          cy={RING / 2}
          r={r}
          pathLength="100"
          strokeDasharray={`${percent} 100`}
          transform={`rotate(-90 ${RING / 2} ${RING / 2})`}
        />
      ) : null}
      <text className="theory-dash__ring-percent" x="50%" y="50%" textAnchor="middle" dy="0.1em" aria-hidden="true">
        {percent}%
      </text>
      <text className="theory-dash__ring-label" x="50%" y="50%" textAnchor="middle" dy="1.9em" aria-hidden="true">
        to proficient
      </text>
    </svg>
  )
}

/** The numbers beside the doughnut. */
function Stats({ topics, tests }) {
  const proficient = topics.filter((t) => t.proficient).length
  const passedTests = tests.filter((t) => t.passed).length
  const best = tests.length ? Math.max(...tests.map((t) => t.score)) : null
  const quizzes = topics.reduce((sum, t) => sum + t.passed, 0)
  return (
    <dl className="theory-dash__stats">
      <div>
        <dt>Topics proficient</dt>
        <dd>
          {proficient} of {topics.length}
        </dd>
      </div>
      <div>
        <dt>Practice tests passed</dt>
        <dd>{tests.length ? `${passedTests} of ${tests.length}` : 'None yet'}</dd>
      </div>
      <div>
        <dt>Best test score</dt>
        <dd>{best === null ? 'None yet' : `${best} of ${TEST.size}`}</dd>
      </div>
      <div>
        <dt>Topic quizzes passed</dt>
        <dd>{quizzes}</dd>
      </div>
    </dl>
  )
}

/** The practice test's card: carry on, or start one, with the last result if there is one. */
function PracticeCard({ current, last }) {
  let status
  if (current) status = 'You have a test in progress. Carry on where you left off.'
  else if (last)
    status = `Your last test: ${last.score} of ${last.total}, ${last.passed ? 'passed' : 'not passed'} (${formatWhen(last.finishedAt)}).`
  else status = `${TEST.size} questions in ${TEST.minutes} minutes, set out like the real test. You pass with ${TEST.passMark}.`
  return (
    <li className="theory-dash__card theory-dash__card--main">
      <h2 className="theory__subtitle">Practice theory test</h2>
      <p>{status}</p>
      <a className="button button--primary" href={theoryPracticeUrl}>
        {current ? 'Carry on with your test' : last ? 'Take another test' : 'Start a practice test'}
      </a>
    </li>
  )
}

/** The member's finished practice tests, newest first, each opening its result. */
function TestList({ tests }) {
  if (!tests.length) return <p className="quiz-history__empty">No tests yet. Each one you finish is kept here.</p>
  return (
    <ol className="quiz-history">
      {tests.map((t) => (
        <li key={t.id} className={`quiz-history__item quiz-history__item--test${t.passed ? ' quiz-history__item--passed' : ''}`}>
          <span className="quiz-history__when">{formatWhen(t.finishedAt)}</span>
          <span className="quiz-history__score">
            {t.score} of {t.total}
          </span>
          <span className="quiz-history__status">
            {t.passed ? 'Passed' : 'Not passed'}
            {t.timedOut ? ', time ran out' : ''}
          </span>
          <a className="button button--quiet" href={theoryResultUrl(t.id)}>
            View<span className="visually-hidden"> the test from {formatWhen(t.finishedAt)}</span>
          </a>
        </li>
      ))}
    </ol>
  )
}

const TABS = [
  { id: 'topics', label: () => 'Your topics' },
  { id: 'tests', label: (tests) => `Your tests (${tests.length})` },
]

/** The tab a link asked for (#tests, from a result's "Back to the theory test"), else topics. */
const askedTab = () => (window.location.hash === '#tests' ? 'tests' : 'topics')

/**
 * Your topics and Your tests as two tabs (the ARIA tabs pattern): the arrow keys, Home and End
 * move between them; the one open is kept in the address (#tests) so a link can open it.
 * Only rendered once progress is loaded, so it can read the address as it starts.
 */
function ProgressTabs({ topics, tests }) {
  const [open, setOpen] = useState(askedTab)
  const refs = useRef({})

  function choose(id, focus = false) {
    setOpen(id)
    window.history.replaceState(null, '', id === 'tests' ? '#tests' : window.location.pathname + window.location.search)
    if (focus) refs.current[id]?.focus()
  }
  function onKeyDown(event) {
    const at = TABS.findIndex((t) => t.id === open)
    const to = { ArrowRight: at + 1, ArrowLeft: at - 1, Home: 0, End: TABS.length - 1 }[event.key]
    if (to === undefined) return
    event.preventDefault()
    choose(TABS[(to + TABS.length) % TABS.length].id, true)
  }

  return (
    <div className="theory-tabs">
      <div className="theory-tabs__list" role="tablist" aria-label="Your topics and tests">
        {TABS.map((t) => (
          <button
            key={t.id}
            ref={(el) => (refs.current[t.id] = el)}
            type="button"
            role="tab"
            id={`tab-${t.id}`}
            className="theory-tabs__tab"
            aria-selected={open === t.id}
            aria-controls={`panel-${t.id}`}
            tabIndex={open === t.id ? 0 : -1}
            onClick={() => choose(t.id)}
            onKeyDown={onKeyDown}
          >
            {t.label(tests)}
          </button>
        ))}
      </div>
      <div
        className="theory-tabs__panel"
        role="tabpanel"
        id="panel-topics"
        aria-labelledby="tab-topics"
        tabIndex={0}
        hidden={open !== 'topics'}
      >
        <p className="theory__note">Pass 10 quizzes in a row on a topic to be proficient in it.</p>
        <ul className="proficiency-list">
          {topics.map((t) => (
            <li key={t.topic}>
              <ProficiencyBar
                progress={t}
                label={
                  <a className="link" href={theoryTopicUrl(t.topic)}>
                    {t.title}
                  </a>
                }
              />
            </li>
          ))}
        </ul>
      </div>
      <div
        className="theory-tabs__panel"
        role="tabpanel"
        id="panel-tests"
        aria-labelledby="tab-tests"
        tabIndex={0}
        hidden={open !== 'tests'}
      >
        <TestList tests={tests} />
      </div>
    </div>
  )
}

/**
 * The theory test's dashboard (Alpha, /theory-test/): how far the member is towards proficient in
 * every topic, their numbers, the practice test (carry on or start), the hazard perception clip
 * and what to expect, then each topic's run and every practice test taken.
 */
export default function TheoryDashboard() {
  const alpha = useAlpha()
  const [data, setData] = useState(null)
  const [error, setError] = useState('')
  const [tries, setTries] = useState(0)

  useEffect(() => {
    if (alpha !== true) return
    let live = true
    setError('')
    Promise.all([theoryProgress(), currentTest()])
      .then(([progress, current]) => live && setData({ ...progress, current }))
      .catch((err) => live && setError(errorText(err)))
    return () => {
      live = false
    }
  }, [alpha, tries])

  if (alpha === false) return <NotOpen signedIn={hasSignedInHint()} title="The theory test isn’t open yet" />

  return (
    <main className="feedback-page plan-step theory theory-dash" id="main" tabIndex={-1}>
      <div className="plan-step__inner theory__inner theory-dash__inner">
        <h1 className="theory__title">
          Theory test <StageBadge stage="alpha" />
        </h1>
        <p className="theory__lede">
          Practise for the motorcycle theory test: full tests set out like the real one, a hazard perception clip, and quizzes on each of
          the 14 topics.
        </p>

        {error ? (
          <>
            <p className="theory-error" role="alert">
              {error}
            </p>
            <div className="results-actions">
              {error === ERRORS.unauthenticated ? (
                <a className="button button--primary" href={loginRedirectUrl(theoryTestUrl)}>
                  Sign in
                </a>
              ) : (
                <button type="button" className="button button--primary" onClick={() => setTries(tries + 1)}>
                  Try again
                </button>
              )}
            </div>
          </>
        ) : !data ? (
          <p className="plan-step__loading" role="status">
            Loading your progress…
          </p>
        ) : (
          <>
            <section className="theory-dash__summary" aria-labelledby="dash-progress-heading">
              <h2 className="visually-hidden" id="dash-progress-heading">
                Your progress
              </h2>
              <Doughnut percent={overall(data.topics)} />
              <Stats topics={data.topics} tests={data.tests} />
            </section>

            <ul className="theory-dash__cards">
              <PracticeCard current={data.current} last={data.tests[0]} />
              <li className="theory-dash__card">
                <h2 className="theory__subtitle">
                  Hazard perception <StageBadge stage="alpha" />
                </h2>
                <p>One trial clip, scored like the real test: spot the developing hazard as early as you can.</p>
                <a className="button button--secondary" href={hazardPerceptionUrl}>
                  Try the clip
                </a>
              </li>
              <li className="theory-dash__card">
                <h2 className="theory__subtitle">What to expect</h2>
                <p>How the real test works on the day, the pass marks, and the help you can ask for.</p>
                <a className="button button--secondary" href={theoryExpectUrl}>
                  Read what to expect
                </a>
              </li>
            </ul>

            <ProgressTabs topics={data.topics} tests={data.tests} />
          </>
        )}
      </div>
    </main>
  )
}
