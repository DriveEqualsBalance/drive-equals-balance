/**
 * Joining the Pass Plan about to be saved with the copy already in the account. The plan is saved
 * whole, and a member may have it open twice (a browser tab and the phone app), so saving one
 * copy as it stands would wipe what was ticked in the other.
 *
 * Progress is only ever added to, so both sides' ticks, best quiz results, watched time and
 * started courses are kept. Two things remove it on purpose: clearing the plan (`clearedAt`) and
 * building it again, which resets the final quiz (`built.at`).
 */
const FINAL = 'final'
const FINAL_KEY = `q:${FINAL}`
/** What the rider told the planner, and the plan built from it: taken together from one side. */
const ANSWERS = ['path', 'module', 'entries', 'struggles', 'notes', 'firstNotes', 'built']

const isObject = (value) => Boolean(value) && typeof value === 'object' && !Array.isArray(value)
const object = (value) => (isObject(value) ? value : {})
const list = (value) => (Array.isArray(value) ? value : [])
const builtAt = (state) => Number(object(state.built).at) || 0

/** Every key of both, with `pick` choosing where they share one. */
function join(mine, theirs, pick) {
  const out = { ...object(theirs), ...object(mine) }
  for (const key of Object.keys(object(mine))) if (object(theirs)[key]) out[key] = pick(mine[key], theirs[key])
  return out
}

const withoutFinal = (state) => {
  const quiz = { ...object(state.quiz) }
  delete quiz[FINAL]
  return { ...state, quiz, done: list(state.done).filter((key) => key !== FINAL_KEY) }
}

/**
 * @param {object} mine the state being saved
 * @param {unknown} account the account's copy, if any
 * @returns {object}
 */
export function mergeSaved(mine, account) {
  if (!isObject(account)) return mine
  const mineCleared = mine.clearedAt || 0
  const accountCleared = Number(account.clearedAt) || 0
  // Cleared on one side since the other last heard: that side stands, unless a plan was built after.
  // Clears are compared with clears, never with `savedAt`, which another device's clock may have set.
  if (mineCleared > accountCleared) return mine
  if (accountCleared > mineCleared && builtAt(mine) <= accountCleared) return account

  const accountNewer = builtAt(account) > builtAt(mine)
  const a = accountNewer ? withoutFinal(mine) : mine
  const b = builtAt(mine) > builtAt(account) ? withoutFinal(account) : account
  const answers = accountNewer ? Object.fromEntries(ANSWERS.filter((key) => key in account).map((key) => [key, account[key]])) : {}

  const clearedAt = Math.max(mineCleared, accountCleared)
  return {
    ...mine,
    ...answers,
    ...(clearedAt ? { clearedAt } : {}),
    // Set only on the members page and in the app, straight to the account.
    ...('testDate' in account ? { testDate: account.testDate } : {}),
    done: [...new Set([...list(a.done), ...list(b.done)])],
    quiz: join(a.quiz, b.quiz, (x, y) => (y.score / y.total > x.score / x.total ? y : x)),
    watch: join(a.watch, b.watch, (x, y) => (y.at > x.at ? y : x)),
    courses: join(a.courses, b.courses, (x) => x),
  }
}

/**
 * What to show when a page opens: this browser's copy or the account's, whichever is newer. This
 * browser's progress is joined in if it's the newer, or was never saved (`unsaved`). An older
 * copy that was saved isn't: it may be another member's, left behind in a shared browser.
 * @param {object} local
 * @param {{ state: object | null, updatedAt: string | null }} saved the account's copy, normalised
 * @param {{ unsaved: boolean, hasAnswers: (state: object) => boolean }} options
 * @returns {{ state: object, save: boolean }} `save`: the account hasn't got all of it yet
 */
export function pickLoaded(local, saved, { unsaved, hasAnswers }) {
  const some = hasAnswers(local)
  if (!saved.state) return { state: local, save: some || Boolean(local.built) }
  const savedAt = saved.updatedAt ? Date.parse(saved.updatedAt) : 0
  const account = { ...saved.state, savedAt: savedAt || Date.now() }
  if (some && savedAt <= local.savedAt) return { state: mergeSaved(local, account), save: true }
  if (!unsaved) return { state: account, save: false }
  const state = mergeSaved(account, local)
  return { state: state === local ? local : { ...state, testDate: account.testDate }, save: true }
}
