/**
 * Hazard perception scoring, as the real test does it: each developing hazard has a scoring
 * window split into 5 equal parts, worth 5, 4, 3, 2 and 1 by when the first response in the
 * window lands; none in the window scores 0. Responding in a pattern (more than 3 in any 2
 * seconds) or too often (more than 12 in the clip) scores 0 for the whole clip.
 * Times are seconds of clip time.
 */

/** More than this many responses within RAPID_SECONDS is a pattern. */
const RAPID_COUNT = 3
const RAPID_SECONDS = 2
/** More than this many responses in one clip is too many. */
const MAX_CLICKS = 12

/**
 * @param {{ start: number, end: number }} window
 * @param {number[]} clicks
 * @returns {number} 0 to 5
 */
export function scoreHazard(window, clicks) {
  const first = clicks.filter((t) => t >= window.start && t <= window.end).sort((a, b) => a - b)[0]
  if (first === undefined) return 0
  const band = Math.floor(((first - window.start) / (window.end - window.start)) * 5)
  return 5 - Math.min(band, 4)
}

/** @param {number[]} clicks */
export function tooManyClicks(clicks) {
  if (clicks.length > MAX_CLICKS) return true
  const sorted = [...clicks].sort((a, b) => a - b)
  return sorted.some((t, i) => i + RAPID_COUNT < sorted.length && sorted[i + RAPID_COUNT] - t < RAPID_SECONDS)
}

/**
 * @param {{ hazards: Array<{ start: number, end: number }> }} clip
 * @param {number[]} clicks
 * @returns {{ score: number, perHazard: number[], tooMany: boolean }}
 */
export function scoreClip(clip, clicks) {
  const tooMany = tooManyClicks(clicks)
  const perHazard = clip.hazards.map((h) => (tooMany ? 0 : scoreHazard(h, clicks)))
  return { score: perHazard.reduce((a, b) => a + b, 0), perHazard, tooMany }
}
