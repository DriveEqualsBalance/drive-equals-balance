'use client'

import { useEffect, useState } from 'react'
import ClutchDemo from '@/components/cbt/ClutchDemo'
import Motorcycle from '@/components/cbt/Motorcycle'
import { controlById, curriculum, objectiveById } from '@/lib/cbt-learning'
import { videos } from '@/lib/test-feedback-data'

const SHOW_MS = 2600

/** Shows a control working for a moment, then puts it back: `[active, show]`. */
export function useShowWorking(control) {
  const [active, setActive] = useState(null)
  useEffect(() => setActive(null), [control])
  useEffect(() => {
    if (!active) return
    const timer = setTimeout(() => setActive(null), SHOW_MS)
    return () => clearTimeout(timer)
  }, [active])
  return [active, () => setActive(control)]
}

/** Everything about one control: the questions Dan's brief says each must answer. */
export function ControlFacts({ control }) {
  const facts = [
    ['Where is it?', control.where],
    ['What does it do?', control.does],
    ['How do you use it?', control.how],
    ['When?', control.when],
    ['What happens?', control.happens],
    ['Common mistake', control.mistakes],
  ]
  return (
    <dl className="control-facts">
      {facts.map(([term, text]) => (
        <div key={term}>
          <dt>{term}</dt>
          <dd>{text}</dd>
        </div>
      ))}
    </dl>
  )
}

/** The teaching again after two misses in a row: the animation or picture, why, a video and the syllabus. */
export function LookAgain({ objectiveId, support }) {
  const objective = objectiveById[objectiveId]
  const control = controlById[objective.control]
  const [active, show] = useShowWorking(control.id)
  const video = objective.video ? videos[objective.video] : null
  return (
    <section className="look-again" aria-labelledby="look-again-title">
      <h3 id="look-again-title">{support ? 'Let’s get you some help with this one' : 'Let’s take another look'}</h3>
      <p>
        {support
          ? `The ${objective.title.toLowerCase()} is still proving tricky, and that’s fine. We’ve put it on your plan. Ask your instructor to go through it with you on the bike.`
          : 'You’ve found this one tricky twice. Here’s how it works, and next time you’ll get a different question.'}
      </p>
      {control.id === 'clutch' ? (
        <ClutchDemo headingLevel="h4" />
      ) : (
        <>
          <Motorcycle selected={control.id} active={active} />
          <button type="button" className="button button--secondary" onClick={show} disabled={Boolean(active)}>
            Show me the {control.name.toLowerCase()} working
          </button>
        </>
      )}
      <ControlFacts control={control} />
      <ul className="look-again__links">
        {video ? (
          <li>
            <a className="link" href={`https://www.youtube.com/watch?v=${video.id}`} target="_blank" rel="noreferrer">
              Watch Dan’s video: {video.title}
              <span className="visually-hidden"> (opens in a new tab)</span>
            </a>
          </li>
        ) : null}
        <li>
          <a className="link" href={curriculum.source.url} target="_blank" rel="noreferrer">
            Read the CBT syllabus, section {curriculum.section}
            <span className="visually-hidden"> (opens in a new tab)</span>
          </a>
        </li>
      </ul>
    </section>
  )
}
