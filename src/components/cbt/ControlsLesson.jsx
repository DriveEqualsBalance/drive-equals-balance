'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import CbtRound, { cbtErrorText } from '@/components/cbt/CbtRound'
import ClutchDemo from '@/components/cbt/ClutchDemo'
import { ControlFacts, useShowWorking } from '@/components/cbt/ControlDetails'
import Motorcycle from '@/components/cbt/Motorcycle'
import { STATUS, cbtProgress, controlById, controls, curriculum, lessonApproved, markExplored, objectiveById } from '@/lib/cbt-learning'

const STEPS = [
  { id: 'explore', label: 'Explore' },
  { id: 'clutch', label: 'The clutch' },
  { id: 'check', label: 'Check yourself' },
  { id: 'progress', label: 'Your progress' },
]
/** The controls the syllabus lists; the rest are there to look at, and aren't saved as explored. */
const assessed = controls.filter((control) => control.objective)

const dateLabel = (iso) => new Date(iso).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'Europe/London' })

function Explore({ explored, onExplore, offerBaseline, onBaseline, onNext }) {
  const [selected, setSelected] = useState(null)
  const [active, show] = useShowWorking(selected)
  const control = selected ? controlById[selected] : null
  const pick = (id) => {
    setSelected(id)
    onExplore(id)
  }
  return (
    <>
      {offerBaseline ? (
        <div className="cbt-offer">
          <p>
            <strong>Already know some of this?</strong> Try five questions first to see where you stand, or go straight in
            below.
          </p>
          <button type="button" className="button button--secondary" onClick={onBaseline}>
            Try five questions
          </button>
        </div>
      ) : null}
      <div className="cbt-explore">
        <div>
          <Motorcycle selected={selected} onPick={pick} active={active} explored={explored} />
          <p className="cbt-note">
            A typical geared 125cc motorcycle from the rider’s seat. Yours may be laid out differently, so find each control
            on the bike you’ll ride.
          </p>
        </div>
        <div className="cbt-explore__panel" aria-live="polite">
          {control ? (
            <>
              <h2>{control.name}</h2>
              <p>{control.what}</p>
              <button type="button" className="button button--secondary" onClick={show} disabled={Boolean(active)}>
                {active ? 'Watch the picture' : 'Show me it working'}
              </button>
              <ControlFacts control={control} />
              {control.objective ? null : (
                <p className="cbt-note">Good to know, but not one of the controls the CBT syllabus lists.</p>
              )}
            </>
          ) : (
            <>
              <h2>Tap a control</h2>
              <p>Tap anything with a blue ring to see what it is, what it does and how to use it. Take your time.</p>
            </>
          )}
        </div>
      </div>
      <section aria-labelledby="all-controls">
        <h2 id="all-controls">
          All the controls{' '}
          <span className="cbt-count">
            {assessed.filter(({ id }) => explored.has(id)).length} of {assessed.length} from the syllabus explored
          </span>
        </h2>
        <ul className="cbt-list">
          {controls.map(({ id, name }) => (
            <li key={id}>
              <button type="button" className="cbt-list__item" aria-pressed={selected === id} onClick={() => pick(id)}>
                {name}
                {explored.has(id) ? <span className="cbt-list__tick"> ✓<span className="visually-hidden"> explored</span></span> : null}
              </button>
            </li>
          ))}
        </ul>
      </section>
      <section aria-labelledby="where-fitted">
        <h2 id="where-fitted">On some bikes only</h2>
        <dl className="control-facts">
          {curriculum.whereFitted.map(({ name, text }) => (
            <div key={name}>
              <dt>{name}</dt>
              <dd>{text}</dd>
            </div>
          ))}
        </dl>
      </section>
      <button type="button" className="button button--primary" onClick={onNext}>
        Next: how the clutch works
      </button>
    </>
  )
}

