'use client'

import { useEffect, useRef, useState } from 'react'
import StageBadge from '@/components/StageBadge'
import { useStageAccess } from '@/hooks/useStageAccess'
import { THEORY_STAGE } from '@/lib/course-list'
import { scoreClip } from '@/lib/hazard-score'
import { hazardPerceptionUrl, theoryTestUrl } from '@/lib/site-urls'
import TheoryClosed from './TheoryClosed'
import { clipSideRoad as clip } from './hazard/clip-side-road'

/**
 * Tests can start the clip part-way and speed it up (?t0=<seconds>&speed=<n>), in the e2e build
 * only: real builds always play the whole clip at normal speed.
 */
function playback() {
  if (!process.env.NEXT_PUBLIC_E2E || typeof window === 'undefined') return { t0: 0, speed: 1 }
  const params = new URLSearchParams(window.location.search)
  const t0 = Number(params.get('t0'))
  const speed = Number(params.get('speed'))
  return { t0: t0 > 0 && t0 < clip.duration ? t0 : 0, speed: speed > 0 ? speed : 1 }
}

const percent = (t) => `${((t / clip.duration) * 100).toFixed(2)}%`
const seconds = (t) => `${t.toFixed(1)}s`

function Heading({ children }) {
  const ref = useRef(null)
  useEffect(() => {
    ref.current?.focus()
  }, [children])
  return (
    <h1 className="theory__title" tabIndex={-1} ref={ref}>
      {children}
    </h1>
  )
}

/** The replay's timeline: the scoring window in its 5 parts, and each response. */
function Timeline({ clicks, at }) {
  return (
    <div className="hazard-timeline" aria-hidden="true">
      {clip.hazards.map((h) => (
        <div key={h.start} className="hazard-timeline__window" style={{ left: percent(h.start), width: percent(h.end - h.start) }}>
          {[5, 4, 3, 2, 1].map((points) => (
            <span key={points} className={`hazard-timeline__band hazard-timeline__band--${points}`}>
              {points}
            </span>
          ))}
        </div>
      ))}
      {clicks.map((t, i) => (
        <span key={i} className="hazard-timeline__click" style={{ left: percent(t) }} />
      ))}
      <span className="hazard-timeline__at" style={{ left: percent(at) }} />
    </div>
  )
}

/**
 * The hazard perception trial: one computer-made clip (three.js), played like the real test. An
 * instructions screen, then the clip plays through with no controls; a click, tap or Space press
 * anywhere is a response and shows a flag. Leaving the page mid-clip voids the attempt. Then the
 * score out of 5 and a replay with the scoring window. Not saved.
 */
