'use client'

import { useEffect, useRef } from 'react'
import { assetBase } from '@/lib/site-urls'

/**
 * Looping, muted background video for the home hero: a 10s 720p H.264 MP4 with a poster.
 * Nothing downloads up front (`preload="none"`). The effect plays it only when the visitor
 * allows motion and has data saver off; otherwise the poster stays.
 * React sets `muted` as a property only, so the effect re-applies it before play().
 */
export default function HeroVideo() {
  const videoRef = useRef(null)

  useEffect(() => {
    const heroVideo = videoRef.current
    if (!heroVideo) return
    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)')
    const saveData = navigator.connection?.saveData === true

    const sync = () => {
      if (reduceMotion.matches || saveData) {
        heroVideo.pause()
        return
      }
      heroVideo.muted = true
      heroVideo.defaultMuted = true
      heroVideo.play().catch(() => {
        /* Autoplay blocked: the poster stays visible. */
      })
    }

    sync()
    reduceMotion.addEventListener('change', sync)
    return () => reduceMotion.removeEventListener('change', sync)
  }, [])

  return (
    <video
      ref={videoRef}
      className="hero-background"
      muted
      loop
      playsInline
      preload="none"
      poster={`${assetBase}hero-poster.jpg`}
    >
      <source src={`${assetBase}hero-background.mp4`} type="video/mp4" />
    </video>
  )
}
