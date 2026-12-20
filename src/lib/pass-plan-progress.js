/**
 * Pass Plan progress: which videos a member has watched, which official guidance they've read and
 * which quizzes they've passed.
 * Each is ticked under a short key, shared by every plan item that uses the same video or page,
 * so ticking it once ticks it everywhere. The keys are stored in the planner's state (`done`),
 * which signed-in members save to their account (GET/PUT /api/pass-plan).
 */
import { videoFor } from './test-feedback-data'
import { itemRefs, sources } from './test-feedback-sources'

/** Most keys kept; a full plan has well under 200. `c:<lesson>` keys are course text lessons read (src/lib/courses.js). */
export const MAX_DONE = 400
const KEY_RE = /^(?:[vg]:[A-Za-z0-9_-]{1,32}(?::\d{1,6})?|[qc]:[a-z0-9-]{1,40})$/
const WATCH_RE = /^v:[A-Za-z0-9_-]{1,32}(?::\d{1,6})?$/

/** A video's key: `v:<YouTube id>:<start seconds>`, so each chapter link counts on its own. */
export const videoKey = (video) => `v:${video.id}:${video.start || 0}`

/** 32-bit FNV-1a of a string, in base 36: short and stable, not secret. */
function hash(text) {
  let h = 0x811c9dc5
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i)
    h = Math.imul(h, 0x01000193)
  }
  return (h >>> 0).toString(36)
}

/** A guidance link's key: `g:<hash of its URL>`. */
export const guideKey = (ref) => `g:${hash(ref.url)}`

/** The scope of the quiz across the whole plan (the API's "final"). */
export const FINAL_QUIZ = 'final'

/** A passed quiz's key: `q:<area id>`, or `q:final` for the final quiz. */
export const quizKey = (scope) => `q:${scope}`

/** Most quiz results kept (one per area and the final quiz). */
const MAX_QUIZ = 64

/**
 * Saved `quiz` values, cleaned: `{ [scope]: { score, total, at } }`, the rider's best result at each
 * quiz (area id or "final"). Passing is recorded separately, as a `q:` key in `done`.
 * @returns {Record<string, { score: number, total: number, at: number }>}
 */
export function normaliseQuiz(value) {
  const out = {}
  if (!value || typeof value !== 'object' || Array.isArray(value)) return out
  for (const [scope, entry] of Object.entries(value)) {
    if (Object.keys(out).length >= MAX_QUIZ) break
    if (!/^[a-z0-9-]{1,40}$/.test(scope) || !entry || typeof entry !== 'object') continue
    const total = Math.round(Number(entry.total))
    const score = Math.round(Number(entry.score))
    const at = Number(entry.at)
    if (!Number.isFinite(total) || total < 1 || total > 40 || !Number.isFinite(score) || score < 0 || score > total) continue
    out[scope] = { score, total, at: Number.isFinite(at) && at > 0 ? at : 0 }
  }
  return out
}

/** Saved `done` values, cleaned: known-shape strings only, no repeats, at most MAX_DONE. @returns {string[]} */
export function normaliseDone(value) {
  if (!Array.isArray(value)) return []
  return [...new Set(value.filter((key) => typeof key === 'string' && KEY_RE.test(key)))].slice(0, MAX_DONE)
}

/** Most videos with watch progress kept (a full plan has under 40; keeps the saved plan small). */
export const MAX_WATCH = 60

/**
 * Saved `watch` values, cleaned: `{ [videoKey]: { at, len } }`, whole seconds. `at` is how far into the
 * video (or chapter) the member has watched without skipping ahead; `len` is its length.
 * @returns {Record<string, { at: number, len: number }>}
 */
export function normaliseWatch(value) {
  const out = {}
  if (!value || typeof value !== 'object' || Array.isArray(value)) return out
  for (const [key, entry] of Object.entries(value)) {
    if (Object.keys(out).length >= MAX_WATCH) break
    if (!WATCH_RE.test(key) || !entry || typeof entry !== 'object') continue
    const len = Math.round(Number(entry.len))
    const at = Math.round(Number(entry.at))
    if (!Number.isFinite(len) || !Number.isFinite(at) || len <= 0 || len > 86400 || at < 0) continue
    out[key] = { at: Math.min(at, len), len }
  }
  return out
}