function Check({ onAnswered, onProgress, onLearn }) {
  const [running, setRunning] = useState(false)
  if (running) return <CbtRound kind="practice" onAnswered={onAnswered} onLeave={onProgress} leaveLabel="See your progress" />
  return (
    <div className="quiz__intro">
      <h2>Five questions, on your own</h2>
      <p>
        Each one is about a different control. Some ask you to tap the bike. If you don’t know, say so: it helps us show you
        the right thing next.
      </p>
      <p>Take as many rounds as you like. Anything you miss comes back as a different question.</p>
      <div className="quiz__actions">
        <button type="button" className="button button--primary" onClick={() => setRunning(true)}>
          Start
        </button>
        <button type="button" className="button button--secondary" onClick={onLearn}>
          Go over the controls first
        </button>
      </div>
    </div>
  )
}

/** Why something is on the plan, and when it comes back. */
function planLine(o) {
  if (o.askInstructor) return 'Ask your instructor to go through this one with you.'
  if (o.status === 'needs_revision') return 'You missed this last time. It comes first in your next round.'
  return 'You knew this before. See if it’s stuck.'
}

function Progress({ progress, onCheck }) {
  const plan = progress.objectives.filter((o) => o.askInstructor || o.status === 'needs_revision' || o.status === 'review_due')
  const started = progress.objectives.some((o) => o.attempts > 0)
  return (
    <>
      <section className="cbt-plan" aria-labelledby="cbt-plan-title">
        <h2 id="cbt-plan-title">What to do next</h2>
        {plan.length ? (
          <ul>
            {plan.map((o) => (
              <li key={o.id}>
                <strong>{objectiveById[o.id].title}.</strong> {planLine(o)}
              </li>
            ))}
          </ul>
        ) : (
          <p>{started ? 'Nothing to go over today. Come back on the dates below, or try another round.' : 'Answer a few questions and we’ll show you what to go over.'}</p>
        )}
        <button type="button" className="button button--primary" onClick={onCheck}>
          {started ? 'Another five questions' : 'Try five questions'}
        </button>
      </section>
      <section aria-labelledby="cbt-know-title">
        <h2 id="cbt-know-title">What you know so far</h2>
        <p className="cbt-note">
          This is what your answers show, not how you ride. Only your instructor can check that you can use the controls on a
          real bike, so every one says “not checked yet” for that.
        </p>
        <ul className="cbt-objectives">
          {progress.objectives.map((o) => {
            const objective = objectiveById[o.id]
            return (
              <li key={o.id} className="cbt-objective" data-objective={o.id}>
                <div className="cbt-objective__head">
                  <h3>{objective.title}</h3>
                  <span className={`cbt-status cbt-status--${o.status}`}>{STATUS[o.status]}</span>
                </div>
                <p className="cbt-objective__meta">
                  {o.attempts
                    ? `${o.correct} right, ${o.incorrect} wrong${o.unsure ? `, ${o.unsure} not sure` : ''}`
                    : 'No questions answered yet'}
                  {o.nextReview && o.misses === 0 && o.status !== 'review_due' ? ` · Next review ${dateLabel(o.nextReview)}` : ''}
                </p>
                <p className="cbt-objective__meta">On the bike: not checked yet</p>
                <details>
                  <summary>Where this comes from</summary>
                  <p>
                    {objective.outcome} This covers “{objective.officialItem}” in{' '}
                    <a className="link" href={curriculum.source.url} target="_blank" rel="noreferrer">
                      DVSA’s CBT syllabus, {curriculum.section}
                      <span className="visually-hidden"> (opens in a new tab)</span>
                    </a>
                    , under “What the learner must know and understand”.
                  </p>
                  <p className="cbt-note">Our reference: {o.id} · {objective.requirement}</p>
                </details>
              </li>
            )
          })}
        </ul>
        <p className="cbt-note">
          You’re asked again after 1, 3 and 7 days, then less often. Those gaps are our way of helping you remember, not a
          DVSA rule.
        </p>
      </section>
    </>
  )
}

/**
 * The interactive B1 lesson: explore the controls, see how the clutch works, answer questions, and
 * see what to go over. The step is in the address (#clutch), so a refresh stays where it was;
 * everything learned is in the member's account.
 */
