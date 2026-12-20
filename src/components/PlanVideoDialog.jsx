'use client'

import { useEffect, useRef, useState } from 'react'
import Dialog from '@/components/members/Dialog'
import { clock, isFinished } from '@/lib/pass-plan-progress'

const API_SRC = 'https://www.youtube.com/iframe_api'
/** Most seconds playback may move between two checks and still count as watching (not skipping). */
const STEP = 3
/** How often progress is reported to the planner (which saves it) while playing, in ms. */
const REPORT_EVERY = 5000

let apiPromise = null

/** Loads YouTube's IFrame Player API once, on first play. Resolves window.YT. */
function loadApi() {
  if (window.YT?.Player) return Promise.resolve(window.YT)
  if (apiPromise) return apiPromise
  apiPromise = new Promise((resolve, reject) => {
    const previous = window.onYouTubeIframeAPIReady
    window.onYouTubeIframeAPIReady = () => {
      previous?.()
      resolve(window.YT)
    }
    const script = document.createElement('script')
    script.src = API_SRC
    script.async = true
    script.onerror = () => {
      apiPromise = null
      reject(new Error('YouTube player failed to load'))
    }
    document.head.append(script)
  })
  return apiPromise
}

/**
 * A plan video, played on this site in YouTube's privacy-enhanced player.
 * It starts where the member left off and reports how far they've watched, counting only
 * continuous playback: skipping ahead doesn't count, going back and rewatching does. A chapter
 * (a video with `start`) plays to its `end`. The planner ticks it watched once it's finished.
 *
 * @param {object} props
 * @param {{ key: string, id: string, title: string, start?: number, end?: number, url: string }} props.video
 * @param {{ at: number, len: number } | undefined} props.progress saved progress for this video
 * @param {(key: string, progress: { at: number, len: number }) => void} props.onProgress
 */
export function PlanVideoPlayer({ video, progress, onProgress }) {
  const mountRef = useRef(null)
  const [failed, setFailed] = useState(false)
  const [shown, setShown] = useState(progress ?? null) // live progress for the line under the player
  const reportRef = useRef(onProgress)
  reportRef.current = onProgress

  const { key } = video
  useEffect(() => {
    setFailed(false)
    setShown(progress ?? null)
    const start = video.start || 0
    const savedAt = progress?.at ?? 0
    const resumeFrom = progress && !isFinished(progress.at, progress.len) ? Math.max(0, savedAt - 2) : 0
    let reach = start + savedAt // furthest second watched without skipping
    let len = progress?.len ?? 0
    let player = null
    let timer = null
    let lastReport = 0
    let lastSent = ''
    let cancelled = false

    const report = (force) => {
      if (!len) return
      const now = { at: Math.min(len, Math.max(0, Math.round(reach - start))), len: Math.round(len) }
      setShown(now)
      const sig = `${now.at}/${now.len}`
      if (sig === lastSent) return
      if (!force && Date.now() - lastReport < REPORT_EVERY && !isFinished(now.at, now.len)) return
      lastSent = sig
      lastReport = Date.now()
      reportRef.current(key, now)
    }

    const sample = () => {
      if (!player?.getCurrentTime) return
      const t = player.getCurrentTime()
      if (!len) {
        const end = video.end || player.getDuration?.() || 0
        if (end > start) len = end - start
      }
      // Playing on from the furthest point watched (not a jump past it) moves it on.
      if (t > reach && t - reach <= STEP) reach = video.end ? Math.min(t, video.end) : t
    }

    loadApi()
      .then((YT) => {
        if (cancelled || !mountRef.current) return
        const target = document.createElement('div')
        mountRef.current.replaceChildren(target)
        player = new YT.Player(target, {
          host: 'https://www.youtube-nocookie.com',
          videoId: video.id,
          width: '100%',
          height: '100%',
          playerVars: {
            start: Math.floor(start + resumeFrom),
            ...(video.end ? { end: Math.ceil(video.end) } : {}),
            autoplay: 1,
            rel: 0,
            playsinline: 1,
          },
          events: {
            onReady: () => {
              sample()
              report(false)
              player.getIframe()?.setAttribute('title', video.title)
              player.getIframe()?.focus()
            },
            onStateChange: ({ data }) => {
              clearInterval(timer)
              if (data === YT.PlayerState.PLAYING) {
                timer = setInterval(() => {
                  sample()
                  report(false)
                }, 1000)
              } else {
                // Paused or ended (a chapter stops at its end): one last look, and save it now.
                sample()
                report(true)
              }
            },
            onError: () => setFailed(true),
          },
        })
      })
      .catch(() => {
        if (!cancelled) setFailed(true)
      })

    return () => {
      cancelled = true
      clearInterval(timer)
      try {
        sample()
        report(true)
        player?.destroy()
      } catch {
        // The player may already be gone with the dialog.
      }
    }
    // Only a different video restarts the player; progress changes come from it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key])

  const finished = shown ? isFinished(shown.at, shown.len) : false
  return (
    <>
      {/* The player replaces this div's contents, so React renders nothing inside it. */}
      <div className="video-dialog__frame" ref={mountRef}></div>
      {failed ? (
        <p className="source-dialog__status video-dialog__failed">
          The video couldn’t play here just now.{' '}
          <a className="link" href={video.url} target="_blank" rel="noopener noreferrer">
            Watch it on YouTube
            <span className="visually-hidden"> (opens in new tab)</span>
          </a>
          , then come back to carry on.
        </p>
      ) : null}
      <p className="video-dialog__progress" role="status">
        {finished
          ? 'Watched. It’s ticked off in your plan.'
          : shown?.len
            ? `Watched ${clock(shown.at)} of ${clock(shown.len)}. Watch to the end to tick it off.`
            : 'Watch to the end to tick it off. Skipping ahead doesn’t count.'}
      </p>
    </>
  )
}

/**
 * The player in an overlay, for the plan's list of areas.
 * @param {object} props see PlanVideoPlayer; `video` is null while closed
 * @param {() => void} props.onClose
 */
export default function PlanVideoDialog({ video, progress, onProgress, onClose }) {
  return (
    <Dialog
      open={Boolean(video)}
      onClose={onClose}
      labelledBy="video-dialog-title"
      initialFocusId="video-dialog-close"
      className="source-dialog video-dialog"
      closeOnBackdrop
    >
      {video ? (
        <div className="source-dialog__inner">
          <header className="source-dialog__head">
            <div>
              <p className="source-dialog__from">Drive Equals Balance on YouTube</p>
              <h2 id="video-dialog-title">{video.title}</h2>
            </div>
            <button type="button" id="video-dialog-close" className="source-dialog__close" onClick={onClose}>
              <span aria-hidden="true">×</span>
              <span className="visually-hidden">Close</span>
            </button>
          </header>
          <PlanVideoPlayer key={video.key} video={video} progress={progress} onProgress={onProgress} />
        </div>
      ) : null}
    </Dialog>
  )
}
