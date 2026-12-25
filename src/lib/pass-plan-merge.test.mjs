import assert from 'node:assert/strict'
import { test } from 'node:test'
import { mergeSaved, pickLoaded } from './pass-plan-merge.js'

const base = { path: 'first', module: 'mod1', struggles: { mod1: { a: 'unsure' }, mod2: {} }, built: { path: 'first', module: 'mod1', at: 100 }, done: [], watch: {}, quiz: {}, courses: {}, savedAt: 1000 }

test('keeps ticks, quiz results, videos and courses from both copies', () => {
  const mine = { ...base, savedAt: 3000, done: ['v:a:0', 'q:x'], quiz: { x: { score: 8, total: 10, at: 5 } }, watch: { 'v:a:0': { at: 90, len: 90 }, 'v:b:0': { at: 5, len: 60 } } }
  const account = { ...base, savedAt: 2000, done: ['v:a:0', 'g:1'], quiz: { x: { score: 9, total: 10, at: 6 }, y: { score: 4, total: 10, at: 7 } }, watch: { 'v:b:0': { at: 40, len: 60 } }, courses: { 'course-mod1': { startedAt: 9 } } }
  const merged = mergeSaved(mine, account)
  assert.deepEqual(merged.done, ['v:a:0', 'q:x', 'g:1'])
  assert.equal(merged.quiz.x.score, 9)
  assert.equal(merged.quiz.y.score, 4)
  assert.deepEqual(merged.watch, { 'v:a:0': { at: 90, len: 90 }, 'v:b:0': { at: 40, len: 60 } })
  assert.deepEqual(merged.courses, { 'course-mod1': { startedAt: 9 } })
  assert.equal(merged.savedAt, 3000)
})

test('a cleared plan stays cleared', () => {
  const cleared = { ...base, path: null, built: null, struggles: { mod1: {}, mod2: {} }, clearedAt: 2500, savedAt: 2500 }
  assert.deepEqual(mergeSaved(cleared, { ...base, done: ['v:a:0'], savedAt: 2000 }), cleared)
})

test('ticks made elsewhere after a clear are kept', () => {
  const mine = { ...base, clearedAt: 2500, savedAt: 4000, done: ['g:2'] }
  assert.deepEqual(mergeSaved(mine, { ...base, clearedAt: 2500, savedAt: 3000, done: ['g:1'] }).done, ['g:2', 'g:1'])
})

test('rebuilding the plan resets the final quiz, and an old copy cannot bring it back', () => {
  const rebuilt = { ...base, built: { ...base.built, at: 200 }, done: ['v:a:0'], savedAt: 3000 }
  const old = { ...base, done: ['v:a:0', 'q:final'], quiz: { final: { score: 30, total: 30, at: 1 } }, savedAt: 2000 }
  assert.deepEqual(mergeSaved(rebuilt, old).done, ['v:a:0'])
  assert.deepEqual(mergeSaved({ ...old, savedAt: 4000 }, { ...rebuilt, savedAt: 3000 }).done, ['v:a:0'])
})

test('a plan built more recently elsewhere wins over a stale tab', () => {
  const account = { ...base, module: 'mod2', struggles: { mod1: {}, mod2: { b: 'struggling' } }, built: { path: 'first', module: 'mod2', at: 500 }, savedAt: 2000 }
  const merged = mergeSaved({ ...base, savedAt: 3000, done: ['g:1'] }, account)
  assert.equal(merged.module, 'mod2')
  assert.deepEqual(merged.struggles, account.struggles)
  assert.deepEqual(merged.built, account.built)
  assert.deepEqual(merged.done, ['g:1'])
})

test('nothing saved yet, or an unreadable copy: saves mine as it is', () => {
  const mine = { ...base, done: ['g:1'] }
  assert.deepEqual(mergeSaved(mine, null), mine)
  assert.deepEqual(mergeSaved(mine, []), mine)
  assert.deepEqual(mergeSaved(mine, { done: 'no', quiz: 3, watch: [], courses: null }).done, ['g:1'])
})

test('an old tab cannot bring back a plan cleared elsewhere, whatever the clocks say', () => {
  const cleared = { ...base, built: null, done: [], clearedAt: 5000, savedAt: 5000 }
  const oldTab = { ...base, done: ['v:a:0', 'g:1'], savedAt: 9000 }
  assert.deepEqual(mergeSaved(oldTab, cleared), cleared)
  // The account's copy was stamped by a phone whose clock is ahead: this clear still holds.
  assert.deepEqual(mergeSaved(cleared, { ...base, done: ['v:a:0'], savedAt: 99_000 }), cleared)
})

test('a plan built after the clear, before signing in, is kept', () => {
  const mine = { ...base, built: { ...base.built, at: 6000 }, done: ['g:1'], savedAt: 7000 }
  assert.deepEqual(mergeSaved(mine, { ...base, built: null, clearedAt: 5000, savedAt: 5000 }).done, ['g:1'])
})

test('a test date set elsewhere is not wiped or put back by an old tab', () => {
  assert.equal(mergeSaved({ ...base, testDate: '' }, { ...base, testDate: '2027-03-01' }).testDate, '2027-03-01')
  assert.equal(mergeSaved({ ...base, testDate: '2027-01-01' }, { ...base, testDate: '' }).testDate, '')
})

const answered = (state) => Object.keys(state.struggles.mod1).length > 0
const saved = (state, at) => ({ state, updatedAt: new Date(at).toISOString() })

test('opening the page: the newer copy shows, with the other side’s progress when this one is newer', () => {
  const local = { ...base, savedAt: 9000, done: ['g:1'] }
  const newerHere = pickLoaded(local, saved({ ...base, done: ['g:phone'] }, 2000), { unsaved: false, hasAnswers: answered })
  assert.deepEqual([newerHere.state.done, newerHere.save], [['g:1', 'g:phone'], true])
  // Not marked unsaved: it may be another member's, left in this browser, so it isn't mixed in.
  const newerThere = pickLoaded({ ...local, savedAt: 1000 }, saved({ ...base, done: ['g:phone'] }, 2000), { unsaved: false, hasAnswers: answered })
  assert.deepEqual([newerThere.state.done, newerThere.state.savedAt, newerThere.save], [['g:phone'], 2000, false])
  assert.deepEqual(pickLoaded(local, saved(null, 0), { unsaved: false, hasAnswers: answered }), { state: local, save: true })
})

test('opening the page: ticks that never reached the account are kept though the account is newer', () => {
  const local = { ...base, savedAt: 1000, done: ['g:offline'], testDate: '' }
  const { state, save } = pickLoaded(local, saved({ ...base, done: ['g:phone'], testDate: '2027-03-01' }, 2000), { unsaved: true, hasAnswers: answered })
  assert.deepEqual([state.done, state.testDate, save], [['g:phone', 'g:offline'], '2027-03-01', true])
})