export default function ControlsLesson() {
  const [step, setStep] = useState('explore')
  const [progress, setProgress] = useState(null)
  const [problem, setProblem] = useState('')
  const [baseline, setBaseline] = useState(false)
  const [seen, setSeen] = useState(() => new Set())
  const [round, setRound] = useState(0)
  const topRef = useRef(null)
  const sent = useRef(new Set())

  const refresh = useCallback(async () => {
    try {
      setProgress(await cbtProgress())
      setProblem('')
    } catch (error) {
      setProblem(cbtErrorText(error))
    }
  }, [])
  useEffect(() => {
    refresh()
    const fromHash = () => {
      const id = window.location.hash.slice(1)
      if (STEPS.some((s) => s.id === id)) setStep(id)
    }
    fromHash()
    window.addEventListener('hashchange', fromHash)
    return () => window.removeEventListener('hashchange', fromHash)
  }, [refresh])

  function go(id) {
    window.history.replaceState(null, '', `#${id}`)
    setBaseline(false)
    setStep(id)
    if (id === 'check') setRound((n) => n + 1)
    if (id === 'progress') refresh()
    topRef.current?.focus({ preventScroll: true })
    topRef.current?.scrollIntoView({ block: 'start' })
  }

  // Explored: this visit's, plus those saved to the account (answering a question counts as well).
  const explored = new Set(seen)
  for (const o of progress?.objectives ?? []) if (o.status !== 'not_started') explored.add(objectiveById[o.id].control)
  function explore(id) {
    setSeen((current) => new Set(current).add(id))
    const { objective } = controlById[id]
    if (!objective || sent.current.has(objective)) return
    sent.current.add(objective)
    markExplored(objective).catch(() => sent.current.delete(objective)) // tapping it again tries again
  }

  const untouched = progress && !progress.baseline && progress.objectives.every((o) => o.attempts === 0)
  return (
    <div className="cbt-lesson">
      {lessonApproved ? null : (
        <p className="cbt-draft">Draft for testers. Dan still has to check the wording, the picture and the questions.</p>
      )}
      <nav className="cbt-steps" aria-label="Lesson steps" ref={topRef} tabIndex={-1}>
        <ol>
          {STEPS.map(({ id, label }, i) => (
            <li key={id}>
              <button type="button" className="cbt-steps__step" aria-current={step === id ? 'step' : undefined} onClick={() => go(id)}>
                <span aria-hidden="true">{i + 1}. </span>
                {label}
              </button>
            </li>
          ))}
        </ol>
      </nav>
      {problem ? (
        <div className="quiz__error" role="alert">
          <p>We couldn’t load your progress. {problem}</p>
          <button type="button" className="button button--secondary" onClick={refresh}>
            Try again
          </button>
        </div>
      ) : null}

      {step === 'explore' && baseline ? (
        <CbtRound kind="baseline" onAnswered={() => {}} onLeave={() => {
          setBaseline(false)
          refresh()
        }} leaveLabel="Explore the controls" />
      ) : null}
      {step === 'explore' && !baseline ? (
        <Explore
          explored={explored}
          onExplore={explore}
          offerBaseline={untouched}
          onBaseline={() => setBaseline(true)}
          onNext={() => go('clutch')}
        />
      ) : null}
      {step === 'clutch' ? (
        <>
          <div className="cbt-prose">
            <h2>How the clutch works</h2>
            <p>
              The engine keeps turning whenever it’s running. The clutch lets you choose how much of that reaches the back
              wheel. That’s how you can wait at a junction with the engine on, then set off smoothly.
            </p>
          </div>
          <ClutchDemo />
          <button type="button" className="button button--primary" onClick={() => go('check')}>
            Next: check yourself
          </button>
        </>
      ) : null}
      {step === 'check' ? (
        <Check key={round} onAnswered={refresh} onProgress={() => go('progress')} onLearn={() => go('explore')} />
      ) : null}
      {step === 'progress' && progress ? <Progress progress={progress} onCheck={() => go('check')} /> : null}
      {step === 'progress' && !progress && !problem ? (
        <p className="plan-step__loading" role="status">
          Loading your progress…
        </p>
      ) : null}
    </div>
  )
}
