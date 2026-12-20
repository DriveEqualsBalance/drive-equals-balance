'use client'

import { useState } from 'react'
import DoneMark from '@/components/DoneMark'
import { PlanVideoPlayer } from '@/components/PlanVideoDialog'
import { areaProgress, clock, videoKey } from '@/lib/pass-plan-progress'
import { passPlanStepUrl, passPlanUrl } from '@/lib/site-urls'
import { fullLabel, moduleNames, videoFor } from '@/lib/test-feedback-data'

/** The area's video, large: a thumbnail until it's pressed, then the player in the same place. */
function StepVideo({ video, kicker, watched, progress, onProgress }) {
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
 */
export default function PlanStep({ plan, index, done, watch, onProgress, badges, guidance, footnote }) {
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