export default function HazardPerception() {
  const open = useStageAccess(THEORY_STAGE)
  const [phase, setPhase] = useState('instructions') // instructions | playing | result | void | unsupported
  const [flags, setFlags] = useState([])
  const [result, setResult] = useState(null)
  const [replayAt, setReplayAt] = useState(clip.hazards[0].start - 6)
  const [replaying, setReplaying] = useState(false)
  const [ready, setReady] = useState(false) // the scene is built: three.js can take a while on a phone
  const canvasRef = useRef(null)
  const sceneRef = useRef(null)
  const clicksRef = useRef([])

  // The scene: built once the canvas is on the page, kept for the replay, thrown away on leaving.
  useEffect(() => {
    if (open !== true || !canvasRef.current) return
    let scene
    let observer
    let live = true
    import('./hazard/scene')
      .then(({ createScene }) => {
        if (!live) return
        try {
          scene = createScene(canvasRef.current, clip)
        } catch {
          setPhase('unsupported')
          return
        }
        sceneRef.current = scene
        scene.render(playback().t0)
        setReady(true)
        observer = new ResizeObserver(() => scene.resize())
        observer.observe(canvasRef.current)
      })
      .catch(() => live && setPhase('unsupported'))
    return () => {
      live = false
      observer?.disconnect()
      scene?.dispose()
      sceneRef.current = null
      setReady(false)
    }
  }, [open])

  // Playing: clip time from the wall clock, responses from anywhere, void if the page is hidden.
  useEffect(() => {
    if (phase !== 'playing') return
    const { t0, speed } = playback()
    const started = performance.now()
    const clipTime = () => t0 + ((performance.now() - started) / 1000) * speed
    let frame = 0
    const tick = () => {
      const t = clipTime()
      if (t >= clip.duration) {
        const clicks = clicksRef.current
        setResult({ ...scoreClip(clip, clicks), clicks })
        setReplayAt(clip.hazards[0].start - 6)
        setPhase('result')
        return
      }
      sceneRef.current?.render(t)
      frame = requestAnimationFrame(tick)
    }
    const respond = () => {
      const t = clipTime()
      clicksRef.current = [...clicksRef.current, t]
      setFlags(clicksRef.current)
    }
    const onPointer = (event) => {
      if (event.button === 0 || event.pointerType !== 'mouse') respond()
    }
    const onKey = (event) => {
      if (event.code !== 'Space' || event.repeat) return
      event.preventDefault()
      respond()
    }
    const onHidden = () => {
      if (document.visibilityState === 'hidden') setPhase('void')
    }
    frame = requestAnimationFrame(tick)
    window.addEventListener('pointerdown', onPointer)
    window.addEventListener('keydown', onKey)
    document.addEventListener('visibilitychange', onHidden)
    return () => {
      cancelAnimationFrame(frame)
      window.removeEventListener('pointerdown', onPointer)
      window.removeEventListener('keydown', onKey)
      document.removeEventListener('visibilitychange', onHidden)
    }
  }, [phase])

  // The replay: draw the chosen moment; Play runs through the window at normal speed.
  useEffect(() => {
    if (phase === 'result' && !replaying) sceneRef.current?.render(replayAt)
  }, [phase, replayAt, replaying])
  useEffect(() => {
    if (!replaying) return
    const from = replayAt >= clip.hazards[0].end + 4 ? clip.hazards[0].start - 6 : replayAt
    const stop = clip.hazards[0].end + 4
    const started = performance.now()
    let frame = 0
    const tick = () => {
      const t = Math.min(from + (performance.now() - started) / 1000, stop)
      sceneRef.current?.render(t)
      setReplayAt(t)
      if (t >= stop) setReplaying(false)
      else frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [replaying])

  function start() {
    clicksRef.current = []
    setFlags([])
    setResult(null)
    setReplaying(false)
    // After this click's own pointerdown, so starting isn't a response.
    setPhase('playing')
  }

  if (open === false) return <TheoryClosed title="Hazard perception" next={hazardPerceptionUrl} />

  const playing = phase === 'playing'
  const hazard = clip.hazards[0]
  return (
    <main className={`feedback-page plan-step theory hazard${playing ? ' hazard--playing' : ''}`} id="main" tabIndex={-1}>
      <div className="plan-step__inner theory__inner">
        {open === null ? (
          <p className="plan-step__loading" role="status">
            Opening the hazard perception clip…
          </p>
        ) : null}

        {open && phase === 'instructions' ? (
          <div className="hazard-instructions">
            <Heading>Hazard perception</Heading>
            <p className="theory__lede">
              A trial clip, made on the computer. <StageBadge stage={THEORY_STAGE} />
            </p>
            <ul className="theory-rules">
              <li>The clip shows about a minute of riding through a town, from the rider’s seat.</li>
              <li>
                It has one <strong>developing hazard</strong>: something that would make you slow down or change
                direction.
              </li>
              <li>Click, tap or press Space as soon as you see it start to develop. The sooner you respond, the more you score, up to 5.</li>
              <li>Responding to other things doesn’t lose points, but clicking too often or in a pattern scores 0.</li>
              <li>As in the real test, the clip can’t be paused or replayed until the end. If you leave the page while it plays, the attempt doesn’t count.</li>
            </ul>
            <p className="theory__note">The real test has 14 clips like this, with 15 hazards to spot.</p>
            <div className="results-actions">
              <button type="button" className="button button--primary" onClick={start} disabled={!ready}>
                {ready ? 'Start clip' : 'Loading the clip…'}
              </button>
              <a className="button button--secondary" href={theoryTestUrl}>
                Back to the theory test
              </a>
            </div>
          </div>
        ) : null}

        {open && phase === 'void' ? (
          <>
            <Heading>This attempt doesn’t count</Heading>
            <p>You left the page while the clip was playing. In the real test the clip can’t be paused.</p>
            <div className="results-actions">
              <button type="button" className="button button--primary" onClick={() => setPhase('instructions')}>
                Start again
              </button>
            </div>
          </>
        ) : null}

        {open && phase === 'unsupported' ? (
          <>
            <Heading>The clip can’t play here</Heading>
            <p>This browser can’t show 3D graphics (WebGL). Try another browser, or turn on hardware acceleration.</p>
          </>
        ) : null}

        {open && phase === 'result' && result ? (
          <>
            <Heading>{result.tooMany ? 'Clicked too often' : `You scored ${result.score} out of 5`}</Heading>
            {result.tooMany ? (
              <p>You responded too often or in a pattern, so this clip scores 0, as it would in the real test.</p>
            ) : result.score === 0 ? (
              <p>No response landed in the scoring window.</p>
            ) : null}
            <p>{clip.explain}</p>
          </>
        ) : null}

        <div
          className={`hazard-stage${open && phase !== 'unsupported' && phase !== 'void' ? '' : ' hazard-stage--hidden'}`}
          data-playing={playing}
        >
          <canvas ref={canvasRef} className="hazard-canvas" aria-label="Hazard perception clip" role="img" />
          {playing ? (
            <ol className="hazard-flags" aria-label="Your responses">
              {flags.map((t, i) => (
                <li key={i}>
                  <span className="visually-hidden">Response {i + 1}</span>
                </li>
              ))}
            </ol>
          ) : null}
        </div>

        {open && phase === 'result' && result ? (
          <section className="hazard-replay" aria-labelledby="replay-title">
            <h2 className="theory__subtitle" id="replay-title">
              Replay
            </h2>
            <Timeline clicks={result.clicks} at={replayAt} />
            <p className="theory__note">
              The scoring window ran from {seconds(hazard.start)} to {seconds(hazard.end)}, in 5 parts worth 5 down to 1.
              {result.clicks.length
                ? ` You responded at ${result.clicks.map(seconds).join(', ')}.`
                : ' You didn’t respond.'}
            </p>
            <label className="hazard-scrub">
              <span>Clip time</span>
              <input
                type="range"
                min={0}
                max={clip.duration}
                step={0.1}
                value={replayAt}
                onChange={(event) => {
                  setReplaying(false)
                  setReplayAt(Number(event.target.value))
                }}
              />
              <output>{seconds(replayAt)}</output>
            </label>
            <div className="results-actions">
              <button type="button" className="button button--primary" onClick={() => setReplaying(!replaying)}>
                {replaying ? 'Pause replay' : 'Play the hazard'}
              </button>
              <button type="button" className="button button--secondary" onClick={() => setPhase('instructions')}>
                Try the clip again
              </button>
              <a className="button button--secondary" href={theoryTestUrl}>
                Back to the theory test
              </a>
            </div>
          </section>
        ) : null}
      </div>
    </main>
  )
}
