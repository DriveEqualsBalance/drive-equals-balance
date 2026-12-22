/**
 * The practice theory test (members-api.md): POST /api/theory/attempts starts one, PUT
 * …/answers/<question> saves an answer and flag, POST …/finish marks it. The server keeps the
 * answer key until the test is finished. GET /api/theory/topics/<topic> is for studying one
 * topic: every question with its answer, so the page can say at once whether a choice was right.
 */
import { ApiError, api } from './api'
import { passPlanToken } from './pass-plan-account'

export { TOPIC_IDS, TOPIC_TITLES } from './theory-topics'

async function token() {
  const value = await passPlanToken()
  if (!value) throw new ApiError(401, { error: 'unauthenticated' })
  return value
}

const path = (id) => `/api/theory/attempts/${encodeURIComponent(id)}`

/** Null for a 404 (nothing there), else the body; other errors reject. */
async function orNull(request) {
  try {
    return await request
  } catch (err) {
    if (err instanceof ApiError && err.status === 404) return null
    throw err
  }
}

/**
 * @typedef {{ id: string, topic: string, prompt: string, options: string[], sign?: string, alt?: string }} TheoryQuestion
 * @typedef {{ id: string, startedAt: string, deadline: string, now: string, passMark: number,
 *   questions: TheoryQuestion[], answers: Record<string, number>, flags: string[] }} TheoryAttempt
 * @typedef {{ id: string, score: number, total: number, passMark: number, passed: boolean, timedOut: boolean,
 *   finishedAt: string, topics: Array<{ topic: string, right: number, total: number }>,
 *   questions: Array<TheoryQuestion & { answer: number, explain: string, source: string, choice: number | null }> }} TheoryResult
 */

/**
 * Notes when an attempt arrived (device clock, ms) as `receivedAt`, so the page can set its clock
 * from the server's `now` however long it waits before showing the test.
 */
const stamp = (attempt) => attempt && { ...attempt, receivedAt: Date.now() }

/**
 * Every question in one topic, with answers, in a fresh random order.
 * @returns {Promise<{ topic: string, title: string, questions: TheoryResult['questions'] }>}
 */
export async function studyTopic(topic) {
  return api('GET', `/api/theory/topics/${encodeURIComponent(topic)}`, undefined, { token: await token() })
}

/** Starts a test (replacing any unfinished one). @returns {Promise<TheoryAttempt & { receivedAt: number }>} */
export async function startTest() {
  return stamp(await api('POST', '/api/theory/attempts', {}, { token: await token() }))
}

/** The unfinished test, or null. @returns {Promise<(TheoryAttempt & { receivedAt: number }) | null>} */
export async function currentTest() {
  return stamp(await orNull(api('GET', '/api/theory/attempts/current', undefined, { token: await token() })))
}

/** The latest finished test, or null. @returns {Promise<TheoryResult | null>} */
export async function latestResult() {
  return orNull(api('GET', '/api/theory/attempts/latest', undefined, { token: await token() }))
}

/**
 * Saves one question's answer (index as shown, or null to clear it) and flag. Rejects with
 * ApiError: 409 `test_over`, 404 (replaced by a newer test).
 */
export async function saveAnswer(attemptId, questionId, choice, flagged) {
  return api('PUT', `${path(attemptId)}/answers/${encodeURIComponent(questionId)}`, { choice, flagged }, { token: await token() })
}

/** Finishes and marks the test. Rejects with 409 `unanswered` before the deadline. @returns {Promise<TheoryResult>} */
export async function finishTest(attemptId) {
  return api('POST', `${path(attemptId)}/finish`, undefined, { token: await token() })
}

/** Minutes and seconds left, "mm:ss", rounding up so a fresh test reads 57:00. */
export function formatClock(ms) {
  const total = Math.max(0, Math.ceil(ms / 1000))
  const mm = String(Math.floor(total / 60)).padStart(2, '0')
  const ss = String(total % 60).padStart(2, '0')
  return `${mm}:${ss}`
}

/** The real test's numbers, as the API sets them. */
export const TEST = { size: 50, minutes: 57, passMark: 43 }

/** The unscored question before the test starts, as in the real test. Not from the bank. */
export const PRACTICE_QUESTION = {
  prompt: 'You’re about to pull away from the kerb. What should you do just before you move off?',
  options: [
    'Take a last look over your right shoulder',
    'Sound your horn to warn others',
    'Rev the engine so you don’t stall',
    'Signal left so others know you’re there',
  ],
}

