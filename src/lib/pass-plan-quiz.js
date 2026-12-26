/**
 * Pass Plan quizzes (members-api.md): POST /api/quiz/attempts starts one, POST
 * /api/quiz/attempts/<id>/answers marks one answer. The server keeps the answers; the browser only
 * learns whether an answer was right after giving it.
 */
import { ApiError, api } from './api'
import { passPlanToken } from './pass-plan-account'

async function token() {
  const value = await passPlanToken()
  if (!value) throw new ApiError(401, { error: 'unauthenticated' })
  return value
}

/**
 * Starts a quiz: an area's (`scope` = its id) or the final quiz (`scope` = "final", with the
 * plan's area ids). Rejects with ApiError.
 * @param {string} scope
 * @param {string[]} [areas]
 * @param {'cbt'} [set] ask only the CBT course's questions
 * @returns {Promise<{ id: string, scope: string, passMark: number, questions: Array<{ id: string, prompt: string, options: string[] }> }>}
 */
export async function startQuiz(scope, areas, set) {
  return api('POST', '/api/quiz/attempts', { scope, ...(areas ? { areas } : {}), ...(set ? { set } : {}) }, { token: await token() })
}

/**
 * Answers one question (`choice` is the option's index as shown). Rejects with ApiError: 409
 * `already_answered`, 410 `quiz_changed` (start again), 404 (the attempt has gone).
 * @returns {Promise<{ correct: boolean, answer: number, explain: string, source: string, score: number, answered: number, total: number, finished: boolean, passed: boolean }>}
 */
export async function answerQuestion(attemptId, questionId, choice) {
  return api('POST', `/api/quiz/attempts/${encodeURIComponent(attemptId)}/answers`, { question: questionId, choice }, {
    token: await token(),
  })
}

/**
 * The member's finished quizzes at a scope (an area id or "final"), newest first.
 * @returns {Promise<{ attempts: Array<{ id: string, score: number, total: number, passed: boolean, finishedAt: string }> }>}
 */
export async function quizHistory(scope) {
  return api('GET', `/api/quiz/attempts?scope=${encodeURIComponent(scope)}`, undefined, { token: await token() })
}

/** The final quiz's length for a plan of `areas` areas: 3 per area, 10 to 40 (as the API). */
export const finalQuizSize = (areas) => Math.min(Math.max(3 * areas, 10), 40)

/** How many of `n` must be right to pass: 80%, rounded up (as the API). */
export const passMark = (n) => Math.ceil((n * 4) / 5)

/** Questions in an area quiz. */
export const AREA_QUIZ_SIZE = 10
