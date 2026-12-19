'use client'

import { useEffect, useRef, useState } from 'react'

const ALLOW = 'accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share'

/**
 * A YouTube video that loads nothing from YouTube until someone asks to play it (a "facade").
 * It starts as a link to the video's YouTube page showing the thumbnail and a play button, so it
 * still works without JavaScript. A plain click swaps in the privacy-enhanced player with autoplay
 * and moves keyboard focus into it; Cmd/Ctrl/Shift/middle-click keep their usual link behaviour.
 * Styles: .media in src/styles/components/media.css.
 *
 * @param {object} props
 * @param {string} props.id YouTube video ID (the v= part of the watch URL)
 * @param {string} props.title video title: the player's title and the link's accessible name
 */
export default function YouTubeEmbed({ id, title }) {
  const [playing, setPlaying] = useState(false)
  const [thumbFailed, setThumbFailed] = useState(false)
  const frameRef = useRef(null)
  const thumbRef = useRef(null)

  // A thumbnail that failed before hydration fired its error event before React was listening.
  useEffect(() => {
    const img = thumbRef.current
    if (img?.complete && img.naturalWidth === 0) setThumbFailed(true)
  }, [])

  useEffect(() => {
    if (playing) frameRef.current?.focus()
  }, [playing])

  function play(event) {
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
    event.preventDefault()
    setPlaying(true)
  }

  return (
    <div className="media media--video">
      {playing ? (
        <iframe
          ref={frameRef}
          className="media__frame"
          src={`https://www.youtube-nocookie.com/embed/${id}?autoplay=1`}
          title={title}
          allow={ALLOW}
          allowFullScreen
        ></iframe>
      ) : (
        <a className="media__facade" href={`https://www.youtube.com/watch?v=${id}`} onClick={play}>
          {/* hqdefault always exists; 4:3 with bars, which object-fit: cover crops away. If it fails
              (blocked, offline) it is dropped, leaving the dark frame and play button. */}
          {thumbFailed ? (
            <span className="media__frame" />
          ) : (
            <img
              ref={thumbRef}
              onError={() => setThumbFailed(true)}
              className="media__frame"
              src={`https://i.ytimg.com/vi/${id}/hqdefault.jpg`}
              alt=""
              width="480"
              height="360"
              loading="lazy"
              decoding="async"
            />
          )}
          <span className="media__play" aria-hidden="true"></span>
          <span className="visually-hidden">Play video: {title}</span>
        </a>
      )}
    </div>
  )
}
