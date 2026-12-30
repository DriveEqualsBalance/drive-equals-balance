'use client'

import { useEffect, useRef, useState } from 'react'
import { LookAgain } from '@/components/cbt/ControlDetails'
import Motorcycle from '@/components/cbt/Motorcycle'
import { ApiError } from '@/lib/api'
import { answerRound, controlById, objectiveById, startRound } from '@/lib/cbt-learning'

export const cbtErrorText = (error) => {
  const code = error instanceof ApiError ? error.code : ''
  if (code === 'network') return 'We couldn’t reach the server. Check your connection and try again.'
  if (code === 'unauthenticated') return 'You’ve been signed out. Sign in again to carry on.'
  return 'Something went wrong. Please try again.'
}

/** One question: tap a control, or pick one of four answers. "I'm not sure yet" is always there. */
function Question({ question, index, count, result, pending, onAnswer, onNext, last }) {
  const [choice, setChoice] = useState(null)
  const headingRef = useRef(null)
  const feedbackRef = useRef(null)
  useEffect(() => headingRef.current?.focus(), [])
  useEffect(() => {
    if (result) feedbackRef.current?.focus()
  }, [result])
  const tap = question.kind === 'tap'
  const text = (i) => (tap ? controlById[question.options[i]].name : question.options[i])

  return (
    <form
      className="quiz__question"
      data-question={question.id}
      onSubmit={(event) => {
        event.preventDefault()
        if (!result && choice !== null && !pending) onAnswer(choice)
      }}
    >
      <h2 className="quiz__count" tabIndex={-1} ref={headingRef}>
        Question {index + 1} of {count}
      </h2>
      {tap ? (
        <div role="group" aria-labelledby={`${question.id}-prompt`}>
          <p className="quiz__prompt" id={`${question.id}-prompt`}>
            {question.prompt}
          </p>
          <Motorcycle
            quiz
            selected={choice === null ? null : question.options[choice]}
            onPick={result ? undefined : (id) => setChoice(question.options.indexOf(id))}
            right={result ? question.options[result.answer] : undefined}
            wrong={result && !result.correct && !result.unsure ? question.options[choice] : undefined}
          />
          {!result ? (
            <p className="quiz__picked" role="status">
              {choice === null ? 'Nothing tapped yet.' : `You’ve tapped: ${controlById[question.options[choice]].where.toLowerCase()}.`}
            </p>
          ) : null}
        </div>
      ) : (
        <fieldset className="quiz__fieldset" disabled={Boolean(result)}>
          <legend className="quiz__prompt">{question.prompt}</legend>
          <div className="quiz__options">
            {question.options.map((option, i) => {
              const right = result && i === result.answer
              const wrong = result && i === choice && !result.correct && !result.unsure
              return (
                <label
                  key={option}
                  className={`quiz__option${choice === i ? ' quiz__option--chosen' : ''}${right ? ' quiz__option--right' : ''}${wrong ? ' quiz__option--wrong' : ''}`}
                >
                  <input type="radio" name={`q-${question.id}`} value={i} checked={choice === i} onChange={() => setChoice(i)} />
                  <span className="quiz__option-text">{option}</span>
                  {right ? <span className="quiz__option-tag">Right answer</span> : null}
                  {wrong ? <span className="quiz__option-tag">Your answer</span> : null}
                </label>
              )
            })}
          </div>
        </fieldset>
      )}

      {result ? (
        <>
          <div className={`quiz__feedback quiz__feedback--${result.correct ? 'right' : 'wrong'}`} tabIndex={-1} ref={feedbackRef} role="status">
            <p className="quiz__verdict">
              {result.correct ? 'Right.' : `${result.unsure ? 'That’s fine, now you’ll know.' : 'Not quite.'} The answer is: ${text(result.answer)}.`}
            </p>
            {result.chosenWhy ? <p>{result.chosenWhy}</p> : null}
            <p>{result.explain}</p>
            {result.correct ? null : <p className="quiz__source">This one will come back as a different question.</p>}
          </div>
          {result.help ? <LookAgain objectiveId={result.objective.id} support={result.help === 'support'} /> : null}
        </>
      ) : null}

      <div className="quiz__actions">
        {result ? (
          <button type="button" className="button button--primary" onClick={onNext}>
            {last ? 'See how you did' : 'Next question'}
          </button>
        ) : (
          <>
            <button type="submit" className="button button--primary" disabled={choice === null || pending}>
              {pending ? 'Checking…' : 'Check answer'}
            </button>
            <button type="button" className="button button--secondary" disabled={pending} onClick={() => {
              setChoice(null)
              onAnswer(null)
            }}>
              I’m not sure yet
            </button>
          </>
        )}
      </div>
    </form>
  )
}

