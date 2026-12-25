/**
 * The Pass Plan's state and the plan built from it, shared by the planner (/pass-plan/,
 * src/components/TestPlanner.jsx) and the members area's summary (/members/). Plain data
 * functions: no React, no browser APIs, so they run on the server too.
 */
import { normaliseDone, normaliseQuiz, normaliseWatch } from './pass-plan-progress'
import { marksFor, reportItems } from './test-feedback-data'

export const MAX_RIDING = 20

/* ——— State ——— */

/** @typedef {{ riding: number, serious: boolean, dangerous: boolean }} Entry */
/** @typedef {'unsure' | 'struggling'} Level  ("Fine" is stored as no entry) */
/**
 * @typedef {object} State
 * @property {null | 'first' | 'retest'} path `null` until the rider chooses ("first" = getting ready for a first test)
 * @property {'mod1' | 'mod2'} module
 * @property {{ mod1: Record<string, Entry>, mod2: Record<string, Entry> }} entries retest path: faults from the report
 * @property {{ mod1: Record<string, Level>, mod2: Record<string, Level> }} struggles first path: levels per item
 * @property {string} notes retest path notes (the key old saved plans already use)
 * @property {string} firstNotes first path notes
 * @property {boolean} showAll
 * @property {string[]} done videos watched to the end, guidance opened and quizzes passed (keys from src/lib/pass-plan-progress.js)
 * @property {Record<string, { at: number, len: number }>} watch how far into each plan video, in seconds
 * @property {Record<string, { score: number, total: number, at: number }>} quiz best result at each quiz (area id or "final"); a pass is also a `q:` key in done
 * @property {Record<string, { startedAt: number }>} courses courses the member has chosen to start (course id, src/lib/courses.js)
 * @property {null | { path: 'first' | 'retest', module: 'mod1' | 'mod2', at: number }} built the last plan built (when, in ms), reopened on return
 * @property {string} testDate the rider's test date, `YYYY-MM-DD`, or '' (set in the members area)
 * @property {number} clearedAt when the plan was last cleared (ms), so an older copy can't bring it back (src/lib/pass-plan-merge.js)
 * @property {number} savedAt when this copy last changed (ms), to pick the newer of browser and account
 */

export const MODULES = ['mod1', 'mod2']
export const LEVELS = ['unsure', 'struggling']
export const LEVEL_RANK = { struggling: 2, unsure: 1 }

/** @returns {State} */
export function emptyState() {
  return {
    path: null,
    module: 'mod1',
    entries: { mod1: {}, mod2: {} },
    struggles: { mod1: {}, mod2: {} },
    notes: '',
    firstNotes: '',
    showAll: false,
    done: [],
    watch: {},
    quiz: {},
    courses: {},
    built: null,
    testDate: '',
    clearedAt: 0,
    savedAt: 0,
  }
}

export const isMarked = (entry) => Boolean(entry && (entry.riding > 0 || entry.serious || entry.dangerous))

/** Clamp values and drop any mark the report doesn't have for this item (e.g. Eyesight is S only). @returns {Entry} */
export function normaliseEntry(entry, item) {
  const marks = marksFor(item)
  const riding = marks.includes('riding')
    ? Math.max(0, Math.min(MAX_RIDING, Math.floor(Number(entry?.riding) || 0)))
    : 0
  return {
    riding,
    serious: marks.includes('serious') && Boolean(entry?.serious),
    dangerous: marks.includes('dangerous') && Boolean(entry?.dangerous),
  }
}

