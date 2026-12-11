'use client'

import { useEffect, useRef, useState } from 'react'
import { assetBase } from '@/lib/site-urls'

/**
 * Home hero background: a 10s 720p H.264 loop with a poster, plus a pause/play button
 * (WCAG 2.2.2: moving content over 5s needs a way to stop it).
 *
 * - Nothing downloads up front (`preload="none"`).
 * - It plays by default only when the visitor allows motion and has data saver off;
 *   otherwise the poster stays until they press play.
 * - The button records the visitor's choice, which beats the default either way.
 * - It also pauses while the hero is off-screen, without changing the button's state.
 *
 * Renders the `aria-hidden` background layer and the button as siblings, because the
 * button must stay reachable by assistive tech.
 */
export default function HeroVideo() {
  const videoRef = useRef(null)
  const [choice, setChoice] = useState(null) // null: follow the default; 'play' | 'pause': the visitor's pick
  const [motionAllowed, setMotionAllowed] = useState(false)
  const [inView, setInView] = useState(true)

  useEffect(() => {
    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)')
    const saveData = navigator.connection?.saveData === true
    const sync = () => setMotionAllowed(!reduceMotion.matches && !saveData)
    sync()
    reduceMotion.addEventListener('change', sync)
    return () => reduceMotion.removeEventListener('change', sync)
  }, [])

  useEffect(() => {
    const hero = videoRef.current?.closest('#center')
    if (!hero || !('IntersectionObserver' in window)) return
    const observer = new IntersectionObserver(([entry]) => setInView(entry.isIntersecting))
    observer.observe(hero)
    return () => observer.disconnect()
  }, [])

  const wantsPlay = choice ? choice === 'play' : motionAllowed

  useEffect(() => {
    const video = videoRef.current
    if (!video) return
    if (wantsPlay && inView) {
      // React sets `muted` as a property only; re-apply it so autoplay is allowed.
      video.muted = true
      video.defaultMuted = true
      video.play().catch(() => {
        /* Autoplay blocked: the poster stays visible. */
      })
    } else {
      video.pause()
    }
  }, [wantsPlay, inView])

  return (
    <>
      <div className="hero__bg" aria-hidden="true">
        <video
          ref={videoRef}
          className="hero__media"
          muted
          loop
          playsInline
          preload="none"
          poster={`${assetBase}hero-poster.jpg`}
        >
          {/* First playable wins: AV1 (Chrome, Edge, Firefox, newer Safari), HEVC (other Safari), then
              H.264 for browsers with neither. AV1 and HEVC are ~1.2 MB at the quality H.264 needs 2.5 MB for. */}
          <source src={`${assetBase}hero-background.av1.mp4`} type='video/mp4; codecs="av01.0.05M.08"' />
          <source src={`${assetBase}hero-background.hevc.mp4`} type='video/mp4; codecs="hvc1.1.6.L93.B0"' />
          <source src={`${assetBase}hero-background.mp4`} type="video/mp4" />
        </video>
        <div className="hero__scrim"></div>
      </div>
      <button
        type="button"
        className="hero__video-toggle"
        aria-label="Pause background video"
        aria-pressed={!wantsPlay}
        onClick={() => setChoice(wantsPlay ? 'pause' : 'play')}
      >
        <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true" focusable="false">
          {wantsPlay ? (
            <path fill="currentColor" d="M4 2.5h3v11H4zM9 2.5h3v11H9z" />
          ) : (
            <path fill="currentColor" d="M4.5 2.2v11.6L13.5 8z" />
          )}
        </svg>
      </button>
    </>
  )
}