/** Seconds from the end that still count as finished (closing credits, a last second not reported). */
export const finishSlack = (len) => Math.max(3, Math.min(15, Math.round(len * 0.03)))

/** Watched to the end (within finishSlack)? */
export const isFinished = (at, len) => len > 0 && at >= len - finishSlack(len)

/** "2:05" */
export function clock(seconds) {
  const s = Math.max(0, Math.round(seconds))
  const h = Math.floor(s / 3600)
  const m = Math.floor((s % 3600) / 60)
  const sec = String(s % 60).padStart(2, '0')
  return h ? `${h}:${String(m).padStart(2, '0')}:${sec}` : `${m}:${sec}`
}

/** The guidance refs shown for an item (unknown sources skipped). */
export const guideRefsFor = (item) => (itemRefs[item.id] ?? []).filter((ref) => ref && sources[ref.source])

/**
 * The distinct videos, guidance pages and quizzes in a plan (each area's quiz and the final quiz),
 * and how many of each are done.
 * @param {{ module: 'mod1' | 'mod2', items: Array<{ item: object }> }} plan
 * @param {Set<string>} done
 */
export function planProgress(plan, done) {
  const videos = new Set()
  const guides = new Set()
  const quizzes = new Set()
  for (const { item } of plan.items) {
    videos.add(videoKey(videoFor(item, plan.module)))
    for (const ref of guideRefsFor(item)) guides.add(guideKey(ref))
    quizzes.add(quizKey(item.id))
  }
  if (plan.items.length) quizzes.add(quizKey(FINAL_QUIZ))
  const count = (keys) => [...keys].filter((key) => done.has(key)).length
  return {
    videos: { done: count(videos), total: videos.size },
    guides: { done: count(guides), total: guides.size },
    quizzes: { done: count(quizzes), total: quizzes.size },
  }
}

/** The video and guidance of one plan item (what unlocks its quiz), video first, with their keys. */
function learnTasks(item, module) {
  const video = videoFor(item, module)
  return [
    { item, kind: 'video', key: videoKey(video), title: video.title, url: video.url, videoId: video.id },
    ...(itemRefs[item.id] ?? []).flatMap((ref, index) =>
      ref && sources[ref.source] ? [{ ref, index }] : []
    ).map(({ ref, index }) => ({
      item,
      kind: 'guide',
      index,
      key: guideKey(ref),
      title: ref.label,
      from: sources[ref.source].shortName,
      url: ref.url,
    })),
  ]
}

/** Every task of one plan item, in order: the video, its guidance, then its quiz. */
export function itemTasks(item, module) {
  return [...learnTasks(item, module), { item, kind: 'quiz', key: quizKey(item.id), title: 'Quiz' }]
}

/** What's left before an area's quiz unlocks: its unwatched video and unread guidance. */
export const quizBlockers = (item, module, done) => learnTasks(item, module).filter((task) => !done.has(task.key))

/** An area's quiz unlocks once its video is watched and all its guidance read. */
export const quizUnlocked = (item, module, done) => quizBlockers(item, module, done).length === 0

/** The final quiz unlocks once every area's video, guidance and quiz are done. */
export const finalUnlocked = (plan, done) =>
  plan.items.length > 0 && plan.items.every(({ item }) => itemTasks(item, plan.module).every((task) => done.has(task.key)))

/**
 * The first task in the plan, in plan order, that isn't done yet, or null when everything is.
 * Within an item the video comes first, then its guidance in order, then its quiz. After every
 * area comes the final quiz (`kind: 'final'`, no item).
 * @returns {null | { item: object | null, kind: 'video' | 'guide' | 'quiz' | 'final', key: string, title: string, url?: string, from?: string, videoId?: string }}
 */
export function nextTask(plan, done) {
  for (const { item } of plan.items) {
    const task = itemTasks(item, plan.module).find((t) => !done.has(t.key))
    if (task) return task
  }
  const final = quizKey(FINAL_QUIZ)
  if (plan.items.length && !done.has(final)) return { item: null, kind: 'final', key: final, title: 'Final quiz' }
  return null
}

/** Each plan item with how many of its distinct videos and guidance pages are ticked. */
export function areaProgress(plan, done) {
  return plan.items.map(({ item, level, entry }) => {
    const keys = [...new Set(itemTasks(item, plan.module).map((t) => t.key))]
    return { item, level, entry, done: keys.filter((key) => done.has(key)).length, total: keys.length }
  })
}
