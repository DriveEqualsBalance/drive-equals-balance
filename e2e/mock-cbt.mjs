/**
 * The mock API's /api/cbt/… routes (members-api.md): rounds drawn from the real curriculum and
 * bank (backend/internal/cbt), marked as Go marks them. Kept in memory per session. It covers one
 * day: misses, help, and a missed control coming back first as another question. Review dates are
 * Go's to test (backend/internal/cbt/cbt_test.go).
 */
import { readFileSync } from 'node:fs'

const DIR = new URL('../backend/internal/cbt/', import.meta.url)
const curriculum = JSON.parse(readFileSync(new URL('curriculum.json', DIR), 'utf8'))
const BANK = JSON.parse(readFileSync(new URL('bank.json', DIR), 'utf8'))
const CONTROLS = curriculum.controls.map((control) => control.id)

const stores = new Map()
let made = 0

function storeFor(member) {
  if (!stores.has(member)) stores.set(member, { explored: new Set(), answers: [], rounds: new Map() })
  return stores.get(member)
}

function state(store, id) {
  const answers = store.answers.filter((a) => a.objective === id && a.kind === 'practice')
  const lastRight = answers.findLastIndex((a) => a.correct)
  const run = answers.slice(answers.findLastIndex((a) => !a.correct) + 1)
  const misses = answers.length - 1 - lastRight
  const status = !answers.length
    ? store.explored.has(id) ? 'explored' : 'not_started'
    : misses ? 'needs_revision' : new Set(run.map((a) => a.question)).size > 1 ? 'understanding_demonstrated' : 'practising'
  const last = answers.at(-1)?.at ?? null
  return {
    id, status, practical: 'not_assessed', attempts: answers.length,
    correct: answers.filter((a) => a.correct).length,
    incorrect: answers.filter((a) => !a.correct && !a.unsure).length,
    unsure: answers.filter((a) => a.unsure).length,
    misses, recalls: misses || !answers.length ? 0 : 1, lastAttempt: last,
    nextReview: last && (misses ? last : new Date(Date.parse(last) + 864e5).toISOString()),
    askInstructor: misses >= 3,
  }
}

/** Five questions on different objectives, missed ones first, each the variation seen least. */
function draw(store) {
  const seen = (q) => store.answers.filter((a) => a.question === q.id).length
  return curriculum.objectives
    .map((o) => state(store, o.id))
    .sort((a, b) => b.misses - a.misses || a.attempts - b.attempts)
    .slice(0, 5)
    .map(({ id }) => BANK.filter((q) => q.objective === id).sort((a, b) => seen(a) - seen(b))[0])
    .map((q) => {
      if (q.kind === 'tap') return { q, options: CONTROLS, answer: CONTROLS.indexOf(q.control) }
      const order = [2, 0, 3, 1] // the right one isn't first
      return { q, options: order.map((i) => q.a[i].t), whys: order.map((i) => q.a[i].why ?? ''), answer: 1 }
    })
}

/** Answers a /api/cbt request, or returns undefined for any other path. `[status, body]`. */
export async function cbtRoute({ method, pathname, member, body, record }) {
  if (!pathname.startsWith('/api/cbt/')) return undefined
  const store = storeFor(member)
  if (method === 'GET' && pathname === '/api/cbt/progress') {
    return [200, {
      framework: curriculum.framework,
      baseline: store.answers.some((a) => a.kind === 'baseline'),
      objectives: curriculum.objectives.map((o) => state(store, o.id)),
    }]
  }
  const explored = pathname.match(/^\/api\/cbt\/explored\/([^/]+)$/)
  if (method === 'PUT' && explored) {
    if (!curriculum.objectives.some((o) => o.id === explored[1])) return [404, { error: 'not_found' }]
    store.explored.add(explored[1])
    record('cbtExplored', explored[1])
    return [204]
  }
  if (method === 'POST' && pathname === '/api/cbt/rounds') {
    const { section, kind } = await body()
    if (section !== curriculum.section || !['practice', 'baseline'].includes(kind)) return [400, { error: 'invalid_request' }]
    const id = `cr_${++made}`
    const questions = draw(store)
    store.rounds.set(id, { kind, questions, answered: new Map() })
    record('cbt', { id, kind, answers: Object.fromEntries(questions.map((x) => [x.q.id, x.answer])), objectives: questions.map((x) => x.q.objective) })
    return [201, { id, kind, questions: questions.map(({ q, options }) => ({ id: q.id, kind: q.kind, prompt: q.q, options })) }]
  }
  const answering = pathname.match(/^\/api\/cbt\/rounds\/([^/]+)\/answers$/)
  if (method === 'POST' && answering) {
    const round = store.rounds.get(answering[1])
    if (!round) return [404, { error: 'not_found' }]
    const { question, choice } = await body()
    const asked = round.questions.find((x) => x.q.id === question)
    if (!asked || (choice !== null && !(choice >= 0 && choice < asked.options.length))) return [400, { error: 'invalid_request' }]
    if (round.answered.has(question)) return [409, { error: 'already_answered' }]
    const correct = choice === asked.answer
    round.answered.set(question, correct)
    store.answers.push({ question, objective: asked.q.objective, kind: round.kind, correct, unsure: choice === null, at: new Date().toISOString() })
    const objective = state(store, asked.q.objective)
    const control = curriculum.controls[choice]
    const why = asked.q.kind === 'tap' ? control && `You tapped the ${control.name.toLowerCase()}. ${control.what}` : asked.whys[choice]
    return [200, {
      correct, unsure: choice === null, answer: asked.answer, explain: asked.q.why,
      chosenWhy: correct || choice === null ? '' : why,
      help: correct || round.kind === 'baseline' ? '' : objective.misses >= 3 ? 'support' : objective.misses === 2 ? 'look_again' : '',
      objective, score: [...round.answered.values()].filter(Boolean).length,
      answered: round.answered.size, total: round.questions.length, finished: round.answered.size === round.questions.length,
    }]
  }
  return [404, { error: 'not_found' }]
}
