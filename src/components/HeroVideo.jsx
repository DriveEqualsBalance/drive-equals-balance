'use client'

import { useEffect, useRef } from 'react'
import { assetBase } from '@/lib/site-urls'

/**
 * Looping, muted background video for the home hero.
 * React sets `muted` as a property only, so the server HTML lacks the attribute; the effect
 * re-applies muted/playsinline and calls play(), as main.js did, so autoplay is allowed.
 */
export default function HeroVideo() {
  const videoRef = useRef(null)

  useEffect(() => {
    const heroVideo = videoRef.current
    if (!heroVideo) return
    heroVideo.muted = true
    heroVideo.defaultMuted = true
    heroVideo.setAttribute('playsinline', '')
    heroVideo.play().catch(() => {
      /* Autoplay may be blocked until interaction; muted usually allows play */
    })
    const onError = () => {
      console.warn(
        'Hero background video failed to load or decode. If you use Chrome/Firefox, export an H.264 .mp4 to public/hero-background.mp4 — .mov often only works reliably in Safari.'
      )
    }
    heroVideo.addEventListener('error', onError)
    return () => heroVideo.removeEventListener('error', onError)
  }, [])

  return (
    <video ref={videoRef} className="hero-background" autoPlay muted loop playsInline preload="auto">
      <source src={`${assetBase}hero-background.mov`} type="video/quicktime" />
      <source src={`${assetBase}hero-background.mov`} />
    </video>
  )
}
