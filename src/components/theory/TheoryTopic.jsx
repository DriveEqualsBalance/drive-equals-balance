'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import StageBadge from '@/components/StageBadge'
import { useStageAccess } from '@/hooks/useStageAccess'
import { THEORY_STAGE } from '@/lib/course-list'
import { theoryTestUrl, theoryTopicUrl } from '@/lib/site-urls'
import { theoryProgress } from '@/lib/theory-test'
import { TOPIC_INTROS, TOPIC_TITLES } from '@/lib/theory-topics'
import TheoryClosed from './TheoryClosed'
import { ProficiencyBar, QUIZ_RULES, QuizHistory } from './TheoryProgress'
import TheoryStudy, { errorText } from './TheoryStudy'
import TopicQuiz from './TopicQuiz'

/**
 * One theory test topic's page: what the topic covers, the member's proficiency (topic
 * quizzes passed in a row, 10 to be proficient), Start quiz, studying every question, and the
 * member's quizzes on it.
 * @param {object} props
 * @param {string} props.topic a topic id (src/lib/theory-topics.js)
 */
export default function TheoryTopic({ topic }) {
  const open = useStageAccess(THEORY_STAGE)
  const [mode, setMode] = useState('overview') // overview | quiz | study
  const [progress, setProgress] = useState(null) // this topic's TopicProgress
  const [progressError, setProgressError] = useState('')
  const headingRef = useRef(null)
  const moved = useRef(false)

  const loadProgress = useCallback(async () => {
    try {
      const all = await theoryProgress()
      const mine = all.topics.find((t) => t.topic === topic) || null
      setProgress(mine)
      setProgressError('')
      return mine
    } catch (err) {
      setProgressError(errorText(err))
      return null
    }
  }, [topic])

  useEffect(() => {
    if (open === true) loadProgress()
  }, [open, loadProgress])

  // Moving between the overview, a quiz and studying: put focus at the top, as a new page would.
  useEffect(() => {
    if (!moved.current) return
    headingRef.current?.focus()
    window.scrollTo({ top: 0 })
  }, [mode])
  function go(next) {
    moved.current = true
    setMode(next)
  }

  if (open === false) return <TheoryClosed title={TOPIC_TITLES[topic]} next={theoryTopicUrl(topic)} />
  const intro = TOPIC_INTROS[topic]

  return (
    <main className="feedback-page plan-step theory theory-topic" id="main" tabIndex={-1}>
      <div className="plan-step__inner theory__inner">
        <p className="theory__eyebrow">
          <a className="link" href={theoryTestUrl}>
            Theory test
          </a>{' '}
          <StageBadge stage={THEORY_STAGE} /> · Study by topic
        </p>
        <h1 className="theory__title" tabIndex={-1} ref={headingRef}>
          {TOPIC_TITLES[topic]}
          {mode === 'quiz' ? <span className="visually-hidden">: quiz</span> : null}
          {mode === 'study' ? <span className="visually-hidden">: every question</span> : null}
        </h1>

        {open === null ? (
          <p className="plan-step__loading" role="status">
            Loading…
          </p>
        ) : null}

        {open && mode === 'overview' ? (
          <>
            <p className="theory__lede">{intro.summary}</p>
            <h2 className="theory__subtitle">What this topic covers</h2>
            <ul className="theory-rules">
              {intro.covers.map((c) => (
                <li key={c}>{c}</li>
              ))}
            </ul>

            <section className="theory-topic__panel" aria-labelledby="topic-quiz-heading">
              <h2 className="theory__subtitle" id="topic-quiz-heading">
                Quiz yourself
              </h2>
              <p className="theory__note">{QUIZ_RULES}</p>
              {progress ? <ProficiencyBar progress={progress} label="Your proficiency" /> : null}
              {progressError ? <p className="theory-error">{progressError}</p> : null}
              <div className="results-actions">
                <button type="button" className="button button--primary" onClick={() => go('quiz')}>
                  Start quiz
                </button>
                <button type="button" className="button button--secondary" onClick={() => go('study')}>
                  Study every question
                </button>
              </div>
            </section>

            <section aria-labelledby="topic-history-heading">
              <h2 className="theory__subtitle" id="topic-history-heading">
                Your quizzes
              </h2>
              {progress ? (
                <QuizHistory quizzes={progress.quizzes} taken={progress.taken} />
              ) : progressError ? null : (
                <p className="plan-step__loading" role="status">
                  Loading your quizzes…
                </p>
              )}
            </section>
          </>
        ) : null}

        {open && mode === 'quiz' ? <TopicQuiz topic={topic} onFinished={loadProgress} onBack={() => go('overview')} /> : null}
        {open && mode === 'study' ? <TheoryStudy topic={topic} onBack={() => go('overview')} /> : null}
      </div>
    </main>
  )
}
