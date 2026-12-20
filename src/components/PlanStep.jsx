'use client'

import { useState } from 'react'
import DoneMark from '@/components/DoneMark'
import { PlanVideoPlayer } from '@/components/PlanVideoDialog'
import { areaProgress, clock, quizBlockers, quizKey, videoKey } from '@/lib/pass-plan-progress'
import { AREA_QUIZ_SIZE, passMark } from '@/lib/pass-plan-quiz'
import { passPlanQuizUrl, passPlanStepUrl, passPlanUrl } from '@/lib/site-urls'
import { fullLabel, moduleNames, videoFor } from '@/lib/test-feedback-data'

/** The area's video, large: a thumbnail until it's pressed, then the player in the same place. */
export function StepVideo({ video, kicker, watched, progress, onProgress }) {
  const [playing, setPlaying] = useState(false)
  if (playing) return <PlanVideoPlayer video={video} progress={progress} onProgress={onProgress} />
  return (
    <div className="plan-video-wrap">
      <button type="button" className="plan-video" onClick={() => setPlaying(true)}>
        <span className="plan-video__thumb">
          {/* sddefault is sharp enough for this size but older videos may lack it; mqdefault always exists. */}
          <img
            src={`https://i.ytimg.com/vi/${video.id}/sddefault.jpg`}
            alt=""
            width="640"
            height="360"
            decoding="async"
            onError={(event) => {
              const img = event.currentTarget
              if (img.src.includes('sddefault')) img.src = `https://i.ytimg.com/vi/${video.id}/mqdefault.jpg`
              else img.hidden = true
            }}
          />
          <span className="plan-video__play" aria-hidden="true"></span>
        </span>
        <span className="plan-video__text">
          <span className="plan-video__kicker">{kicker}</span>
          <span className="plan-video__title">{video.title}</span>
        </span>
      </button>
      {watched ? (
        <DoneMark label="Watched" />
      ) : progress?.at ? (
        <span className="plan-done plan-done--partial">
          Watched {clock(progress.at)} of {clock(progress.len)}
        </span>
      ) : null}
    </div>
  )
}

/** The area's quiz: locked until its video and guidance are done, then a link to it, then the result. */
function StepQuiz({ item, module, done, result }) {
  const blockers = quizBlockers(item, module, done)
  const passed = done.has(quizKey(item.id))
  const href = passPlanQuizUrl(item.id)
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
            {AREA_QUIZ_SIZE} questions on this area. It unlocks when you’ve{' '}
            {blockers.some((task) => task.kind === 'video') ? 'watched the video' : ''}
            {blockers.some((task) => task.kind === 'video') && blockers.some((task) => task.kind === 'guide') ? ' and ' : ''}
            {blockers.some((task) => task.kind === 'guide') ? 'opened all the official guidance' : ''}.
          </p>
        ) : (
          <p>
            {AREA_QUIZ_SIZE} questions on this area. You pass with {passMark(AREA_QUIZ_SIZE)} or more right.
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

/**
 * One area of the pass plan on its own page (/pass-plan/<item id>/), using the whole screen, with
 * links to the areas before and after it. TestPlanner owns the saved state and passes it in.
 * @param {object} props
 * @param {object} props.plan the built plan (src/lib/pass-plan.js)
 * @param {number} props.index which of its items to show
 * @param {Set<string>} props.done ticked videos and guidance
 * @param {Record<string, { at: number, len: number }>} props.watch
 * @param {(key: string, progress: { at: number, len: number }) => void} props.onProgress
 * @param {import('react').ReactNode} props.badges
 * @param {import('react').ReactNode} props.guidance the official guidance links
 * @param {import('react').ReactNode} props.footnote
 * @param {{ score: number, total: number } | undefined} props.quizResult the best result at this area's quiz
 */
export default function PlanStep({ plan, index, done, watch, onProgress, badges, guidance, footnote, quizResult }) {
  const { item } = plan.items[index]
  const video = videoFor(item, plan.module)
  const key = videoKey(video)
  const progress = areaProgress(plan, done)[index]
  const previous = plan.items[index - 1]?.item
  const next = plan.items[index + 1]?.item

  return (
    <>
      <header className="plan-step__head">
        <a className="link plan-step__back" href={`${passPlanUrl}#plan-${item.id}`}>
          <span aria-hidden="true">← </span>All areas
        </a>
        <p className="plan-step__count">
          {moduleNames[plan.module]} · Area {index + 1} of {plan.items.length}
        </p>
        <h1 id="step-title">{fullLabel(item)}</h1>
        {plan.path === 'first' && item.plain ? <p className="plan-step__plain">{item.plain}</p> : null}
        <div className="plan-step__meta">
          {badges}
          <span>
            {progress.done} of {progress.total} done
          </span>
        </div>
      </header>

      <div className="plan-step__body">
        <section className="plan-step__video" aria-label="Video">
          <StepVideo
            video={{ ...video, key }}
            kicker={video.specific ? 'Watch the video' : `More ${moduleNames[plan.module]} advice`}
            watched={done.has(key)}
            progress={watch[key]}
            onProgress={onProgress}
          />
        </section>
        <div className="plan-step__advice">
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
        </div>
        <div className="plan-step__guidance">{guidance}</div>
      </div>

      <StepQuiz item={item} module={plan.module} done={done} result={quizResult} />

      <nav className="plan-step__nav" aria-label="Areas in your plan">
        {previous ? (
          <a className="button button--secondary" href={passPlanStepUrl(previous.id)} rel="prev">
            Previous: {fullLabel(previous)}
          </a>
        ) : null}
        {next ? (
          <a className="button button--primary" href={passPlanStepUrl(next.id)} rel="next">
            Next: {fullLabel(next)}
          </a>
        ) : (
          <a className="button button--primary" href={`${passPlanUrl}#skill-results`}>
            Back to my pass plan
          </a>
        )}
      </nav>
      {footnote}
    </>
  )
}
