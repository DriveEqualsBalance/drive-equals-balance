/**
 * A stand-in for YouTube's IFrame Player API (https://www.youtube.com/iframe_api), so tests can play
 * a Pass Plan video without the network. Each video is LENGTH seconds long; while "playing", every
 * call to getCurrentTime() moves on one second (the player checks once a second). From the test:
 *   window.__yt.seek(seconds)  jump there (as dragging the scrubber does)
 *   window.__yt.pause()         pause
 *   window.__yt.options         what the page passed to new YT.Player()
 */
export const LENGTH = 10

const SCRIPT = `
(() => {
  const LENGTH = ${LENGTH}
  const State = { ENDED: 0, PLAYING: 1, PAUSED: 2 }
  class Player {
    constructor(el, options) {
      this.options = options
      this.t = options.playerVars?.start || 0
      this.state = -1
      const frame = document.createElement('iframe')
      frame.setAttribute('data-fake-youtube', options.videoId)
      el.replaceWith(frame)
      this.frame = frame
      window.__yt = this
      setTimeout(() => {
        options.events?.onReady?.({ target: this })
        this.set(State.PLAYING)
      }, 0)
    }
    set(state) {
      this.state = state
      this.options.events?.onStateChange?.({ data: state, target: this })
    }
    end() { return this.options.playerVars?.end || LENGTH }
    getCurrentTime() {
      if (this.state === State.PLAYING) {
        this.t = Math.min(this.end(), this.t + 1)
        if (this.t >= this.end()) setTimeout(() => this.set(State.ENDED), 0)
      }
      return this.t
    }
    getDuration() { return LENGTH }
    getIframe() { return this.frame }
    seek(t) { this.t = t }
    pause() { this.set(State.PAUSED) }
    destroy() { this.frame.remove() }
  }
  window.YT = { Player, PlayerState: State }
  window.onYouTubeIframeAPIReady?.()
})()
`

/** Serve the fake for YouTube's player script on this page. Call after openPage's routes. */
export async function fakeYouTube(page) {
  await page.route('https://www.youtube.com/iframe_api', (route) =>
    route.fulfill({ contentType: 'text/javascript', body: SCRIPT })
  )
}