/**
 * A round of five questions, each on a different control. The API picks them (anything missed or
 * due for review first), marks each answer and saves it straight away, so leaving part-way loses nothing.
 * @param {object} props
 * @param {'practice' | 'baseline'} props.kind baseline: what they know before the lesson
 * @param {() => void} props.onAnswered called after each saved answer, to refresh progress
 * @param {() => void} props.onLeave go on from the result
 * @param {string} props.leaveLabel
 */
export default function CbtRound({ kind, onAnswered, onLeave, leaveLabel }) {
  const [round, setRound] = useState(null)
  const [index, setIndex] = useState(0)
  const [results, setResults] = useState([])
  const [phase, setPhase] = useState('loading') // loading | question | result | error
  const [pending, setPending] = useState(false)
  const [problem, setProblem] = useState('')
  const resultRef = useRef(null)
  const started = useRef(false)

  async function start() {
    setPhase('loading')
    setProblem('')
    try {
      setRound(await startRound(kind))
      setIndex(0)
      setResults([])
      setPhase('question')
    } catch (error) {
      setProblem(cbtErrorText(error))
      setPhase('error')
    }
  }
  useEffect(() => {
    if (started.current) return
    started.current = true
    start()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  useEffect(() => {
    if (phase === 'result') resultRef.current?.focus()
  }, [phase])

  async function answer(choice) {
    setPending(true)
    setProblem('')
    try {
      const result = await answerRound(round.id, round.questions[index].id, choice)
      setResults((current) => [...current, result])
      onAnswered()
    } catch (error) {
      if (error instanceof ApiError && ['already_answered', 'not_found'].includes(error.code)) {
        setProblem('This round has moved on, perhaps in another tab. Your saved answers are safe. Start a new one to carry on.')
        setPhase('error')
      } else setProblem(cbtErrorText(error)) // stay on the question, so it can be sent again
    } finally {
      setPending(false)
    }
  }

  if (phase === 'loading') {
    return (
      <p className="plan-step__loading" role="status">
        Getting your questions…
      </p>
    )
  }
  if (phase === 'error') {
    return (
      <div className="quiz__error" role="alert">
        <p>{problem}</p>
        <button type="button" className="button button--primary" onClick={start}>
          Start a new round
        </button>
      </div>
    )
  }
  if (phase === 'result') {
    const score = results.filter((r) => r.correct).length
    const missed = results.filter((r) => !r.correct)
    return (
      <div className="quiz__result">
        <h2 tabIndex={-1} ref={resultRef}>
          {score} of {results.length} right
        </h2>
        <p>
          {kind === 'baseline'
            ? 'That’s your starting point. It doesn’t count as learned yet, so you’ll still be asked about these controls after the lesson.'
            : missed.length
              ? 'The ones you missed come first in your next round, as different questions.'
              : 'All five right. We’ll ask you again on another day, to check they’ve stuck.'}
        </p>
        {missed.length ? (
          <p>
            <strong>{kind === 'baseline' ? 'Look at these first:' : 'To go over:'}</strong>{' '}
            {missed.map((r) => objectiveById[r.objective.id].title).join(', ')}.
          </p>
        ) : null}
        <div className="quiz__actions">
          <button type="button" className="button button--primary" onClick={kind === 'practice' && missed.length ? start : onLeave}>
            {kind === 'practice' && missed.length ? 'Another round' : leaveLabel}
          </button>
          {kind === 'practice' ? (
            <button type="button" className="button button--secondary" onClick={missed.length ? onLeave : start}>
              {missed.length ? leaveLabel : 'Another round'}
            </button>
          ) : null}
        </div>
      </div>
    )
  }
  return (
    <div className="quiz cbt-quiz">
      <Question
        key={round.questions[index].id}
        question={round.questions[index]}
        index={index}
        count={round.questions.length}
        result={results[index]}
        pending={pending}
        last={index === round.questions.length - 1}
        onAnswer={answer}
        onNext={() => (index === round.questions.length - 1 ? setPhase('result') : setIndex(index + 1))}
      />
      {problem ? (
        <p className="plan-progress__sync plan-progress__sync--error" role="alert">
          {problem}
        </p>
      ) : null}
    </div>
  )
}
