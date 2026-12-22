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

/** One of the member's finished tests by id, or null if it's gone. @returns {Promise<TheoryResult | null>} */
export async function getTest(id) {
  return orNull(api('GET', path(id), undefined, { token: await token() }))
}

/**
 * Starts a 10-question quiz on one topic (no answers; each is marked as it's given).
 * @returns {Promise<{ id: string, topic: string, title: string, passMark: number, questions: Array<{ id: string, topic: string, prompt: string, options: string[], sign?: string, alt?: string }> }>}
 */
export async function startTopicQuiz(topic) {
  return api('POST', '/api/theory/quizzes', { topic }, { token: await token() })
}

/**
 * Answers one question of a topic quiz (index as shown). Rejects with ApiError: 409
 * `already_answered`, 404 (the quiz has gone).
 * @returns {Promise<{ correct: boolean, answer: number, explain: string, source: string, score: number, answered: number, total: number, finished: boolean, passed: boolean }>}
 */
export async function answerTopicQuiz(quizId, questionId, choice) {
  return api('POST', `/api/theory/quizzes/${encodeURIComponent(quizId)}/answers`, { question: questionId, choice }, { token: await token() })
}

/**
 * @typedef {{ id: string, score: number, total: number, answered: number, passed: boolean, finished: boolean, startedAt: string, finishedAt: string | null }} QuizSummary
 * @typedef {{ topic: string, title: string, streak: number, target: number, proficient: boolean, taken: number, passed: number, quizzes: QuizSummary[] }} TopicProgress
 */

/**
 * The member's record: every topic's run of passed quizzes (10 in a row is proficient) and newest
 * quizzes, and their finished practice tests, newest first.
 * @returns {Promise<{ topics: TopicProgress[], tests: Array<{ id: string, score: number, total: number, passed: boolean, timedOut: boolean, finishedAt: string }> }>}
 */
export async function theoryProgress() {
  const progress = await api('GET', '/api/theory/progress', undefined, { token: await token() })
  shareRuns(progress)
  return progress
}

/**
 * Each topic's run (`{ [topic]: { streak, target, proficient } }`) for the sidebar's rings
 * (MemberNav): kept for the tab in sessionStorage so the next page shows them at once, and sent
 * to this page's sidebar as a `deb:theory-runs` event whenever progress is loaded.
 */
const RUNS_KEY = 'deb.theory.runs.v1'
export const RUNS_EVENT = 'deb:theory-runs'

function shareRuns(progress) {
  const runs = Object.fromEntries(progress.topics.map((t) => [t.topic, { streak: t.streak, target: t.target, proficient: t.proficient }]))
  try {
    window.sessionStorage.setItem(RUNS_KEY, JSON.stringify(runs))
  } catch {
    /* Storage blocked: the sidebar waits for this page's answer instead. */
  }
  window.dispatchEvent(new CustomEvent(RUNS_EVENT, { detail: runs }))
}

/** The runs this tab last saw, or null. */
export function rememberedRuns() {
  try {
    return JSON.parse(window.sessionStorage.getItem(RUNS_KEY) || 'null')
  } catch {
    return null
  }
}

/** A topic quiz's length, pass mark and the run that makes a member proficient, as the API sets them. */
export const TOPIC_QUIZ = { size: 10, passMark: 9, run: 10 }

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

