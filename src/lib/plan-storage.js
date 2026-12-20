/**
 * This browser's copy of the Pass Plan's state (localStorage), shared by the Pass Plan and the
 * courses: both read and write the same state, so progress in one counts in the other.
 */
import { emptyState, normaliseSaved } from './pass-plan'

export const STORAGE_KEY = 'deb.testFeedback.v1'

/** @returns {import('./pass-plan').State} */
export function loadState() {
  try {
    return normaliseSaved(JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null'))
  } catch {
    return emptyState()
  }
}

export function saveState(state) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state))
  } catch {
    /* Private mode or storage full: the tool still works, it just won't remember. */
  }
}
