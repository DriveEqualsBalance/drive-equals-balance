/**
 * The CBT course's interactive lessons (docs/specs/members-api.md, /api/cbt/…). The curriculum,
 * its controls and their teaching text are backend/internal/cbt/curriculum.json, which the API marks
 * against, so there's one set of controls. The question bank beside it has the answers: never
 * import it here.
 *
 * CBT is a framework of its own: this shares no progress with the Pass Plan, the tests or theory.
 */
import curriculum from '../../backend/internal/cbt/curriculum.json'
import { ApiError, api } from './api'
import { passPlanToken } from './pass-plan-account'

export { curriculum }

export const controls = curriculum.controls
export const controlById = Object.fromEntries(controls.map((control) => [control.id, control]))
export const objectiveById = Object.fromEntries(curriculum.objectives.map((objective) => [objective.id, objective]))

/** True once Dan has approved every objective in the lesson (set in curriculum.json). */
export const lessonApproved = curriculum.objectives.every((objective) => objective.instructorApproved)

/** What each knowledge status is called, and what it means. */
export const STATUS = {
  not_started: 'Not started',
  explored: 'Explored',
  practising: 'Practising',
  needs_revision: 'Needs revision',
  understanding_demonstrated: 'Understood',
  retained: 'Remembered',
  review_due: 'Time to review',
}

async function call(method, path, body) {
  const token = await passPlanToken()
  if (!token) throw new ApiError(401, { error: 'unauthenticated' })
  return api(method, path, body, { token })
}

/** Every objective's state: `{ baseline, objectives: [{ id, status, practical, attempts, … }] }`. */
export const cbtProgress = () => call('GET', '/api/cbt/progress')
/** The member opened an objective's explanation. */
export const markExplored = (objective) => call('PUT', `/api/cbt/explored/${encodeURIComponent(objective)}`)
/** Starts a round of five. @param {'practice' | 'baseline'} kind */
export const startRound = (kind) => call('POST', '/api/cbt/rounds', { section: curriculum.section, kind })
/** Answers one question; `choice` is null for "I'm not sure yet". */
export const answerRound = (id, question, choice) => call('POST', `/api/cbt/rounds/${encodeURIComponent(id)}/answers`, { question, choice })

/** The clutch in Dan's ten-position teaching model: how much drive reaches the wheel, 0 to 1. */
export const CLUTCH_DRIVE = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0.15, 6: 0.35, 7: 0.6, 8: 0.8, 9: 0.92, 10: 1 }

/** What the learner sees at a clutch position. */
export function clutchState(position) {
  if (position <= 4) return { label: 'No drive', text: 'The two plates are apart. The engine turns, but the wheel doesn’t.' }
  if (position <= 6) return { label: 'The biting point', text: 'The plates start to touch. The wheel begins to turn and the bike wants to move.' }
  if (position <= 9) return { label: 'More drive', text: 'The plates grip harder and the wheel speeds up. Keep letting the lever out smoothly.' }
  return { label: 'Full drive', text: 'The plates are locked together. The engine and wheel are fully connected.' }
}
