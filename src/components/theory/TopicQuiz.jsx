'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { QuizQuestion } from '@/components/PlanQuiz'
import { answerTopicQuiz, startTopicQuiz } from '@/lib/theory-test'
import { ProficiencyBar } from './TheoryProgress'
import { Sign } from './TheoryTest'
import { TopicError, errorText } from './TheoryStudy'

/** The end of a quiz: the score, pass or not, and the topic's run now. */
function QuizScore({ result, progress, onAgain, onBack }) {
  const ref = useRef(null)
  useEffect(() => {
    ref.current?.focus()
  }, [])
  const left = progress ? progress.target - Math.min(progress.streak, progress.target) : null
  return (
    <div className="theory-study__score">
      <h2 className="theory__subtitle theory-study__result" tabIndex={-1} ref={ref}>
        {result.passed ? 'Passed' : 'Not passed'}: {result.score} of {result.total} right
      </h2>
      {progress ? (
        <>
          <p>
            {progress.proficient
              ? `That’s ${progress.streak} in a row: you’re proficient in this topic. Keep it up to stay there.`
              : result.passed
                ? `That’s ${progress.streak} in a row. ${left} more to be proficient.`
                : 'That starts your run again. Pass the next one to get going.'}
          </p>
          <ProficiencyBar progress={progress} label="Proficiency" />
        </>
      ) : null}
      <div className="results-actions">
        <button type="button" className="button button--primary" onClick={onAgain}>
          Take another quiz
        </button>
        <button type="button" className="button button--secondary" onClick={onBack}>
          Back to the topic
        </button>
      </div>
    </div>
  )
}

/**
 * A 10-question quiz on one topic, each answer marked by the server as it's given, with the right
 * answer and why. 9 right passes; the topic's page shows the run (ProficiencyBar).
 * @param {object} props
 * @param {string} props.topic
 * @param {() => Promise<import('@/lib/theory-test').TopicProgress | null>} props.onFinished reloads the topic's progress
 * @param {() => void} props.onBack
 */
export default function TopicQuiz({ topic, onFinished, onBack }) {
  const [phase, setPhase] = useState('loading') // loading | question | score | error
  const [quiz, setQuiz] = useState(null)
  const [index, setIndex] = useState(0)
  const [results, setResults] = useState({})
  const [pending, setPending] = useState(false)
  const [last, setLast] = useState(null) // the final answer's result
  const [progress, setProgress] = useState(null)
  const [error, setError] = useState('')

  const start = useCallback(async () => {
    setPhase('loading')
    setError('')
    try {
      const next = await startTopicQuiz(topic)
      setQuiz(next)
      setIndex(0)
      setResults({})
      setLast(null)
      setProgress(null)
      setPhase('question')
    } catch (err) {
      setError(errorText(err))
      setPhase('error')
    }
  }, [topic])

  useEffect(() => {
    start()
  }, [start])

  async function answer(choice) {
    const q = quiz.questions[index]
    setPending(true)
    try {
      const r = await answerTopicQuiz(quiz.id, q.id, choice)
      setResults((all) => ({ ...all, [q.id]: r }))
      if (r.finished) {
        setLast(r)
        onFinished().then(setProgress, () => {})
      }
    } catch (err) {
      setError(errorText(err))
      setPhase('error')
    } finally {
      setPending(false)
    }
  }
  function next() {
    if (index === quiz.questions.length - 1) setPhase('score')
    else setIndex((i) => i + 1)
  }

  const question = quiz?.questions[index]
  return (
    <section className="theory-study" aria-label="Quiz">
      {phase === 'loading' ? (
        <p className="plan-step__loading" role="status">
          Starting your quiz…
        </p>
      ) : null}
      {phase === 'error' ? <TopicError error={error} topic={topic} onRetry={start} /> : null}
      {phase === 'question' && question ? (
        <QuizQuestion
          key={`${quiz.id}-${question.id}`}
          question={question}
          index={index}
          count={quiz.questions.length}
          result={results[question.id] || null}
          pending={pending}
          onAnswer={answer}
          onNext={next}
          finishing={index === quiz.questions.length - 1}
          finishLabel="See your score"
          figure={<Sign question={question} />}
        />
      ) : null}
      {phase === 'score' && last ? <QuizScore result={last} progress={progress} onAgain={start} onBack={onBack} /> : null}
    </section>
  )
}
