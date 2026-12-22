import assert from 'node:assert/strict'
import { test } from 'node:test'
import { scoreClip, scoreHazard, tooManyClicks } from './hazard-score.js'

const win = { start: 20, end: 25 }

test('scoreHazard: 5 equal bands score 5 to 1, outside the window 0', () => {
  assert.equal(scoreHazard(win, [20.5]), 5)
  assert.equal(scoreHazard(win, [21.5]), 4)
  assert.equal(scoreHazard(win, [22.5]), 3)
  assert.equal(scoreHazard(win, [23.5]), 2)
  assert.equal(scoreHazard(win, [24.9]), 1)
  assert.equal(scoreHazard(win, [25.1]), 0)
  assert.equal(scoreHazard(win, [19.9]), 0)
  assert.equal(scoreHazard(win, []), 0)
})

test('scoreHazard: the first click in the window counts', () => {
  assert.equal(scoreHazard(win, [19, 21.5]), 4)
  assert.equal(scoreHazard(win, [22]), 3) // a band edge belongs to the later band
  assert.equal(scoreHazard(win, [24, 20.2]), 5)
})

test('tooManyClicks: more than 3 in any 2 seconds, or more than 12 in all', () => {
  assert.equal(tooManyClicks([10, 10.5, 11, 11.5]), true)
  assert.equal(tooManyClicks([10, 10.5, 11, 12.1]), false)
  assert.equal(tooManyClicks([10, 10.5, 11]), false)
  assert.equal(tooManyClicks(Array.from({ length: 13 }, (_, i) => i * 4)), true)
  assert.equal(tooManyClicks(Array.from({ length: 12 }, (_, i) => i * 4)), false)
})

test('scoreClip: sums the hazards, and scores 0 for clicking too often', () => {
  const clip = { hazards: [win, { start: 40, end: 45 }] }
  assert.deepEqual(scoreClip(clip, [20.5, 43.5]), { score: 7, perHazard: [5, 2], tooMany: false })
  assert.deepEqual(scoreClip(clip, [20, 20.3, 20.6, 20.9]), { score: 0, perHazard: [0, 0], tooMany: true })
  assert.deepEqual(scoreClip(clip, Array.from({ length: 13 }, (_, i) => i * 4)), { score: 0, perHazard: [0, 0], tooMany: true })
})
