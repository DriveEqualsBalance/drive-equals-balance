'use client'

import { useEffect, useRef, useState } from 'react'
import { emptyState, hasAnswers, normaliseSaved } from '@/lib/pass-plan'
import { fetchSavedPlan, passPlanToken, savePlan } from '@/lib/pass-plan-account'
import { isFinished, quizKey } from '@/lib/pass-plan-progress'
import { loadState, saveState } from '@/lib/plan-storage'

/**
 * The Pass Plan's saved state for pages other than the planner (the courses): this browser's copy,
 * and signed in, the account's (GET/PUT /api/pass-plan), the newer one winning, as in TestPlanner.
 * Ticks made here (videos watched, guidance read, quizzes passed) go into the same state, so they
 * count in the Pass Plan too and the other way round.
 *
 * @returns {{
 *   state: import('@/lib/pass-plan').State,
 *   done: Set<string>,
 *   ready: boolean,
 *   account: 'checking' | 'out' | 'in',
 *   sync: '' | 'saving' | 'saved' | 'error',
 *   markDone: (key: string) => void,
 *   recordQuiz: (scope: string, result: { score: number, total: number, passed: boolean }) => void,
 *   setWatch: (key: string, progress: { at: number, len: number }) => void,
 *   startCourse: (id: string) => import('@/lib/pass-plan').State,
 *   flush: () => Promise<void>,
 * }}
 */
export default function usePlanState() {
  const [state, setState] = useState(emptyState)
  const [ready, setReady] = useState(false)
  const [account, setAccountState] = useState('checking')
  const [sync, setSync] = useState('')
  const stateRef = useRef(state)
  stateRef.current = state
  const accountRef = useRef('checking')
  const saveTimerRef = useRef(null)
  const latestRef = useRef(null) // the newest state committed on this page, if any since load

  const setAccount = (value) => {
    accountRef.current = value
    setAccountState(value)
  }

  /** Signed in: save this state to the account shortly after the last change. */
  function queueSave(next) {
    if (accountRef.current !== 'in') return
    clearTimeout(saveTimerRef.current)
    setSync('saving')
    saveTimerRef.current = setTimeout(async () => {
      try {
        const saved = await savePlan(next)
        if (!saved) {
          setSync('')
          setAccount('out')
          return
        }
        setSync('saved')
      } catch {
        setSync('error')
      }
    }, 800)
  }

  useEffect(() => {
    const local = loadState()
    stateRef.current = local
    setState(local)
    setReady(true)
    let cancelled = false
    ;(async () => {
      const token = await passPlanToken()
      if (cancelled) return
      if (!token) {
        setAccount('out')
        return
      }
      try {
        const saved = await fetchSavedPlan(token)
        if (cancelled) return
        const savedAt = saved.updatedAt ? Date.parse(saved.updatedAt) : 0
        const edited = latestRef.current
        if (edited) {
          // A tick made while this was loading is newer than either copy: keep it.
          accountRef.current = 'in'
          queueSave(edited)
        } else if (saved.state && (savedAt > local.savedAt || !hasAnswers(local))) {
          const current = { ...normaliseSaved(saved.state), savedAt: savedAt || Date.now() }
          saveState(current)
          stateRef.current = current
          setState(current)
        } else if (hasAnswers(local) || local.built) {
          savePlan(local).catch(() => setSync('error'))
        }
      } catch (error) {
        if (cancelled) return
        if (error?.status === 401) {
          setAccount('out')
          return
        }
        setSync('error')
      }
      setAccount('in')
    })()
    return () => {
      cancelled = true
      clearTimeout(saveTimerRef.current)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  function commit(next) {
    const stamped = { ...next, savedAt: Date.now() }
    latestRef.current = stamped
    stateRef.current = stamped
    setState(stamped)
    saveState(stamped)
    queueSave(stamped)
  }

  /** Tick a key (guidance or a course lesson read), everywhere it appears. */
  function markDone(key) {
    const current = stateRef.current
    if (current.done.includes(key)) return
    commit({ ...current, done: [...current.done, key] })
  }

  /** A finished quiz: keep the best score, and tick it off when passed. A pass is never undone. */
  function recordQuiz(scope, result) {
    const current = stateRef.current
    const before = current.quiz[scope]
    const best = !before || result.score / result.total >= before.score / before.total
    const key = quizKey(scope)
    const done = result.passed && !current.done.includes(key) ? [...current.done, key] : current.done
    if (!best && done === current.done) return
    commit({
      ...current,
      quiz: best ? { ...current.quiz, [scope]: { score: result.score, total: result.total, at: Date.now() } } : current.quiz,
      done,
    })
  }

  /** Progress from the video player; watched to the end ticks it, everywhere it appears. */
  function setWatch(key, progress) {
    const current = stateRef.current
    const before = current.watch[key]
    const at = Math.max(progress.at, before?.at ?? 0)
    const next = { at, len: progress.len }
    if (before && before.at === next.at && before.len === next.len) return
    const finished = isFinished(at, progress.len)
    const done = finished && !current.done.includes(key) ? [...current.done, key] : current.done
    commit({ ...current, watch: { ...current.watch, [key]: next }, done })
  }

  /** The member chose to start a course (its id, e.g. "course-mod1"). Returns the new state. */
  function startCourse(id) {
    const current = stateRef.current
    if (current.courses[id]) return current
    commit({ ...current, courses: { ...current.courses, [id]: { startedAt: Date.now() } } })
    return stateRef.current
  }

  /** Saves now (not after the usual pause): before leaving the page. */
  async function flush() {
    clearTimeout(saveTimerRef.current)
    if (accountRef.current !== 'in') return
    try {
      await savePlan(stateRef.current)
      setSync('saved')
    } catch {
      setSync('error')
    }
  }

  return { state, done: new Set(state.done), ready, account, sync, markDone, recordQuiz, setWatch, startCourse, flush }
}