/** A saved state (from this browser or the member's account), cleaned. @returns {State} */
export function normaliseSaved(saved) {
  try {
    if (!saved || typeof saved !== 'object' || Array.isArray(saved)) return emptyState()
    const state = emptyState()
    if (saved.module === 'mod1' || saved.module === 'mod2') state.module = saved.module
    for (const mod of MODULES) {
      const itemsById = new Map(reportItems[mod].map((item) => [item.id, item]))
      for (const [id, entry] of Object.entries(saved.entries?.[mod] || {})) {
        const item = itemsById.get(id)
        if (!item) continue
        const next = normaliseEntry(entry, item)
        if (isMarked(next)) state.entries[mod][id] = next
      }
      for (const [id, level] of Object.entries(saved.struggles?.[mod] || {})) {
        if (itemsById.has(id) && LEVELS.includes(level)) state.struggles[mod][id] = level
      }
    }
    if (typeof saved.notes === 'string') state.notes = saved.notes.slice(0, 500)
    if (typeof saved.firstNotes === 'string') state.firstNotes = saved.firstNotes.slice(0, 500)
    state.showAll = Boolean(saved.showAll)
    // Only a path the rider chose is remembered. A plan saved before the start question existed
    // has no path: it shows the question too, and its answers are waiting under "done a test before".
    if (saved.path === 'first' || saved.path === 'retest') state.path = saved.path
    state.done = normaliseDone(saved.done)
    state.watch = normaliseWatch(saved.watch)
    state.quiz = normaliseQuiz(saved.quiz)
    state.courses = normaliseCourses(saved.courses)
    const built = saved.built
    if (built && (built.path === 'first' || built.path === 'retest') && MODULES.includes(built.module)) {
      state.built = { path: built.path, module: built.module, at: Number.isFinite(built.at) && built.at > 0 ? built.at : 0 }
    }
    if (typeof saved.testDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(saved.testDate)) state.testDate = saved.testDate
    state.clearedAt = Number.isFinite(saved.clearedAt) && saved.clearedAt > 0 ? saved.clearedAt : 0
    state.savedAt = Number.isFinite(saved.savedAt) && saved.savedAt > 0 ? saved.savedAt : 0
    return state
  } catch {
    return emptyState()
  }
}

/** Saved `courses`, cleaned: `{ [course id]: { startedAt } }`, at most 20. */
function normaliseCourses(value) {
  const out = {}
  if (!value || typeof value !== 'object' || Array.isArray(value)) return out
  for (const [id, entry] of Object.entries(value)) {
    if (Object.keys(out).length >= 20) break
    if (!/^[a-z0-9-]{1,40}$/.test(id) || !entry || typeof entry !== 'object') continue
    const startedAt = Number(entry.startedAt)
    out[id] = { startedAt: Number.isFinite(startedAt) && startedAt > 0 ? startedAt : 0 }
  }
  return out
}

const severityRank = (entry) => (entry.dangerous ? 2 : entry.serious ? 1 : 0)

export function markedItems(state) {
  const entries = state.entries[state.module]
  return reportItems[state.module]
    .map((item, index) => ({ item, index, entry: entries[item.id] }))
    .filter(({ entry }) => isMarked(entry))
    .sort(
      (a, b) =>
        severityRank(b.entry) - severityRank(a.entry) || b.entry.riding - a.entry.riding || a.index - b.index
    )
}

export function totals(items) {
  return items.reduce(
    (sum, { entry }) => ({
      riding: sum.riding + entry.riding,
      serious: sum.serious + (entry.serious ? 1 : 0),
      dangerous: sum.dangerous + (entry.dangerous ? 1 : 0),
    }),
    { riding: 0, serious: 0, dangerous: 0 }
  )
}

/** First path: really struggling first, then a bit unsure, each in report order. */
export function struggleItems(state) {
  const levels = state.struggles[state.module]
  return reportItems[state.module]
    .map((item, index) => ({ item, index, level: levels[item.id] }))
    .filter(({ level }) => level)
    .sort((a, b) => LEVEL_RANK[b.level] - LEVEL_RANK[a.level] || a.index - b.index)
}

/** The plan for the current path and module, as shown under "Build my pass plan". */
export function buildPlan(state) {
  const first = state.path === 'first'
  const items = first ? struggleItems(state) : markedItems(state)
  const note = (first ? state.firstNotes : state.notes).trim()
  return { path: state.path, module: state.module, items, sum: first ? null : totals(items), note }
}

/** Does this saved state have anything in it worth keeping? */
export const hasAnswers = (state) =>
  MODULES.some((mod) => Object.keys(state.entries[mod]).length || Object.keys(state.struggles[mod]).length) ||
  Boolean(state.notes.trim() || state.firstNotes.trim() || state.done.length || Object.keys(state.courses).length)


/** The plan last built, if it's for the state's current path and module and has anything in it; else null. */
export function builtPlan(state) {
  const built = state.built
  if (!built || built.path !== state.path || built.module !== state.module) return null
  const plan = buildPlan(state)
  return plan.items.length || plan.note ? plan : null
}
