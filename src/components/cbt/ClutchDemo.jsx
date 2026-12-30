'use client'

import { useEffect, useId, useRef, useState } from 'react'
import { CLUTCH_DRIVE, clutchState } from '@/lib/cbt-learning'

const ENGINE_SPEED = 150 // degrees a second on screen; not a real engine speed
const STEP_MS = 900
const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches

/**
 * How the clutch works, on Dan's ten-position model: 1 is the lever pulled in, 10 is let go, and
 * drive starts at about 5 to 6. The learner moves the lever, or plays it, slows it down, pauses it
 * and plays it again. The engine and wheel only turn while something is happening, and Pause stops
 * everything. With reduced motion they don't turn at all: the words and the gap carry it.
 */
export default function ClutchDemo({ headingLevel: Heading = 'h3' }) {
  const [position, setPosition] = useState(1)
  const [playing, setPlaying] = useState(false)
  const [turning, setTurning] = useState(false)
  const [slow, setSlow] = useState(false)
  const [stalled, setStalled] = useState(false)
  const engineRef = useRef(null)
  const wheelRef = useRef(null)
  const id = useId()
  const drive = CLUTCH_DRIVE[position]
  const state = stalled
    ? { label: 'The engine stalled', text: 'All the drive arrived at once and the engine couldn’t cope. Pull the lever back in and try letting it out slowly.' }
    : clutchState(position)

  // The demonstration: let the lever out one position at a time, waiting longer at the biting point.
  useEffect(() => {
    if (!playing) return
    if (position === 10) {
      setPlaying(false)
      return
    }
    const wait = STEP_MS * (position === 5 || position === 6 ? 2 : 1) * (slow ? 2.5 : 1)
    const timer = setTimeout(() => setPosition(position + 1), wait)
    return () => clearTimeout(timer)
  }, [playing, position, slow])

  // Turn the engine side at a steady speed and the wheel by however much drive reaches it.
  useEffect(() => {
    if (!turning || stalled || reducedMotion()) return
    let frame
    let last
    const tick = (now) => {
      const turned = ((now - (last ?? now)) / 1000) * ENGINE_SPEED * (slow ? 0.35 : 1)
      last = now
      for (const [ref, by] of [[engineRef, turned], [wheelRef, turned * drive]]) {
        const el = ref.current
        if (!el) continue
        const angle = (Number(el.dataset.angle || 0) + by) % 360
        el.dataset.angle = angle
        el.setAttribute('transform', `rotate(${angle})`)
      }
      frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [turning, stalled, slow, drive])

  function move(next) {
    setPlaying(false)
    setStalled(false)
    setTurning(true)
    setPosition(next)
  }
  function play() {
    if (stalled || position === 10) setPosition(1)
    setStalled(false)
    setTurning(true)
    setPlaying(true)
  }
  function pause() {
    setPlaying(false)
    setTurning(false)
  }
  function letGo() {
    setPlaying(false)
    setTurning(false)
    setPosition(10)
    setStalled(true)
  }

  const gap = (1 - Math.min(1, Math.max(0, (position - 1) / 4))) * 44 // the plates meet at 5
  return (
    <section className="clutch" aria-labelledby={`${id}-title`}>
      <Heading className="clutch__title" id={`${id}-title`}>
        Let the clutch out
      </Heading>
      <p>The engine is running and the bike is in first gear. Move the lever and watch when the wheel starts to turn.</p>

      <svg className="clutch__picture" viewBox="0 -100 720 400" role="img" aria-label={`${state.label}. ${state.text}`}>
        <rect className="clutch-grip" x="230" y="-14" width="180" height="26" rx="10" />
        <path className="clutch-lever" d="M428 -28 L236 -28" style={{ transformOrigin: '428px -28px', transform: `rotate(${(position - 1) * 1.7}deg)` }} />
        <text className="clutch-label" x="330" y="42" textAnchor="middle">Lever</text>
        <g transform="translate(150 150)">
          <circle className="clutch-engine" r="86" />
          <g ref={engineRef}>
            <path className="clutch-spokes" d="M0 -78 V78 M-78 0 H78 M-55 -55 L55 55 M-55 55 L55 -55" />
            <circle className="clutch-mark" cy="-64" r="9" />
          </g>
          <circle className="clutch-hub" r="22" />
        </g>
        <rect className="clutch-shaft" x="236" y="141" width={74 - gap / 2} height="18" />
        <rect className={`clutch-plate${drive ? ' clutch-plate--touching' : ''}`} x={310 - gap / 2} y="78" width="20" height="144" rx="5" />
        <rect className={`clutch-plate${drive ? ' clutch-plate--touching' : ''}`} x={330 + gap / 2} y="78" width="20" height="144" rx="5" />
        <rect className="clutch-shaft" x={350 + gap / 2} y="141" width={114 - gap / 2} height="18" />
        <g transform="translate(560 150)">
          <circle className="clutch-tyre" r="96" />
          <circle className="clutch-rim" r="74" />
          <g ref={wheelRef}>
            <path className="clutch-spokes" d="M0 -72 V72 M-72 0 H72 M-51 -51 L51 51 M-51 51 L51 -51" />
            <circle className="clutch-mark" cy="-60" r="9" />
          </g>
          <circle className="clutch-hub" r="18" />
        </g>
        <text className="clutch-label" x="150" y="282" textAnchor="middle">Engine</text>
        <text className="clutch-label" x="330" y="282" textAnchor="middle">Clutch plates</text>
        <text className="clutch-label" x="560" y="282" textAnchor="middle">Back wheel</text>
      </svg>

      <div className="clutch__control">
        <label htmlFor={`${id}-lever`}>Clutch lever</label>
        <input
          id={`${id}-lever`}
          className="clutch__range"
          type="range"
          min="1"
          max="10"
          step="1"
          value={position}
          aria-valuetext={`${position} of 10: ${state.label}`}
          onChange={(event) => move(Number(event.target.value))}
        />
        <div className="clutch__scale" aria-hidden="true">
          {Object.keys(CLUTCH_DRIVE).map((n) => (
            <span key={n} className={`clutch__step${n === '5' || n === '6' ? ' clutch__step--bite' : ''}${Number(n) === position ? ' clutch__step--now' : ''}`}>
              {n}
            </span>
          ))}
        </div>
        <div className="clutch__ends" aria-hidden="true">
          <span>1: pulled in</span>
          <span>10: let go</span>
        </div>
      </div>

      <div className="clutch__state" role="status">
        <p className="clutch__label">{state.label}</p>
        <p>{state.text}</p>
      </div>

      <div className="clutch__actions">
        {playing || turning ? (
          <button type="button" className="button button--primary" onClick={pause}>
            Pause
          </button>
        ) : (
          <button type="button" className="button button--primary" onClick={play}>
            {position === 1 && !stalled ? 'Play it for me' : position === 10 || stalled ? 'Play it again' : 'Carry on'}
          </button>
        )}
        <button type="button" className="button button--secondary" onClick={letGo}>
          Let go too fast
        </button>
        <button type="button" className="button button--secondary" aria-pressed={slow} onClick={() => setSlow(!slow)}>
          Slow motion: {slow ? 'on' : 'off'}
        </button>
      </div>
      <p className="clutch__note">
        This is Dan’s ten-step way of picturing it, not a measurement or a DVSA rule. The biting point is in a different
        place on every bike, so you’ll find it on yours with your instructor.
      </p>
    </section>
  )
}
